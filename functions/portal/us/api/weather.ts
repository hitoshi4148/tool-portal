const USER_AGENT = "TurfToolsUS/0.1 (https://www.turf-tools.jp/portal/us/)";
const HOURS = 48;

interface NwsPeriod {
  startTime?: string;
  isDaytime?: boolean;
  temperature?: number;
  temperatureUnit?: string;
  probabilityOfPrecipitation?: { value?: number | null };
  relativeHumidity?: { value?: number | null };
  windSpeed?: string;
  windDirection?: string;
  icon?: string;
  shortForecast?: string;
}

export const onRequestGet: PagesFunction = async (context) => {
  try {
    const url = new URL(context.request.url);
    const latitude = Number(url.searchParams.get("lat"));
    const longitude = Number(url.searchParams.get("lon"));

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return json({ success: false, error: "Enter a latitude and longitude." }, 400);
    }
    if (latitude < 15 || latitude > 72 || longitude < -180 || longitude > -60) {
      return json(
        { success: false, error: "That point is outside the US coverage of this forecast." },
        400
      );
    }

    const point = await fetchNws(
      `https://api.weather.gov/points/${nwsCoord(latitude)},${nwsCoord(longitude)}`
    );
    const properties = point.properties || {};
    const forecastUrl = properties.forecastHourly;
    const timeZone = properties.timeZone || "";
    if (!forecastUrl || !isTimeZone(timeZone)) {
      return json({ success: false, error: "NWS has no forecast grid for this point." }, 502);
    }

    const forecast = await fetchNws(forecastUrl);
    const periods = Array.isArray(forecast?.properties?.periods)
      ? (forecast.properties.periods as NwsPeriod[])
      : [];
    const hourly = takeNextHours(periods, timeZone, HOURS);
    if (hourly.length === 0) {
      return json({ success: false, error: "NWS returned no hourly forecast for this point." }, 502);
    }

    const relative = properties.relativeLocation?.properties || {};
    return json({
      success: true,
      location: {
        lat: latitude,
        lon: longitude,
        city: relative.city || "",
        state: relative.state || "",
        timeZone,
      },
      hourly,
      days: summarizeDays(hourly),
      source: "National Weather Service",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Weather request failed.";
    return json({ success: false, error: message }, 502);
  }
};

function takeNextHours(periods: NwsPeriod[], timeZone: string, limit: number) {
  const now = Date.now() - 30 * 60 * 1000;
  const hours = [];

  for (const period of periods) {
    const at = new Date(period.startTime || "");
    if (Number.isNaN(at.getTime()) || at.getTime() < now) continue;
    if (typeof period.temperature !== "number") continue;

    const local = localParts(at, timeZone);
    const temperatureF =
      period.temperatureUnit === "C" ? (period.temperature * 9) / 5 + 32 : period.temperature;

    hours.push({
      time: at.toISOString(),
      dateKey: local.date,
      hour: local.hour,
      hourLabel: formatHour(local.hour),
      temperatureF: Math.round(temperatureF),
      wind: period.windSpeed || "",
      windDirection: period.windDirection || "",
      precipChance: numberOrNull(period.probabilityOfPrecipitation?.value),
      humidity: numberOrNull(period.relativeHumidity?.value),
      shortForecast: period.shortForecast || "",
      icon: period.icon || "",
      isDaytime: Boolean(period.isDaytime),
    });

    if (hours.length >= limit) break;
  }

  return hours;
}

function summarizeDays(
  hourly: Array<{
    dateKey: string;
    temperatureF: number;
    wind: string;
    precipChance: number | null;
    shortForecast: string;
  }>
) {
  const grouped = new Map<string, typeof hourly>();
  for (const row of hourly) {
    const list = grouped.get(row.dateKey) || [];
    list.push(row);
    grouped.set(row.dateKey, list);
  }

  return [...grouped.entries()].map(([dateKey, rows]) => {
    const temps = rows.map((row) => row.temperatureF);
    const winds = rows.map((row) => parseWindMph(row.wind)).filter((value) => value != null) as number[];
    const chances = rows
      .map((row) => row.precipChance)
      .filter((value): value is number => value != null);
    return {
      dateKey,
      highF: Math.max(...temps),
      lowF: Math.min(...temps),
      maxWindMph: winds.length ? Math.max(...winds) : null,
      maxPrecipChance: chances.length ? Math.max(...chances) : null,
      shortForecast: mostCommon(rows.map((row) => row.shortForecast).filter(Boolean)),
    };
  });
}

function parseWindMph(wind: string) {
  const matches = wind.match(/\d+/g);
  if (!matches) return null;
  return Math.max(...matches.map(Number));
}

function mostCommon(values: string[]) {
  const counts = new Map<string, number>();
  let best = "";
  let bestCount = 0;
  for (const value of values) {
    const next = (counts.get(value) || 0) + 1;
    counts.set(value, next);
    if (next > bestCount) {
      best = value;
      bestCount = next;
    }
  }
  return best;
}

function localParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return {
    date: `${read("year")}-${read("month")}-${read("day")}`,
    hour: Number(read("hour")),
  };
}

function formatHour(hour: number) {
  const suffix = hour < 12 ? "AM" : "PM";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${suffix}`;
}

function numberOrNull(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function nwsCoord(value: number) {
  return (Math.round(value * 10000) / 10000).toFixed(4);
}

function isTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

async function fetchNws(url: string) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/geo+json, application/json",
    },
  });
  if (!response.ok) {
    throw new Error("NWS has no forecast grid for this point.");
  }
  return response.json() as Promise<any>;
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}
