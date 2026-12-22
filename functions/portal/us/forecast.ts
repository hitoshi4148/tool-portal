import {
  DISEASE_NAMES,
  DiseaseId,
  anthracnoseRisk,
  brownPatchRisk,
  diseasesForGreens,
  dollarSpotRisk,
  largePatchRisk,
  pythiumRisk,
  snowMoldRisk,
} from "./diseases";

const USER_AGENT = "TurfToolsUS/0.1 (https://www.turf-tools.jp/portal/us/)";

interface HourReading {
  at: Date;
  temperatureC: number;
  relativeHumidity: number;
  source: "nws-observation" | "nws-forecast";
}

interface DayWeather {
  date: string;
  temperatureC: number;
  relativeHumidity: number;
  source: "nws-observation" | "nws-forecast" | "nasa-power" | "mixed";
}

export async function buildDiseaseForecast(input: {
  latitude: number;
  longitude: number;
  timeZone: string;
  greens: string;
  snowMold: boolean;
}) {
  const { latitude, longitude, timeZone, greens, snowMold } = input;
  const point = await fetchJson(
    `https://api.weather.gov/points/${nwsCoord(latitude)},${nwsCoord(longitude)}`
  );
  const properties = point.properties || {};
  const forecastUrl = properties.forecastHourly;
  const stationsUrl = properties.observationStations;
  if (!forecastUrl || !stationsUrl) {
    throw new Error("The National Weather Service has no forecast for this location.");
  }

  const [forecast, stationList, grid] = await Promise.all([
    fetchJson(forecastUrl),
    fetchJson(stationsUrl),
    properties.forecastGridData
      ? fetchJson(properties.forecastGridData).catch(() => null)
      : Promise.resolve(null),
  ]);

  const forecastHours = parseForecastHours(forecast);
  const today = localDate(new Date(), timeZone);
  const mornings = forecastMornings(forecastHours, timeZone, today);
  if (mornings.length === 0) {
    throw new Error("The hourly forecast does not reach 6:00 a.m.");
  }
  const neededDates = dateRange(addDays(mornings[0], -9), mornings[mornings.length - 1]);
  const includeSnowMold = snowMold && greens === "cool";
  const diseaseIds = diseasesForGreens(greens, includeSnowMold);
  const nasaPromise = fetchNasa(
    latitude,
    longitude,
    neededDates[0],
    neededDates[neededDates.length - 1]
  ).catch(() => new Map<string, DayWeather>());
  const observed = await collectObservations(stationList.features || []);
  const snowfall = parseSnowfall(grid);
  const snowMentions = forecastSnowTimes(forecast);
  const stationId = observed.station?.id || null;
  const stationName = observed.station?.name || null;
  const hours = mergeHours(observed.hours, forecastHours);

  const days = new Map<string, DayWeather>();
  for (const date of neededDates) {
    const throughHour = mornings.includes(date) ? 6 : 23;
    const onDate = hours.filter((hour) => {
      const local = localParts(hour.at, timeZone);
      return local.date === date && local.hour <= throughHour;
    });
    const averaged = averageHours(onDate);
    if (averaged) days.set(date, { date, ...averaged });
  }

  const nasa = await nasaPromise;
  for (const date of neededDates) {
    if (days.has(date)) continue;
    const row = nasa.get(date);
    if (row) days.set(date, row);
  }

  const snowByDate = new Map(
    mornings.map((date) => [
      date,
      morningHasSnow(date, timeZone, snowfall, snowMentions, observed.snowDepthMm),
    ])
  );
  const anySnow = [...snowByDate.values()].some(Boolean);
  const periods = mornings.map((date) => {
    const daily = weatherEnding(days, date, 10);
    const atSix = readingAtLocalHour(hours, timeZone, date, 6);
    const night = nightHours(hours, timeZone, date);
    const hasSnow = snowByDate.get(date) === true;
    return {
      localDate: date,
      localTime: "06:00",
      temperatureF: atSix ? celsiusToFahrenheit(atSix.temperatureC) : null,
      relativeHumidity: atSix ? Math.round(atSix.relativeHumidity) : null,
      diseases: diseaseIds.flatMap((id) => {
        if (id === "snow_mold" && !anySnow) return [];
        if (id === "snow_mold" && !hasSnow) {
          return [{ id, name: DISEASE_NAMES[id], score: null, reason: "no_snow" }];
        }
        return [
          {
            id,
            name: DISEASE_NAMES[id],
            score: scoreDisease(id, daily, night),
          },
        ];
      }),
    };
  });

  return {
    success: true,
    greens,
    station: stationId ? { id: stationId, name: stationName } : null,
    periods,
  };
}

