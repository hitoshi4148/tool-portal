/**
 * Starting scores from the Japan forecast, plus a snow-mold hypothesis.
 * Temperature is Celsius. These are not validated US models and are not
 * the chance that the disease is present.
 */

export interface DailyWeather {
  temperatureC: number;
  relativeHumidity: number;
}

export interface HourWeather {
  temperatureC: number;
  relativeHumidity: number;
  hour: number;
}

export type DiseaseId =
  | "dollar_spot"
  | "brown_patch"
  | "pythium"
  | "anthracnose"
  | "large_patch"
  | "snow_mold";

export function dollarSpotRisk(days: DailyWeather[]): number | null {
  if (days.length < 5) return null;
  const recent = days.slice(-5);
  const temperature = average(recent.map((day) => day.temperatureC));
  const humidity = average(recent.map((day) => day.relativeHumidity));
  let score = 0;
  if (temperature >= 15 && temperature <= 30) {
    score +=
      temperature <= 25 ? ((temperature - 15) / 10) * 50 : ((30 - temperature) / 5) * 50;
  }
  if (humidity >= 60) score += ((humidity - 60) / 40) * 50;
  if (temperature > 30) score *= Math.max(0, 1 - (temperature - 30) / 10);
  return clamp(score);
}

/** Share of the night (8 p.m. through 5 a.m.) that was at least 20°C and 90% humidity. */
export function brownPatchRisk(hours: HourWeather[]): number | null {
  const night = hours.filter((hour) => hour.hour >= 20 || hour.hour < 6);
  if (night.length === 0) return null;
  const favorable = night.filter(
    (hour) => hour.temperatureC >= 20 && hour.relativeHumidity >= 90
  ).length;
  const ratio = (favorable / night.length) * 100;
  return clamp((ratio / 50) * 100);
}

/** Hot, humid days in the last week. Seven such days approach 100. */
export function pythiumRisk(days: DailyWeather[]): number | null {
  if (days.length === 0) return null;
  const recent = days.slice(-7);
  const favorable = recent.filter(
    (day) => day.temperatureC >= 25 && day.relativeHumidity >= 85
  ).length;
  if (favorable === 0) return 0;
  return clamp(100 * (1 - Math.exp(-0.3 * favorable)));
}

export function anthracnoseRisk(days: DailyWeather[]): number | null {
  if (days.length === 0) return null;
  const recent = days.slice(-10);
  let tempSum = 0;
  let tempDays = 0;
  let consecutive = 0;
  let maxConsecutive = 0;
  for (const day of recent) {
    if (day.temperatureC >= 15 && day.temperatureC <= 30) {
      const dayScore =
        day.temperatureC <= 25
          ? ((day.temperatureC - 15) / 10) * 10
          : ((30 - day.temperatureC) / 5) * 10;
      tempSum += dayScore;
      tempDays += 1;
    }
    if (day.temperatureC > 25) {
      consecutive += 1;
      maxConsecutive = Math.max(maxConsecutive, consecutive);
    } else {
      consecutive = 0;
    }
  }
  let score = 0;
  if (tempDays > 0) score += (tempSum / tempDays) * 5;
  if (maxConsecutive >= 5) score += Math.min(50, (maxConsecutive - 5) * 10);
  const humidity = average(recent.map((day) => day.relativeHumidity));
  if (humidity >= 70) score += ((humidity - 70) / 30) * 10;
  return clamp(score);
}

/** Cool days accumulate. A day above 25°C or below 8°C clears the total. */
export function largePatchRisk(days: DailyWeather[]): number | null {
  if (days.length === 0) return null;
  const recent = days.slice(-10);
  let accumulated = 0;
  for (const day of recent) {
    const temperature = day.temperatureC;
    if (temperature > 25 || temperature < 8) {
      accumulated = 0;
      continue;
    }
    if (temperature >= 10 && temperature <= 20) {
      accumulated +=
        temperature <= 15 ? ((temperature - 10) / 5) * 10 : ((20 - temperature) / 5) * 10;
    }
  }
  const evaluationDays = Math.min(8, recent.length);
  if (evaluationDays === 0) return 0;
  return clamp((accumulated / (evaluationDays * 10)) * 100);
}

/**
 * Cool and wet over five days, peaking near 3°C.
 * This does not know whether snow is on the ground.
 */
export function snowMoldRisk(days: DailyWeather[]): number | null {
  if (days.length < 5) return null;
  const recent = days.slice(-5);
  const temperature = average(recent.map((day) => day.temperatureC));
  const humidity = average(recent.map((day) => day.relativeHumidity));
  let score = 0;
  if (temperature > -2 && temperature < 12) {
    score +=
      temperature <= 3 ? ((temperature + 2) / 5) * 50 : ((12 - temperature) / 9) * 50;
  }
  if (humidity >= 80) score += ((Math.min(100, humidity) - 80) / 20) * 50;
  return clamp(score);
}

export function diseasesForGreens(greens: string, includeSnowMold: boolean): DiseaseId[] {
  if (greens === "cool") {
    const diseases: DiseaseId[] = ["dollar_spot", "brown_patch", "pythium", "anthracnose"];
    if (includeSnowMold) diseases.push("snow_mold");
    return diseases;
  }
  if (greens === "bermuda" || greens === "zoysia") {
    return ["large_patch", "dollar_spot", "pythium"];
  }
  return ["dollar_spot", "pythium"];
}

export const DISEASE_NAMES: Record<DiseaseId, string> = {
  dollar_spot: "Dollar spot",
  brown_patch: "Brown patch",
  pythium: "Pythium",
  anthracnose: "Anthracnose",
  large_patch: "Large patch",
  snow_mold: "Snow mold",
};

function average(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function clamp(score: number) {
  return Math.round(Math.min(100, Math.max(0, score)));
}
