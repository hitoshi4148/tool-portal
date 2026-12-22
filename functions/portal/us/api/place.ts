const USER_AGENT = "TurfToolsUS/0.1 (https://www.turf-tools.jp/portal/us/)";

export const onRequestGet: PagesFunction = async (context) => {
  const url = new URL(context.request.url);
  const latitude = Number(url.searchParams.get("lat"));
  const longitude = Number(url.searchParams.get("lon"));

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return Response.json({ success: false, error: "Enter a latitude and longitude." }, { status: 400 });
  }
  if (latitude < 15 || latitude > 72 || longitude < -180 || longitude > -60) {
    return Response.json(
      { success: false, error: "That location is outside the US coverage of this forecast." },
      { status: 400 }
    );
  }

  const response = await fetch(
    `https://api.weather.gov/points/${nwsCoord(latitude)},${nwsCoord(longitude)}`,
    {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/geo+json, application/json",
      },
    }
  );
  if (!response.ok) {
    return Response.json({ success: false, error: "The National Weather Service has no forecast for this location." }, { status: 502 });
  }

  const point = (await response.json()) as {
    properties?: {
      timeZone?: string;
      relativeLocation?: { properties?: { city?: string; state?: string } };
    };
  };
  const timeZone = point.properties?.timeZone || "";
  if (!isTimeZone(timeZone)) {
    return Response.json({ success: false, error: "The National Weather Service has no forecast for this location." }, { status: 502 });
  }

  const relative = point.properties?.relativeLocation?.properties || {};
  return Response.json({
    success: true,
    lat: latitude,
    lon: longitude,
    timeZone,
    city: relative.city || "",
    state: relative.state || "",
  });
};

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
