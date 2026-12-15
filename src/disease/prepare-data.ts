import {
  DailyWeatherRecord,
  fetchNasaPowerDaily,
  fetchNasaPowerHourly,
  HourlyWeatherRecord,
} from "./nasa-power";
import {
  addDaysToDateString,
  fetchMetNorwayFromToday,
  jstTodayString,
} from "./met-norway-forecast";
import {
  calculateAllDiseaseRisks,
  DiseaseRiskResult,
  DiseaseWeatherInput,
} from "./disease-risk-calculator";

export interface DiseaseRiskOutlookPoint {
  date: string;
  risks: DiseaseRiskResult;
}

export interface MultiDayDiseaseRiskForecast {
  tomorrow: DiseaseRiskResult;
  dayAfterTomorrow: DiseaseRiskResult;
  outlook: DiseaseRiskOutlookPoint[];
}

/** MET compact は約10日先まで。今日0時からその先を切り捨てない。 */
const MET_OUTLOOK_HOURS = 24 * 11;

/**
 * NASA daily often lags several days with -999 fills.
 * Pull enough calendar days so Dollar Spot (5) / Pythium (7) /
 * Anthracnose & Large Patch (~10) can still find valid history.
 */
export const DISEASE_DAILY_FETCH_DAYS = 18;
export const DISEASE_HOURLY_FETCH_DAYS = 18;

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function aggregateHourlyToDaily(
  hourly: HourlyWeatherRecord[]
): DailyWeatherRecord[] {
  const byDate = new Map<string, { temps: number[]; humids: number[] }>();

  for (const row of hourly) {
    const date = row.datetime.split("T")[0];
    if (!byDate.has(date)) {
      byDate.set(date, { temps: [], humids: [] });
    }

    const bucket = byDate.get(date)!;
    if (row.temperature != null && !Number.isNaN(row.temperature)) {
      bucket.temps.push(row.temperature);
    }
    if (row.humidity != null && !Number.isNaN(row.humidity)) {
      bucket.humids.push(row.humidity);
    }
  }

  return Array.from(byDate.entries()).map(([date, bucket]) => ({
    date,
    temperature_avg: bucket.temps.length ? average(bucket.temps) : null,
    humidity_avg: bucket.humids.length ? average(bucket.humids) : null,
    temperature_max: bucket.temps.length ? Math.max(...bucket.temps) : null,
    temperature_min: bucket.temps.length ? Math.min(...bucket.temps) : null,
  }));
}

function buildTargetDateTimeJst(daysFromToday: number, hour = 6): string {
  const dateStr = addDaysToDateString(jstTodayString(), daysFromToday);
  const hourText = String(hour).padStart(2, "0");
  return `${dateStr}T${hourText}:00:00+09:00`;
}

function prepareWeatherAtTarget(
  nasaDaily: DailyWeatherRecord[],
  nasaHourly: HourlyWeatherRecord[],
  forecastHourly: HourlyWeatherRecord[],
  targetDateTime: string
): DiseaseWeatherInput {
  const targetMs = new Date(targetDateTime).getTime();
  const today = jstTodayString();
  const yesterday = addDaysToDateString(today, -1);

  const hourly = [...nasaHourly, ...forecastHourly]
    .filter((row) => new Date(row.datetime).getTime() <= targetMs)
    .sort(
      (a, b) =>
        new Date(a.datetime).getTime() - new Date(b.datetime).getTime()
    );

  const dailyMap = new Map<string, DailyWeatherRecord>();

  for (const row of nasaDaily) {
    if (row.date <= yesterday) {
      dailyMap.set(row.date, row);
    }
  }

  const forecastForDaily = forecastHourly.filter(
    (row) => new Date(row.datetime).getTime() <= targetMs
  );
  const forecastDaily = aggregateHourlyToDaily(forecastForDaily);

  for (const row of forecastDaily) {
    if (row.date < today) {
      continue;
    }

    const dayEndMs = new Date(`${row.date}T23:59:59+09:00`).getTime();
    if (targetMs >= dayEndMs) {
      dailyMap.set(row.date, row);
    }
  }

  const daily = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  return { daily, hourly };
}

function jstHourNow(): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  return hour === 24 ? 0 : hour;
}

function outlookTargetDateTimes(forecastHourly: HourlyWeatherRecord[]): string[] {
  if (forecastHourly.length === 0) {
    return [buildTargetDateTimeJst(1, 6), buildTargetDateTimeJst(2, 6)];
  }
  const startDay = jstHourNow() < 6 ? 0 : 1;
  const lastMs =
    forecastHourly.length === 0
      ? 0
      : Math.max(
          ...forecastHourly.map((row) => new Date(row.datetime).getTime())
        );
  const targets: string[] = [];

  for (let day = startDay; day <= 10; day++) {
    const target = buildTargetDateTimeJst(day, 6);
    const targetMs = new Date(target).getTime();
    if (lastMs > 0 && targetMs > lastMs + 6 * 60 * 60 * 1000) {
      break;
    }
    targets.push(target);
  }

  if (targets.length === 0) {
    return [buildTargetDateTimeJst(1, 6), buildTargetDateTimeJst(2, 6)];
  }
  return targets;
}

export function computeDiseaseRiskForecast(
  nasaDaily: DailyWeatherRecord[],
  nasaHourly: HourlyWeatherRecord[],
  forecastHourly: HourlyWeatherRecord[]
): MultiDayDiseaseRiskForecast {
  const scored = new Map<string, DiseaseRiskResult>();
  const scoreAt = (targetDateTime: string) => {
    const cached = scored.get(targetDateTime);
    if (cached) {
      return cached;
    }
    const risks = calculateAllDiseaseRisks(
      prepareWeatherAtTarget(
        nasaDaily,
        nasaHourly,
        forecastHourly,
        targetDateTime
      )
    );
    scored.set(targetDateTime, risks);
    return risks;
  };

  const targets = outlookTargetDateTimes(forecastHourly);

  return {
    tomorrow: scoreAt(buildTargetDateTimeJst(1, 6)),
    dayAfterTomorrow: scoreAt(buildTargetDateTimeJst(2, 6)),
    outlook: targets.map((targetDateTime) => ({
      date: targetDateTime.slice(0, 10),
      risks: scoreAt(targetDateTime),
    })),
  };
}

export async function fetchDiseaseRiskForecast(
  latitude: number,
  longitude: number
): Promise<MultiDayDiseaseRiskForecast> {
  const today = jstTodayString();
  const endDate = addDaysToDateString(today, -1);
  const dailyStartDate = addDaysToDateString(today, -DISEASE_DAILY_FETCH_DAYS);
  const hourlyStartDate = addDaysToDateString(today, -DISEASE_HOURLY_FETCH_DAYS);

  const [nasaDaily, nasaHourly, forecastHourly] = await Promise.all([
    fetchNasaPowerDaily(latitude, longitude, dailyStartDate, endDate),
    fetchNasaPowerHourly(latitude, longitude, hourlyStartDate, endDate),
    fetchMetNorwayFromToday(latitude, longitude, MET_OUTLOOK_HOURS),
  ]);

  return computeDiseaseRiskForecast(nasaDaily, nasaHourly, forecastHourly);
}
