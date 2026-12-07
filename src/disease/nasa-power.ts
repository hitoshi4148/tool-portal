import { fetchJsonWithRetry } from "../shared/fetch-json-with-retry";

export interface DailyWeatherRecord {
  date: string;
  temperature_avg: number | null;
  humidity_avg: number | null;
  temperature_max: number | null;
  temperature_min: number | null;
}

export interface HourlyWeatherRecord {
  datetime: string;
  temperature: number | null;
  humidity: number | null;
  /** Hourly surface shortwave downwelling (Wh/m²), NASA POWER ALLSKY_SFC_SW_DWN */
  shortwaveRadiation?: number | null;
  /** 0–1 fraction, MET locationforecast cloud_area_fraction */
  cloudAreaFraction?: number | null;
}

/** NASA POWER fill / missing sentinel (commonly -999). */
export function isNasaMissingValue(value: number | null | undefined): boolean {
  return value == null || !Number.isFinite(value) || value <= -900;
}

function formatDateForNasa(date: string): string {
  return date.replace(/-/g, "");
}

function nasaNumber(value: number | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const numeric = Number(value);
  return isNasaMissingValue(numeric) ? null : numeric;
}

function normalizeDaily(rawData: {
  properties?: { parameter?: Record<string, Record<string, number>> };
}): DailyWeatherRecord[] {
  const parameter = rawData.properties?.parameter;
  if (!parameter) {
    throw new Error("Invalid NASA POWER daily response");
  }

  const t2m = parameter.T2M ?? {};
  const rh2m = parameter.RH2M ?? {};
  const t2mMax = parameter.T2M_MAX ?? {};
  const t2mMin = parameter.T2M_MIN ?? {};

  return Object.keys(t2m)
    .sort()
    .map((dateKey) => {
      const year = dateKey.substring(0, 4);
      const month = dateKey.substring(4, 6);
      const day = dateKey.substring(6, 8);

      return {
        date: `${year}-${month}-${day}`,
        temperature_avg: nasaNumber(t2m[dateKey]),
        humidity_avg: nasaNumber(rh2m[dateKey]),
        temperature_max: nasaNumber(t2mMax[dateKey]),
        temperature_min: nasaNumber(t2mMin[dateKey]),
      };
    });
}

/**
 * NASA POWER hourly defaults to LST. We request UTC explicitly, then convert to JST.
 * Treating LST as UTC and adding +9h inverted day/night for Japan and broke CBI / disease history.
 */
function normalizeHourlyUtcToJst(rawData: {
  properties?: { parameter?: Record<string, Record<string, number>> };
}): HourlyWeatherRecord[] {
  const parameter = rawData.properties?.parameter;
  if (!parameter) {
    throw new Error("Invalid NASA POWER hourly response");
  }

  const t2m = parameter.T2M ?? {};
  const rh2m = parameter.RH2M ?? {};
  const sw = parameter.ALLSKY_SFC_SW_DWN ?? {};

  return Object.keys(t2m)
    .sort()
    .map((timestamp) => {
      const year = timestamp.substring(0, 4);
      const month = timestamp.substring(4, 6);
      const day = timestamp.substring(6, 8);
      const hour = timestamp.substring(8, 10);
      const utcDate = new Date(`${year}-${month}-${day}T${hour}:00:00Z`);
      const jstDate = new Date(utcDate.getTime() + 9 * 60 * 60 * 1000);
      const jstYear = jstDate.getUTCFullYear();
      const jstMonth = String(jstDate.getUTCMonth() + 1).padStart(2, "0");
      const jstDay = String(jstDate.getUTCDate()).padStart(2, "0");
      const jstHour = String(jstDate.getUTCHours()).padStart(2, "0");

      return {
        datetime: `${jstYear}-${jstMonth}-${jstDay}T${jstHour}:00:00+09:00`,
        temperature: nasaNumber(t2m[timestamp]),
        humidity: nasaNumber(rh2m[timestamp]),
        shortwaveRadiation: nasaNumber(sw[timestamp]),
      };
    });
}

export function filterDailyByDateRange(
  daily: DailyWeatherRecord[],
  startDate: string,
  endDate: string
): DailyWeatherRecord[] {
  return daily.filter((row) => row.date >= startDate && row.date <= endDate);
}

async function fetchRaw(url: string) {
  const data = await fetchJsonWithRetry<{
    messages?: Array<{ severity: string; message: string }>;
    properties?: { parameter?: Record<string, Record<string, number>> };
  }>(url, {}, { label: "NASA POWER" });
  const messages = data.messages;
  const errors = messages?.filter((msg) => msg.severity === "ERROR") ?? [];
  if (errors.length > 0) {
    throw new Error(`NASA POWER API error: ${errors.map((m) => m.message).join(", ")}`);
  }

  return data;
}

export async function fetchNasaPowerDaily(
  latitude: number,
  longitude: number,
  startDate: string,
  endDate: string
): Promise<DailyWeatherRecord[]> {
  const params = new URLSearchParams({
    parameters: "T2M,RH2M,T2M_MAX,T2M_MIN",
    community: "AG",
    longitude: String(longitude),
    latitude: String(latitude),
    start: formatDateForNasa(startDate),
    end: formatDateForNasa(endDate),
    format: "JSON",
  });

  const data = await fetchRaw(
    `https://power.larc.nasa.gov/api/temporal/daily/point?${params.toString()}`
  );
  return normalizeDaily(data);
}

export async function fetchNasaPowerHourly(
  latitude: number,
  longitude: number,
  startDate: string,
  endDate: string
): Promise<HourlyWeatherRecord[]> {
  const params = new URLSearchParams({
    parameters: "T2M,RH2M,ALLSKY_SFC_SW_DWN",
    community: "AG",
    longitude: String(longitude),
    latitude: String(latitude),
    start: formatDateForNasa(startDate),
    end: formatDateForNasa(endDate),
    format: "JSON",
    "time-standard": "UTC",
  });

  const data = await fetchRaw(
    `https://power.larc.nasa.gov/api/temporal/hourly/point?${params.toString()}`
  );
  return normalizeHourlyUtcToJst(data);
}