function nwsCoord(value: number) {
  return (Math.round(value * 10000) / 10000).toFixed(4);
}

async function fetchJson(url: string) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/geo+json, application/json",
    },
  });
  if (!response.ok) {
    throw new Error(`Weather request failed (${response.status}).`);
  }
  return response.json() as Promise<any>;
}

function quantity(value: any): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value && typeof value.value === "number" && Number.isFinite(value.value)) return value.value;
  return null;
}

function parseForecastHours(forecast: any): HourReading[] {
  const periods = forecast?.properties?.periods;
  if (!Array.isArray(periods)) return [];
  const hours: HourReading[] = [];
  for (const period of periods) {
    const at = new Date(period.startTime);
    const humidity = quantity(period.relativeHumidity);
    let temperature = quantity(period.temperature);
    if (Number.isNaN(at.getTime()) || temperature == null || humidity == null) continue;
    if (period.temperatureUnit === "F") temperature = ((temperature - 32) * 5) / 9;
    hours.push({
      at,
      temperatureC: temperature,
      relativeHumidity: humidity,
      source: "nws-forecast",
    });
  }
  return hours;
}

function forecastMornings(hours: HourReading[], timeZone: string, today: string) {
  const now = localParts(new Date(), timeZone);
  const dates = new Set<string>();
  for (const hour of hours) {
    if (hour.source !== "nws-forecast") continue;
    const local = localParts(hour.at, timeZone);
    if (local.hour !== 6) continue;
    if (local.date > today || (local.date === today && now.hour < 6)) dates.add(local.date);
  }
  return [...dates].sort();
}

function forecastSnowTimes(forecast: any): Date[] {
  const times: Date[] = [];
  for (const period of forecast?.properties?.periods || []) {
    const text = `${period.shortForecast || ""}`;
    if (!/\bsnow\b/i.test(text)) continue;
    const at = new Date(period.startTime);
    if (!Number.isNaN(at.getTime())) times.push(at);
  }
  return times;
}

function parseSnowfall(grid: any): { start: Date; end: Date; mm: number }[] {
  const values = grid?.properties?.snowfallAmount?.values;
  if (!Array.isArray(values)) return [];
  return values.flatMap((item) => {
    const [startIso, duration] = String(item.validTime || "").split("/");
    const start = new Date(startIso);
    if (Number.isNaN(start.getTime())) return [];
    const end = new Date(start.getTime() + parseDurationHours(duration) * 60 * 60 * 1000);
    return [{ start, end, mm: typeof item.value === "number" ? item.value : 0 }];
  });
}

function parseDurationHours(duration: string) {
  const match = /P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(duration || "");
  if (!match) return 1;
  const hours = Number(match[1] || 0) * 24 + Number(match[2] || 0) + Number(match[3] || 0) / 60;
  return hours || 1;
}

function morningHasSnow(
  morning: string,
  timeZone: string,
  snowfall: { start: Date; end: Date; mm: number }[],
  snowMentions: Date[],
  snowDepthMm: number | null
) {
  if (snowDepthMm != null && snowDepthMm > 0) return true;
  const windowStart = zonedTime(timeZone, addDays(morning, -1), 12);
  const windowEnd = zonedTime(timeZone, morning, 6);
  const covering = snowfall.filter((item) => item.start < windowEnd && item.end > windowStart);
  if (covering.length > 0) return covering.some((item) => item.mm > 0);
  return snowMentions.some((at) => at >= windowStart && at < windowEnd);
}

