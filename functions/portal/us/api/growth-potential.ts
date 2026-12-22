import { buildGpSeriesList } from "../../../../src/growth-potential/gp-calculator";
import {
  fetchLastYearMonthlyAverageTemperatures,
  getLastCalendarYear,
} from "../../../../src/growth-potential/monthly-temperature";

const WARM_UNSPECIFIED = "Unspecified";
const COOL_UNSPECIFIED = "Unspecified";

export const onRequestGet: PagesFunction = async (context) => {
  try {
    const url = new URL(context.request.url);
    const lat = Number(url.searchParams.get("lat"));
    const lon = Number(url.searchParams.get("lon"));
    const timeZone = url.searchParams.get("timeZone") || "";
    const warmGrass = normalizeWarmGrass(url.searchParams.get("warmGrass"));
    const coolGrass = normalizeCoolGrass(url.searchParams.get("coolGrass"));

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return json({ success: false, error: "Enter a latitude and longitude." }, 400);
    }
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return json({ success: false, error: "Enter a valid latitude and longitude." }, 400);
    }
    if (!isTimeZone(timeZone)) {
      return json({ success: false, error: "Unknown time zone." }, 400);
    }

    const { year, monthlyTemperatures } =
      await fetchLastYearMonthlyAverageTemperatures(
        lat,
        lon,
        getLastCalendarYear(timeZone)
      );
    const series = buildGpSeriesList(
      warmGrass,
      coolGrass,
      monthlyTemperatures,
      "en"
    ).map((item) => ({
      ...item,
      label: friendlyGpLabel(item.label),
      grassName: friendlyGpLabel(item.grassName),
    }));

    return json({
      success: true,
      year,
      monthlyTemperatures,
      series,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Growth potential could not be loaded.";
    return json({ success: false, error: message }, 502);
  }
};

function friendlyGpLabel(label: string) {
  if (label === "Warm-season: Unspecified (C4)") return "Warm-season: Not sure";
  if (label === "Cool-season: Unspecified (C3)") return "Cool-season: Not sure";
  if (label === "Unspecified (C4)") return "Typical warm-season";
  if (label === "Unspecified (C3)") return "Typical cool-season";
  return label;
}

function normalizeWarmGrass(value: string | null) {
  const name = String(value || "").trim();
  if (!name || name === WARM_UNSPECIFIED) {
    return "Unspecified (C4)";
  }
  return name;
}

function normalizeCoolGrass(value: string | null) {
  const name = String(value || "").trim();
  if (!name || name === COOL_UNSPECIFIED) {
    return "Unspecified (C3)";
  }
  return name;
}

function isTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}
