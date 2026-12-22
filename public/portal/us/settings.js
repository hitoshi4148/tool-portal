const US_PORTAL_SETTINGS_COOKIE = "usPortalSettings";
const US_PORTAL_SETTINGS_MAX_AGE = 60 * 60 * 24 * 365;

function readUsPortalSettings() {
  const row = document.cookie
    .split("; ")
    .find((item) => item.startsWith(`${US_PORTAL_SETTINGS_COOKIE}=`));
  if (!row) {
    return {};
  }

  try {
    const parsed = JSON.parse(
      decodeURIComponent(row.slice(US_PORTAL_SETTINGS_COOKIE.length + 1))
    );
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeUsPortalSettings(settings) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${US_PORTAL_SETTINGS_COOKIE}=${encodeURIComponent(
    JSON.stringify(settings)
  )}; Max-Age=${US_PORTAL_SETTINGS_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
}

function readUsPortalPlace() {
  const settings = readUsPortalSettings();
  const lat = Number(settings.lat);
  const lon = Number(settings.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return null;
  }
  return {
    lat,
    lon,
    city: settings.city || "",
    state: settings.state || "",
    timeZone: settings.timeZone || "",
    label: settings.label || "",
    placeName: settings.placeName || "",
  };
}

function readUsPortalTurf() {
  const settings = readUsPortalSettings();
  return {
    placeName: String(settings.placeName || "").trim(),
    warmGrass: settings.warmGrass || "Unspecified",
    coolGrass: settings.coolGrass || "Unspecified",
    overseed: settings.overseed === "Yes" ? "Yes" : "No",
  };
}

function writeUsPortalPlace(place) {
  writeUsPortalSettings({
    ...readUsPortalSettings(),
    lat: place.lat,
    lon: place.lon,
    city: place.city || "",
    state: place.state || "",
    timeZone: place.timeZone || "",
    label: place.label || "",
  });
}

function formatUsPortalPlace(place) {
  if (!place) return "";
  const placeName = String(place.placeName || "").trim();
  if (placeName) return placeName;
  if (place.label) return place.label;
  const city = String(place.city || "")
    .split(/[-,(]/)[0]
    .trim();
  const state = String(place.state || "").trim();
  if (city && state) return `${city}, ${state}`;
  if (city) return city;
  return `${Number(place.lat).toFixed(4)}, ${Number(place.lon).toFixed(4)}`;
}

function isUsPortalDevMode() {
  const host = location.hostname;
  const local = host === "127.0.0.1" || host === "localhost";
  return local || new URLSearchParams(location.search).get("dev") === "1";
}

window.UsPortalSettings = {
  cookieName: US_PORTAL_SETTINGS_COOKIE,
  read: readUsPortalSettings,
  write: writeUsPortalSettings,
  readPlace: readUsPortalPlace,
  writePlace: writeUsPortalPlace,
  readTurf: readUsPortalTurf,
  formatPlace: formatUsPortalPlace,
  isDevMode: isUsPortalDevMode,
};