function zonedTime(timeZone: string, ymd: string, hour: number) {
  const [year, month, day] = ymd.split("-").map(Number);
  const guess = new Date(Date.UTC(year, month - 1, day, hour, 0, 0));
  const local = localParts(guess, timeZone);
  const [localYear, localMonth, localDay] = local.date.split("-").map(Number);
  const shown = Date.UTC(localYear, localMonth - 1, localDay, local.hour, 0, 0);
  return new Date(guess.getTime() - (shown - guess.getTime()));
}

async function collectObservations(features: any[]): Promise<{
  hours: HourReading[];
  station: { id: string; name: string | null } | null;
  snowDepthMm: number | null;
}> {
  const candidates = features.slice(0, 4).filter((feature) => feature?.properties?.stationIdentifier);
  const probes = await Promise.all(
    candidates.map(async (feature) => {
      const stationId = feature.properties.stationIdentifier as string;
      try {
        return (await stationReportsMoisture(stationId)) ? feature : null;
      } catch {
        return null;
      }
    })
  );
  const chosen = probes.find((feature) => feature);
  if (!chosen) return { hours: [], station: null, snowDepthMm: null };
  const stationId = chosen.properties.stationIdentifier as string;
  try {
    const reading = await fetchObservations(stationId);
    return {
      hours: reading.hours,
      snowDepthMm: reading.snowDepthMm,
      station: { id: stationId, name: chosen.properties.name || null },
    };
  } catch {
    return { hours: [], station: null, snowDepthMm: null };
  }
}

async function stationReportsMoisture(stationId: string) {
  const data = await fetchJson(
    `https://api.weather.gov/stations/${stationId}/observations?limit=8`
  );
  for (const feature of data.features || []) {
    const props = feature.properties || {};
    if (quantity(props.relativeHumidity) != null) return true;
    if (quantity(props.temperature) != null && quantity(props.dewpoint) != null) return true;
  }
  return false;
}

function relativeHumidityFromDewpoint(temperatureC: number, dewpointC: number) {
  const saturation = vaporPressure(temperatureC);
  const actual = vaporPressure(dewpointC);
  if (saturation <= 0) return null;
  return Math.min(100, Math.max(0, (100 * actual) / saturation));
}

function vaporPressure(celsius: number) {
  return 6.1094 * Math.exp((17.625 * celsius) / (celsius + 243.04));
}

async function fetchObservations(stationId: string): Promise<{
  hours: HourReading[];
  snowDepthMm: number | null;
}> {
  const start = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  let url = `https://api.weather.gov/stations/${stationId}/observations?start=${encodeURIComponent(start)}&limit=200`;
  const hours: HourReading[] = [];
  let snowDepthMm: number | null = null;
  for (let page = 0; page < 1 && url; page += 1) {
    const data = await fetchJson(url);
    for (const feature of data.features || []) {
      const props = feature.properties || {};
      if (snowDepthMm == null) {
        const depth = quantity(props.snowDepth);
        if (depth != null) snowDepthMm = depth;
      }
      const at = new Date(props.timestamp);
      const temperature = quantity(props.temperature);
      let humidity = quantity(props.relativeHumidity);
      if (humidity == null) {
        const dewpoint = quantity(props.dewpoint);
        if (temperature != null && dewpoint != null) {
          humidity = relativeHumidityFromDewpoint(temperature, dewpoint);
        }
      }
      if (Number.isNaN(at.getTime()) || temperature == null || humidity == null) continue;
      hours.push({
        at,
        temperatureC: temperature,
        relativeHumidity: humidity,
        source: "nws-observation",
      });
    }
    url = data.pagination?.next || "";
  }
  return { hours, snowDepthMm };
}

function mergeHours(observations: HourReading[], forecast: HourReading[]) {
  const byHour = new Map<number, HourReading>();
  for (const hour of forecast) byHour.set(hour.at.getTime(), hour);
  for (const hour of observations) byHour.set(hour.at.getTime(), hour);
  return [...byHour.values()].sort((a, b) => a.at.getTime() - b.at.getTime());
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
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "";
  const hour = Number(value("hour"));
  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    hour: hour === 24 ? 0 : hour,
  };
}

