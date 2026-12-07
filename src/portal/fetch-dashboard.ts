import { CBI_HISTORY_FETCH_DAYS } from "../cbi/cbi-config";
import { computeBentCbiReport } from "../cbi/prepare-cbi";
import {
  addDaysToDateString,
  extractMetNorwayForecast,
  jstTodayString,
} from "../disease/met-norway-forecast";
import {
  DailyWeatherRecord,
  fetchNasaPowerDaily,
  fetchNasaPowerHourly,
  filterDailyByDateRange,
} from "../disease/nasa-power";
import {
  computeDiseaseRiskForecast,
  DISEASE_DAILY_FETCH_DAYS,
  DISEASE_HOURLY_FETCH_DAYS,
} from "../disease/prepare-data";
import { buildGpSeriesList } from "../growth-potential/gp-calculator";
import {
  buildMonthlyAverageTemperatures,
  getLastCalendarYearJst,
} from "../growth-potential/monthly-temperature";
import { buildSprayDayStatuses, SprayStatus } from "../spray/day-status";
import { fetchMet } from "../spray/met";
import { judge } from "../spray/judge";
import { extractHourlyWeather } from "../weather/hourly";

export interface PortalDashboardData {
  weather: ReturnType<typeof extractHourlyWeather>;
  diseaseRisk: ReturnType<typeof computeDiseaseRiskForecast>;
  growthPotential: {
    year: number;
    monthlyTemperatures: Array<number | null>;
    series: ReturnType<typeof buildGpSeriesList>;
  };
  sprayForecast: ReturnType<typeof judge>;
  sprayDayStatus: Record<string, SprayStatus>;
  bentCarbonBalance: ReturnType<typeof computeBentCbiReport>;
}

export async function fetchPortalDashboard(
  latitude: number,
  longitude: number,
  warmGrass: string,
  coolGrass: string
): Promise<PortalDashboardData> {
  const lastYear = getLastCalendarYearJst();
  const today = jstTodayString();
  const endDate = addDaysToDateString(today, -1);
  const diseaseStartDate = addDaysToDateString(today, -DISEASE_DAILY_FETCH_DAYS);
  // Shared hourly window covers CBI energy + disease (NASA hourly lag).
  const hourlyHistoryStartDate = addDaysToDateString(
    today,
    -Math.max(DISEASE_HOURLY_FETCH_DAYS, CBI_HISTORY_FETCH_DAYS)
  );

  const [metData, nasaDailyAll, nasaHourly] = await Promise.all([
    fetchMet(latitude, longitude),
    fetchNasaPowerDaily(
      latitude,
      longitude,
      `${lastYear}-01-01`,
      endDate
    ),
    fetchNasaPowerHourly(latitude, longitude, hourlyHistoryStartDate, endDate),
  ]);

  const weather = extractHourlyWeather(metData.properties.timeseries, 48);
  const forecastHourly = extractMetNorwayForecast(metData, 72);
  const nasaDailyForDisease = filterDailyByDateRange(
    nasaDailyAll,
    diseaseStartDate,
    endDate
  );
  const diseaseRisk = computeDiseaseRiskForecast(
    nasaDailyForDisease,
    nasaHourly,
    forecastHourly
  );

  const lastYearDaily = nasaDailyAll.filter((row: DailyWeatherRecord) =>
    row.date.startsWith(String(lastYear))
  );
  const { year, monthlyTemperatures } = buildMonthlyAverageTemperatures(
    lastYearDaily,
    lastYear
  );

  const sprayForecast = judge(metData.properties.timeseries);

  return {
    weather,
    diseaseRisk,
    growthPotential: {
      year,
      monthlyTemperatures,
      series: buildGpSeriesList(warmGrass, coolGrass, monthlyTemperatures),
    },
    sprayForecast,
    sprayDayStatus: buildSprayDayStatuses(sprayForecast),
    bentCarbonBalance: computeBentCbiReport(metData, nasaHourly),
  };
}
