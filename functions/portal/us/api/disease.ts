import { buildDiseaseForecast } from "../forecast";

const ALLOWED_GREENS = new Set(["cool", "bermuda", "zoysia", "other"]);

export const onRequestGet: PagesFunction = async (context) => {
  try {
    const url = new URL(context.request.url);
    const latitude = Number(url.searchParams.get("lat"));
    const longitude = Number(url.searchParams.get("lon"));
    const timeZone = url.searchParams.get("timeZone") || "";
    const greens = url.searchParams.get("greens") || "";
    const snowMold = url.searchParams.get("snowMold") === "1";

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return json({ success: false, error: "Enter a latitude and longitude." }, 400);
    }
    if (latitude < 15 || latitude > 72 || longitude < -180 || longitude > -60) {
      return json(
        { success: false, error: "That location is outside the US coverage of this forecast." },
        400
      );
    }
    if (!isTimeZone(timeZone)) {
      return json({ success: false, error: "Unknown time zone." }, 400);
    }
    if (!ALLOWED_GREENS.has(greens)) {
      return json({ success: false, error: "Choose a grass type before a score is shown." }, 400);
    }

    const data = await buildDiseaseForecast({
      latitude,
      longitude,
      timeZone,
      greens,
      snowMold,
    });
    return json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The disease forecast could not be loaded.";
    return json({ success: false, error: message }, 502);
  }
};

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