function localDate(date: Date, timeZone: string) {
  return localParts(date, timeZone).date;
}

function addDays(ymd: string, days: number) {
  const [year, month, day] = ymd.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return next.toISOString().slice(0, 10);
}

function dateRange(start: string, end: string) {
  const dates: string[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) dates.push(date);
  return dates;
}

function averageHours(hours: HourReading[]): Omit<DayWeather, "date"> | null {
  if (hours.length === 0) return null;
  const temperatureC = hours.reduce((sum, hour) => sum + hour.temperatureC, 0) / hours.length;
  const relativeHumidity = hours.reduce((sum, hour) => sum + hour.relativeHumidity, 0) / hours.length;
  const sources = new Set(hours.map((hour) => hour.source));
  const source = sources.size === 1 ? [...sources][0] : "mixed";
  return { temperatureC, relativeHumidity, source };
}

function weatherEnding(days: Map<string, DayWeather>, end: string, count: number) {
  return dateRange(addDays(end, 1 - count), end)
    .map((date) => days.get(date))
    .filter((day): day is DayWeather => Boolean(day))
    .map((day) => ({
      temperatureC: day.temperatureC,
      relativeHumidity: day.relativeHumidity,
    }));
}

function nightHours(hours: HourReading[], timeZone: string, morning: string) {
  const previous = addDays(morning, -1);
  return hours
    .map((hour) => ({ hour, local: localParts(hour.at, timeZone) }))
    .filter(({ local }) => {
      const evening = local.date === previous && local.hour >= 20;
      const early = local.date === morning && local.hour < 6;
      return evening || early;
    })
    .map(({ hour }) => ({
      temperatureC: hour.temperatureC,
      relativeHumidity: hour.relativeHumidity,
      hour: localParts(hour.at, timeZone).hour,
    }));
}

function scoreDisease(
  id: DiseaseId,
  daily: { temperatureC: number; relativeHumidity: number }[],
  night: { temperatureC: number; relativeHumidity: number; hour: number }[]
) {
  if (id === "dollar_spot") return dollarSpotRisk(daily);
  if (id === "brown_patch") return brownPatchRisk(night);
  if (id === "pythium") return pythiumRisk(daily);
  if (id === "anthracnose") return anthracnoseRisk(daily);
  if (id === "large_patch") return largePatchRisk(daily);
  return snowMoldRisk(daily);
}

function readingAtLocalHour(hours: HourReading[], timeZone: string, date: string, hour: number) {
  return hours.find((item) => {
    const local = localParts(item.at, timeZone);
    return local.date === date && local.hour === hour;
  });
}

function celsiusToFahrenheit(celsius: number) {
  return Math.round((celsius * 9) / 5 + 32);
}

async function fetchNasa(latitude: number, longitude: number, start: string, end: string) {
  const url =
    "https://power.larc.nasa.gov/api/temporal/daily/point?" +
    new URLSearchParams({
      parameters: "T2M,RH2M",
      community: "AG",
      longitude: String(longitude),
      latitude: String(latitude),
      start: start.replaceAll("-", ""),
      end: end.replaceAll("-", ""),
      format: "JSON",
    });
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  const found = new Map<string, DayWeather>();
  if (!response.ok) return found;
  const data = (await response.json()) as any;
  const temperature = data?.properties?.parameter?.T2M || {};
  const humidity = data?.properties?.parameter?.RH2M || {};
  for (const key of Object.keys(temperature)) {
    const temp = temperature[key];
    const humid = humidity[key];
    if (typeof temp !== "number" || typeof humid !== "number" || temp <= -900 || humid <= -900) continue;
    const date = `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}`;
    found.set(date, {
      date,
      temperatureC: temp,
      relativeHumidity: humid,
      source: "nasa-power",
    });
  }
  return found;
}
