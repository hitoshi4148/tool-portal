const COOKIE_NAME = "portalSettings";
const SPRAY_CACHE_KEY = "portalSprayForecastCache";
const SPRAY_CACHE_TTL_MS = 60 * 60 * 1000;
const DASHBOARD_API = "/portal/api/dashboard";
/** Keep in sync with functions/portal/api/dashboard.ts DASHBOARD_CACHE_VERSION */
const DASHBOARD_CACHE_VERSION = "20261207cbi2";
const CBI_API = "/portal/api/cbi";
const GDD_API = "/portal/api/gdd";
const GEOCODE_API = "/portal/api/geocode";
const AGROMAP_COOKIE_DAYS = 365;
const LOCATION_NOT_SET_MESSAGE =
  "施設の場所が未設定です。右上の「⚙ 設定」から緯度・経度を入力してください";

const API_RETRYABLE_STATUSES = new Set([502, 503, 504, 520, 524, 525]);
const API_MAX_INFRA_RETRIES = 5;
const API_RETRY_BASE_MS = 2000;

function isHtmlApiBody(text) {
  const trimmed = text.trimStart();
  return trimmed.startsWith("<") || trimmed.startsWith("<!");
}

function apiRetryDelayMs(attempt) {
  const base = API_RETRY_BASE_MS * 2 ** attempt;
  const jitter = Math.random() * 400;
  return base + jitter;
}

function shouldRetryInfraResponse(status, text) {
  if (API_RETRYABLE_STATUSES.has(status)) {
    return true;
  }
  return isHtmlApiBody(text);
}

function buildApiJsonError(status, text) {
  if (isHtmlApiBody(text)) {
    const isLocalDevHost =
      location.hostname === "localhost" || location.hostname === "127.0.0.1";
    const hint = isLocalDevHost
      ? "開発時は tool-portal で npm run dev を実行し、http://127.0.0.1:8788/portal/ から開いてください（Live Server 等の静的サーバーでは API が動きません）。"
      : "サーバーが HTML を返しました。https://www.turf-tools.jp/portal/ から開き直すか、しばらく待って再読み込みしてください。";
    return new Error(`API 応答が JSON ではありません。${hint}`);
  }

  return new Error(
    `API 応答の解析に失敗しました（${status}）: ${text.slice(0, 120)}`
  );
}

const WEATHER_FETCH_USER_ERROR =
  "気象データの取得に失敗しました。再読み込みしてください。";

function toPublicDashboardError(message) {
  const text = String(message || "");
  if (
    /Invalid JSON|Unterminated|Unexpected end|Unexpected token|JSON at position|Incomplete response|Empty response|timed out|Fetch timed out|MET API error|NASA POWER API error|API 応答の解析に失敗|network/i.test(
      text
    )
  ) {
    return WEATHER_FETCH_USER_ERROR;
  }
  return text || WEATHER_FETCH_USER_ERROR;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchApiJson(url, init = {}) {
  let lastError = null;

  for (let attempt = 0; attempt <= API_MAX_INFRA_RETRIES; attempt += 1) {
    const response = await fetch(url, init);
    const text = await response.text();

    if (shouldRetryInfraResponse(response.status, text)) {
      lastError = buildApiJsonError(response.status, text);
      if (attempt < API_MAX_INFRA_RETRIES) {
        await sleep(apiRetryDelayMs(attempt));
        continue;
      }
      throw lastError;
    }

    try {
      return JSON.parse(text);
    } catch {
      throw buildApiJsonError(response.status, text);
    }
  }

  throw lastError ?? new Error("API 応答の取得に失敗しました。");
}

const GERMINATION_GDD_CONFIG = {
  "未指定(C4)": { baseTemp: 15, targetGdd: 100 },
  ノシバ: { baseTemp: 15, targetGdd: 100 },
  高麗芝: { baseTemp: 15, targetGdd: 100 },
  バミューダ: { baseTemp: 15, targetGdd: 60 },
  パスパラム: { baseTemp: 15, targetGdd: 60 },
  "未指定(C3)": { baseTemp: 10, targetGdd: 100 },
  ベントグラス: { baseTemp: 10, targetGdd: 50 },
  クリーピングベントグラス: { baseTemp: 10, targetGdd: 50 },
  ペレニアルライグラス: { baseTemp: 10, targetGdd: 45 },
  ケンタッキーブルーグラス: { baseTemp: 10, targetGdd: 100 },
  トールフェスク: { baseTemp: 10, targetGdd: 70 },
};

function getGerminationGddConfig(grassName) {
  if (GERMINATION_GDD_CONFIG[grassName]) {
    return GERMINATION_GDD_CONFIG[grassName];
  }
  return {
    baseTemp: grassName.includes("C3") ? 10 : 15,
    targetGdd: 100,
  };
}

const WEATHER_ICONS = {
  晴れ: "☀️",
  くもり: "☁️",
  弱い雨: "🌦️",
  雨強め: "🌧️",
};

function sunEventJstHour(dateKey, lat, lon, rising) {
  const [year, month, day] = String(dateKey).split("-").map(Number);
  if (!year || !month || !day) {
    return null;
  }

  const rad = Math.PI / 180;
  const zenith = 90.833;
  const n1 = Math.floor((275 * month) / 9);
  const n2 = Math.floor((month + 9) / 12);
  const n3 = 1 + Math.floor((year - 4 * Math.floor(year / 4) + 2) / 3);
  const dayOfYear = n1 - n2 * n3 + day - 30;
  const lngHour = lon / 15;
  const t = rising
    ? dayOfYear + (6 - lngHour) / 24
    : dayOfYear + (18 - lngHour) / 24;
  const meanAnomaly = 0.9856 * t - 3.289;
  let trueLong =
    meanAnomaly +
    1.916 * Math.sin(meanAnomaly * rad) +
    0.02 * Math.sin(2 * meanAnomaly * rad) +
    282.634;
  trueLong = ((trueLong % 360) + 360) % 360;
  let rightAscension = Math.atan(0.91764 * Math.tan(trueLong * rad)) / rad;
  rightAscension = ((rightAscension % 360) + 360) % 360;
  const longQuad = Math.floor(trueLong / 90) * 90;
  const ascQuad = Math.floor(rightAscension / 90) * 90;
  rightAscension = (rightAscension + (longQuad - ascQuad)) / 15;
  const sinDec = 0.39782 * Math.sin(trueLong * rad);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosHour =
    (Math.cos(zenith * rad) - sinDec * Math.sin(lat * rad)) /
    (cosDec * Math.cos(lat * rad));
  if (cosHour > 1 || cosHour < -1) {
    return null;
  }

  let hourAngle = rising
    ? 360 - Math.acos(cosHour) / rad
    : Math.acos(cosHour) / rad;
  hourAngle /= 15;
  const localMean = hourAngle + rightAscension - 0.06571 * t - 6.622;
  let utcHour = localMean - lngHour;
  utcHour = ((utcHour % 24) + 24) % 24;
  return (utcHour + 9) % 24;
}

function isNightHour(hour, dateKey, lat, lon) {
  const latitude = Number(lat);
  const longitude = Number(lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return hour < 6 || hour >= 18;
  }

  const sunrise = sunEventJstHour(dateKey, latitude, longitude, true);
  const sunset = sunEventJstHour(dateKey, latitude, longitude, false);
  if (sunrise === null || sunset === null) {
    return hour < 6 || hour >= 18;
  }
  return hour < sunrise || hour >= sunset;
}

function weatherIconForHour(condition, hour, dateKey, lat, lon) {
  if (condition === "晴れ" && isNightHour(hour, dateKey, lat, lon)) {
    return "🌙";
  }
  return WEATHER_ICONS[condition] || "☁️";
}

function setCookie(name, value, days = 30) {
  const date = new Date();
  date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000);
  document.cookie =
    name + "=" + encodeURIComponent(value) + ";expires=" + date.toUTCString() + ";path=/";
}

function setAgromapCookie(name, value) {
  const date = new Date();
  date.setTime(date.getTime() + AGROMAP_COOKIE_DAYS * 24 * 60 * 60 * 1000);
  document.cookie =
    name +
    "=" +
    encodeURIComponent(value) +
    ";expires=" +
    date.toUTCString() +
    ";path=/;SameSite=Lax";
}

function getCookie(name) {
  const nameEQ = name + "=";
  const parts = document.cookie.split(";");
  for (const part of parts) {
    let c = part;
    while (c.charAt(0) === " ") c = c.substring(1);
    if (c.indexOf(nameEQ) === 0) {
      return decodeURIComponent(c.substring(nameEQ.length));
    }
  }
  return null;
}

function getDefaultSettings() {
  return {
    facilityName: "",
    lat: "",
    lon: "",
    locationType: "未指定",
    greenType: "未指定",
    overseed: "無",
    warmGrass: "未指定(C4)",
    coolGrass: "未指定(C3)",
    locationName: "",
    responseMode: "慎重に回答",
  };
}

function formatPortalTitle(facilityName, locationName = "") {
  const name = facilityName.trim();
  const place = locationName.trim();
  const placePart = place ? `(${place})` : "";
  const prefix = name ? `${name}${placePart}` : placePart;
  return prefix ? `${prefix}芝しごとポータル` : "芝しごとポータル";
}

function updatePortalTitle(settings = loadSettings()) {
  const prefixEl = document.getElementById("portal-title-prefix");
  const name = (settings.facilityName ?? "").trim();
  const place = (settings.locationName ?? "").trim();
  const placePart = place ? `(${place})` : "";
  const prefix = name ? `${name}${placePart}` : placePart;

  if (prefixEl) {
    prefixEl.textContent = prefix;
    prefixEl.classList.toggle("hidden", !prefix);
  }

  // GA4 のページタイトル集計を施設名・地名で分割しないため、document.title は固定のままにする。
  document.title = "芝しごとポータル";
}

const WARM_GRASS_LEGACY = {
  未指定: "未指定(C4)",
};

const COOL_GRASS_LEGACY = {
  未指定: "未指定(C3)",
  ベント: "ベントグラス",
  ニューベント: "クリーピングベントグラス",
  ライグラス: "ペレニアルライグラス",
  ブルーグラス: "ケンタッキーブルーグラス",
  フェスク: "トールフェスク",
};

function normalizeGrassSettings(settings) {
  return {
    ...settings,
    warmGrass: WARM_GRASS_LEGACY[settings.warmGrass] ?? settings.warmGrass,
    coolGrass: COOL_GRASS_LEGACY[settings.coolGrass] ?? settings.coolGrass,
  };
}

function loadSettings() {
  const defaults = getDefaultSettings();

  const legacyLat = getCookie("forecast_lat");
  const legacyLon = getCookie("forecast_lon");
  if (legacyLat && legacyLon) {
    defaults.lat = legacyLat;
    defaults.lon = legacyLon;
  }

  const raw = getCookie(COOKIE_NAME);
  if (!raw) {
    return defaults;
  }

  try {
    const parsed = normalizeGrassSettings({ ...defaults, ...JSON.parse(raw) });
    if (!parsed.responseMode) {
      parsed.responseMode = "慎重に回答";
    }
    return parsed;
  } catch {
    return defaults;
  }
}

function saveSettings(settings) {
  setCookie(COOKIE_NAME, JSON.stringify(settings));
}

function formatLocationKey(lat, lon) {
  return `${parseFloat(lat).toFixed(4)},${parseFloat(lon).toFixed(4)}`;
}

function cacheSprayForecast(lat, lon, results) {
  try {
    sessionStorage.setItem(
      SPRAY_CACHE_KEY,
      JSON.stringify({
        locationKey: formatLocationKey(lat, lon),
        fetchedAt: Date.now(),
        results,
      }),
    );
  } catch {
    /* sessionStorage unavailable */
  }
}

function hasLocation(settings) {
  return settings.lat !== "" && settings.lon !== "";
}

function applySettingsToForm(settings) {
  document.getElementById("settings-facility-name").value = settings.facilityName ?? "";
  document.getElementById("settings-lat").value = settings.lat;
  document.getElementById("settings-lon").value = settings.lon;

  document
    .querySelector(`input[name="locationType"][value="${settings.locationType}"]`)
    ?.click();
  document
    .querySelector(`input[name="greenType"][value="${settings.greenType}"]`)
    ?.click();
  document
    .querySelector(`input[name="overseed"][value="${settings.overseed}"]`)
    ?.click();

  document.getElementById("warmGrass").value = settings.warmGrass;
  document.getElementById("coolGrass").value = settings.coolGrass;
  document
    .querySelector(`input[name="responseMode"][value="${settings.responseMode ?? "慎重に回答"}"]`)
    ?.click();
}

function readSettingsFromForm() {
  const previous = loadSettings();
  return {
    facilityName: document.getElementById("settings-facility-name").value.trim(),
    lat: document.getElementById("settings-lat").value.trim(),
    lon: document.getElementById("settings-lon").value.trim(),
    locationType: document.querySelector('input[name="locationType"]:checked').value,
    greenType: document.querySelector('input[name="greenType"]:checked').value,
    overseed: document.querySelector('input[name="overseed"]:checked').value,
    warmGrass: document.getElementById("warmGrass").value,
    coolGrass: document.getElementById("coolGrass").value,
    responseMode: document.querySelector('input[name="responseMode"]:checked').value,
    locationName: previous.locationName,
  };
}

function openSettingsModal() {
  applySettingsToForm(loadSettings());
  document.getElementById("settings-modal").classList.remove("hidden");
  document.body.classList.add("modal-open");
}

function closeSettingsModal() {
  document.getElementById("settings-modal").classList.add("hidden");
  document.body.classList.remove("modal-open");
}

function showLocationStatus(message, isError = false) {
  const el = document.getElementById("location-status");
  el.textContent = message;
  el.className = "location-status" + (isError ? " error" : "");
}

function renderWeatherPlaceholder(message) {
  const area = document.getElementById("weather-area");
  area.innerHTML = `<p class="weather-placeholder">${message}</p>`;
}

function formatHourLabel(hour) {
  return `${hour}時`;
}

function formatDayTitle(dateKey, dayIndex) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const dt = new Date(year, month - 1, day);
  const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
  const weekday = weekdays[dt.getDay()];
  const prefix = dayIndex === 0 ? "今日" : dayIndex === 1 ? "明日" : "";
  const dateText = `${month}/${day}(${weekday})`;
  return prefix ? `${prefix} ${dateText}` : dateText;
}

function getJstDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);

  const get = (type) => Number(parts.find((p) => p.type === type).value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

function renderDiseaseRiskPanels(forecast) {
  DiseaseRiskUI.renderDiseaseRiskPanels(document.getElementById("disease-risk-area"), forecast, {
    showRegionLink: true,
  });
}

const SPRAY_STATUS_LABELS = {
  GREEN: "散布推奨",
  YELLOW: "注意",
  RED: "非推奨",
};

const SPRAY_DAY_STATUS_LABELS = {
  GREEN: "散布推奨",
  YELLOW: "散布注意",
  RED: "散布危険",
};

function sprayStatusIconHtml(status, className, labels = SPRAY_STATUS_LABELS) {
  if (!status || !labels[status]) {
    return "";
  }
  const file = status.toLowerCase();
  const label = labels[status];
  const ground =
    file === "red"
      ? '<span class="spray-status-ground" aria-hidden="true"></span>'
      : "";
  return `<span class="spray-status-stage spray-status-stage--${file}"><img class="${className}" src="/portal/spray-status/${file}.png?v=20261127v216" alt="${label}" title="${label}" width="81" height="81" loading="lazy">${ground}</span>`;
}

function renderWeatherWidget(hourly, days, sprayDayStatus = {}, lat = "", lon = "") {
  const area = document.getElementById("weather-area");

  if (hourly.length === 0) {
    renderWeatherPlaceholder("該当する天気予報が見つかりませんでした。");
    return;
  }

  const dayMap = new Map(days.map((day, index) => [day.dateKey, { ...day, index }]));
  const grouped = new Map();

  hourly.forEach((row) => {
    if (!grouped.has(row.dateKey)) {
      grouped.set(row.dateKey, []);
    }
    grouped.get(row.dateKey).push(row);
  });

  let html = '<div class="weather-widget"><div class="weather-scroll">';

  grouped.forEach((rows, dateKey) => {
    const day = dayMap.get(dateKey);
    if (!day) {
      return;
    }

    const icon = WEATHER_ICONS[day.condition] || "☁️";
    const daySprayStatus = sprayDayStatus[dateKey];
    const sprayIcon = sprayStatusIconHtml(
      daySprayStatus,
      "spray-day-status-icon",
      SPRAY_DAY_STATUS_LABELS
    );
    const sprayLabel = SPRAY_DAY_STATUS_LABELS[daySprayStatus] || "";
    const sprayLabelHtml = sprayLabel
      ? `<span class="weather-day-stat weather-day-spray-label weather-day-spray-label--${String(
          daySprayStatus
        ).toLowerCase()}">${sprayLabel}</span>`
      : "";

    html += `<div class="weather-day-block">
      <div class="weather-day-summary">
        <div class="weather-day-main">
          <div class="weather-day-date">${formatDayTitle(dateKey, day.index)}</div>
          <div class="weather-day-icon"><span class="weather-day-condition-icon">${icon}</span></div>
        </div>
        <div class="weather-day-stats">
          <span class="weather-day-stat">平均気温 ${day.avgTemp.toFixed(1)}°C</span>
          <span class="weather-day-stat">平均風速 ${day.avgWind.toFixed(1)}m/s</span>
          ${sprayLabelHtml}
        </div>
        ${sprayIcon}
      </div>
      <div class="weather-hour-row">`;

    rows.forEach((row) => {
      const hourIcon = weatherIconForHour(row.condition, row.hour, row.dateKey, lat, lon);
      html += `<div class="weather-hour-cell">
        <div class="weather-hour-time">${formatHourLabel(row.hour)}</div>
        <div class="weather-hour-icon">${hourIcon}</div>
        <div class="weather-hour-temp">${row.temp.toFixed(0)}°</div>
        <div class="weather-hour-meta">${row.wind.toFixed(1)}m/s</div>
        <div class="weather-hour-precip">${row.precip.toFixed(1)}mm</div>
      </div>`;
    });

    html += "</div></div>";
  });

  html += "</div></div>";
  area.innerHTML = html;
}

async function fetchLocationName(lat, lon) {
  const data = await fetchApiJson(
    `${GEOCODE_API}?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
  );

  if (!data.success) {
    throw new Error(data.error || "地名の取得に失敗しました");
  }

  return data.name || "";
}

async function ensureLocationName(settings) {
  if (settings.locationName || !hasLocation(settings)) {
    return settings;
  }

  try {
    settings.locationName = await fetchLocationName(settings.lat, settings.lon);
    if (settings.locationName) {
      saveSettings(settings);
    }
  } catch {
    // 地名取得失敗時も天気予報は表示する
  }

  return settings;
}

async function fetchBentCarbonBalance(settings, dashboardData) {
  if (dashboardData?.bentCarbonBalance?.forecasts?.length > 0) {
    return dashboardData.bentCarbonBalance;
  }

  const params = new URLSearchParams({
    lat: settings.lat,
    lon: settings.lon,
  });

  try {
    const data = await fetchApiJson(`${CBI_API}?${params.toString()}`);
    if (data.success && data.forecasts?.length > 0) {
      return {
        version: data.version,
        forecasts: data.forecasts,
        energyReserve: data.energyReserve,
      };
    }
  } catch {
    /* dashboard または CBI API が未デプロイの場合 */
  }

  return dashboardData?.bentCarbonBalance ?? null;
}

async function loadPortalData() {
  let settings = loadSettings();

  if (!hasLocation(settings)) {
    updatePortalTitle(settings);
    renderWeatherPlaceholder(LOCATION_NOT_SET_MESSAGE);
    renderDiseaseRiskPlaceholder(LOCATION_NOT_SET_MESSAGE);
    renderGddPlaceholder(LOCATION_NOT_SET_MESSAGE);
    renderGpPlaceholder(LOCATION_NOT_SET_MESSAGE);
    CbiUI.renderCbiPlaceholder(
      document.getElementById("cbi-area"),
      LOCATION_NOT_SET_MESSAGE
    );
    return;
  }

  settings = await ensureLocationName(settings);
  updatePortalTitle(settings);

  const weatherLoading = document.getElementById("weather-loading");
  const insightsLoading = document.getElementById("disease-risk-loading");
  const weatherError = document.getElementById("weather-error");
  const diseaseError = document.getElementById("disease-risk-error");
  const gddError = document.getElementById("gdd-error");
  const gpError = document.getElementById("gp-chart-error");
  const cbiError = document.getElementById("cbi-error");

  weatherLoading.classList.remove("hidden");
  insightsLoading.classList.remove("hidden");
  weatherError.classList.add("hidden");
  diseaseError.classList.add("hidden");
  gddError.classList.add("hidden");
  gpError.classList.add("hidden");
  cbiError.classList.add("hidden");
  renderWeatherPlaceholder("");
  renderDiseaseRiskPlaceholder("");
  renderGddPlaceholder("");
  renderGpPlaceholder("");
  CbiUI.renderCbiPlaceholder(document.getElementById("cbi-area"), "");

  const params = new URLSearchParams({
    lat: settings.lat,
    lon: settings.lon,
    warmGrass: settings.warmGrass,
    coolGrass: settings.coolGrass,
    _cv: DASHBOARD_CACHE_VERSION,
  });

  const gddPromise = refreshAllGdd(settings);

  try {
    const data = await fetchApiJson(`${DASHBOARD_API}?${params.toString()}`, {
      cache: "no-store",
    });

    if (!data.success) {
      throw new Error(
        toPublicDashboardError(data.error || "データの取得に失敗しました")
      );
    }

    renderWeatherWidget(
      data.weather.hourly,
      data.weather.days,
      data.sprayDayStatus || {},
      settings.lat,
      settings.lon
    );
    renderDiseaseRiskPanels({
      tomorrow: data.diseaseRisk.tomorrow,
      dayAfterTomorrow: data.diseaseRisk.dayAfterTomorrow,
    });
    renderGpChart(data.growthPotential);
    const bentCarbonBalance = await fetchBentCarbonBalance(settings, data);
    CbiUI.renderCbiPanels(
      document.getElementById("cbi-area"),
      bentCarbonBalance
    );
    if (data.sprayForecast) {
      cacheSprayForecast(settings.lat, settings.lon, data.sprayForecast);
    }
  } catch (err) {
    const publicMessage = toPublicDashboardError(err.message);
    weatherError.textContent = publicMessage;
    diseaseError.textContent = publicMessage;
    gpError.textContent = publicMessage;
    weatherError.classList.remove("hidden");
    diseaseError.classList.remove("hidden");
    gpError.classList.remove("hidden");
    cbiError.textContent = publicMessage;
    cbiError.classList.remove("hidden");
    renderWeatherPlaceholder("天気予報を表示できませんでした。");
    renderDiseaseRiskPlaceholder("病害リスクを表示できませんでした。");
    renderGpPlaceholder("GPを表示できませんでした。");
    CbiUI.renderCbiPlaceholder(
      document.getElementById("cbi-area"),
      "ベント炭素収支を表示できませんでした。"
    );
  } finally {
    await gddPromise;
    weatherLoading.classList.add("hidden");
    insightsLoading.classList.add("hidden");
  }
}

function getCurrentLocation() {
  if (!navigator.geolocation) {
    showLocationStatus("このブラウザは位置情報をサポートしていません", true);
    return;
  }

  showLocationStatus("位置情報を取得中...");
  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const lat = position.coords.latitude.toFixed(4);
      const lon = position.coords.longitude.toFixed(4);
      document.getElementById("settings-lat").value = lat;
      document.getElementById("settings-lon").value = lon;

      showLocationStatus("地名を取得中...");
      try {
        const name = await fetchLocationName(lat, lon);
        showLocationStatus(
          name ? `現在地を取得しました（${name}）` : "現在地を取得しました"
        );
      } catch {
        showLocationStatus("現在地を取得しました（地名は取得できませんでした）");
      }
    },
    (err) => {
      showLocationStatus("位置情報の取得に失敗しました: " + err.message, true);
    }
  );
}

async function handleSaveSettings() {
  const settings = readSettingsFromForm();

  if (!settings.lat || !settings.lon) {
    showLocationStatus("緯度と経度を入力してください", true);
    return;
  }

  showLocationStatus("地名を取得中...");
  try {
    settings.locationName = await fetchLocationName(settings.lat, settings.lon);
  } catch {
    settings.locationName = "";
  }

  saveSettings(settings);
  updatePortalTitle(settings);
  WorkMemoUI.updateFacilityName(settings.facilityName);
  if (window.SnsCheckUI) SnsCheckUI.refresh();
  showLocationStatus(
    settings.locationName
      ? `端末のCookieに保存しました（${settings.locationName}）`
      : "端末のCookieに保存しました"
  );

  const btn = document.getElementById("save-settings-btn");
  const originalText = btn.textContent;
  btn.textContent = "保存しました";
  btn.disabled = true;

  setTimeout(() => {
    btn.textContent = originalText;
    btn.disabled = false;
    closeSettingsModal();
    loadPortalData();
  }, 600);
}

function renderDiseaseRiskPlaceholder(message) {
  const area = document.getElementById("disease-risk-area");
  area.innerHTML = `<p class="weather-placeholder">${message}</p>`;
}

function renderGpPlaceholder(message) {
  const area = document.getElementById("gp-chart-area");
  area.innerHTML = `<p class="weather-placeholder">${message}</p>`;
}

function buildGpSeriesPoints(monthlyGp, padLeft, padTop, chartWidth, chartHeight) {
  return monthlyGp.map((gp, index) => {
    const value = gp ?? 0;
    const x = padLeft + (index / 11) * chartWidth;
    const y = padTop + chartHeight - value * chartHeight;
    return { x, y, value: gp, month: index + 1 };
  });
}

function buildSmoothCurvePath(points) {
  if (points.length === 0) {
    return "";
  }
  if (points.length === 1) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  }

  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[Math.max(index - 1, 0)];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[Math.min(index + 2, points.length - 1)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return path;
}

function getTodayChartX(padLeft, chartWidth, date = new Date()) {
  const { year, month, day } = getJstDateParts(date);
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthProgress = month - 1 + (day - 1) / daysInMonth;
  return padLeft + (monthProgress / 11) * chartWidth;
}

function formatTodayChartLabel(date = new Date()) {
  const { month, day } = getJstDateParts(date);
  return `${month}/${day}`;
}

function buildTodayAnnotationSvg(padLeft, padTop, chartWidth, chartHeight) {
  const x = getTodayChartX(padLeft, chartWidth);
  const label = formatTodayChartLabel();
  const lineBottom = padTop + chartHeight;
  const labelBoxHeight = 13;
  const labelGap = 4;
  const labelBoxTop = Math.max(2, padTop - labelGap - labelBoxHeight);
  const labelTextY = labelBoxTop + labelBoxHeight - 3;

  return `<g class="gp-today-annotation" aria-label="今日 ${label}">
    <line x1="${x.toFixed(1)}" y1="${padTop.toFixed(1)}" x2="${x.toFixed(1)}" y2="${lineBottom.toFixed(1)}" class="gp-today-line"></line>
    <rect x="${(x - 17).toFixed(1)}" y="${labelBoxTop.toFixed(1)}" width="34" height="${labelBoxHeight}" rx="3" class="gp-today-label-bg"></rect>
    <text x="${x.toFixed(1)}" y="${labelTextY.toFixed(1)}" class="gp-today-label" text-anchor="middle">${label}</text>
  </g>`;
}

const GP_SERIES_STYLES = {
  warm: {
    lineClass: "gp-line-warm",
    pointClass: "gp-point-warm",
    legendClass: "gp-legend-warm",
    showPoints: true,
  },
  cool: {
    lineClass: "gp-line-cool",
    pointClass: "gp-point-cool",
    legendClass: "gp-legend-cool",
    showPoints: true,
  },
  warmDefault: {
    lineClass: "gp-line-warm-default",
    pointClass: "gp-point-warm-default",
    legendClass: "gp-legend-warm-default",
    showPoints: false,
  },
  coolDefault: {
    lineClass: "gp-line-cool-default",
    pointClass: "gp-point-cool-default",
    legendClass: "gp-legend-cool-default",
    showPoints: false,
  },
};

function buildGpChartSvg(data) {
  const width = 420;
  const height = 148;
  const padLeft = 32;
  const padRight = 8;
  const padTop = 14;
  const padBottom = 22;
  const chartWidth = width - padLeft - padRight;
  const chartHeight = height - padTop - padBottom;
  const monthLabels = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];

  const gridLines = [0, 0.5, 1]
    .map((tick) => {
      const y = padTop + chartHeight - tick * chartHeight;
      const label = `${Math.round(tick * 100)}%`;
      return `<line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${(padLeft + chartWidth).toFixed(1)}" y2="${y.toFixed(1)}" class="gp-grid-line"></line>
        <text x="${padLeft - 6}" y="${(y + 4).toFixed(1)}" class="gp-axis-label" text-anchor="end">${label}</text>`;
    })
    .join("");

  const monthTicks = monthLabels
    .map((label, index) => {
      const x = padLeft + (index / 11) * chartWidth;
      return `<text x="${x.toFixed(1)}" y="${(height - 8).toFixed(1)}" class="gp-month-label" text-anchor="middle">${label}</text>`;
    })
    .join("");

  const seriesPaths = data.series
    .map((series) => {
      const style = GP_SERIES_STYLES[series.key] ?? GP_SERIES_STYLES.warm;
      const points = buildGpSeriesPoints(
        series.monthlyGp,
        padLeft,
        padTop,
        chartWidth,
        chartHeight
      );
      const curvePath = buildSmoothCurvePath(points);
      const markers = style.showPoints
        ? points
            .map((point) => {
              if (point.value === null || Number.isNaN(point.value)) {
                return "";
              }
              const percent = Math.round(point.value * 100);
              return `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="3" class="${style.pointClass}"></circle>
                <title>${series.label} ${point.month}月: ${percent}%</title>`;
            })
            .join("")
        : "";

      return `<path d="${curvePath}" class="gp-line ${style.lineClass}"></path>${markers}`;
    })
    .join("");

  const todayAnnotation = buildTodayAnnotationSvg(padLeft, padTop, chartWidth, chartHeight);

  return `<svg class="gp-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="成長能(Growth Potential) グラフ">
    ${gridLines}
    ${seriesPaths}
    ${todayAnnotation}
    ${monthTicks}
  </svg>`;
}

function renderGpChart(data) {
  const area = document.getElementById("gp-chart-area");
  const legendHtml = data.series
    .map((series) => {
      const style = GP_SERIES_STYLES[series.key] ?? GP_SERIES_STYLES.warm;
      return `<span class="gp-legend-item ${style.legendClass}">${series.label}</span>`;
    })
    .join("");

  const tableHeaders = data.series
    .map((series) => `<th>${series.label}</th>`)
    .join("");

  const gpTableRows = data.monthlyTemperatures
    .map((temp, index) => {
      const tempText = temp === null ? "—" : `${temp.toFixed(1)}℃`;
      const gpCells = data.series
        .map((series) => {
          const gp = series.monthlyGp[index];
          const gpText = gp === null ? "—" : `${Math.round(gp * 100)}%`;
          return `<td>${gpText}</td>`;
        })
        .join("");
      return `<tr>
        <td>${index + 1}月</td>
        <td>${tempText}</td>
        ${gpCells}
      </tr>`;
    })
    .join("");

  const footerText = data.series
    .map(
      (series) =>
        `${series.label} 育成適温 ${series.optimum}℃ / 分散 ${series.variance}`
    )
    .join(" — ");

  area.innerHTML = `<div class="gp-chart-panel">
    <h3 class="gp-chart-title">成長能(Growth Potential)</h3>
    <p class="gp-chart-subtitle">${data.year}年 月平均気温</p>
    <div class="gp-chart-legend">${legendHtml}</div>
    <div class="gp-chart-body">
      ${buildGpChartSvg(data)}
    </div>
    <details class="gp-chart-details">
      <summary>月別データ</summary>
      <table class="gp-chart-table">
        <thead>
          <tr><th>月</th><th>気温</th>${tableHeaders}</tr>
        </thead>
        <tbody>${gpTableRows}</tbody>
      </table>
    </details>
    <p class="gp-chart-footer">${footerText}</p>
  </div>`;
}

const PGR_PRODUCTS = {
  primomax: { target: 200, secondary: null },
  greenfield: { target: 300, secondary: 350 },
};

function formatPgrMonthDay(dateStr) {
  const [, month, day] = dateStr.split("-").map(Number);
  return `${month}月${day}日ごろ`;
}

function formatPgrDaysUntil(days) {
  if (days <= 0) {
    return "きょう";
  }
  if (days === 1) {
    return "あす";
  }
  return `あと${days}日`;
}

function formatPgrObserved(observed, target, exceeded) {
  if (exceeded) {
    return "";
  }
  const rounded = Math.round(observed);
  if (rounded >= target && observed < target) {
    return observed.toFixed(1);
  }
  return String(rounded);
}

function renderPgrOutlook(container, outlook, target, copy) {
  container.replaceChildren();
  if (!outlook) {
    return;
  }

  const labels = copy || {
    pending: "散布後に積算を開始します",
    exceeded: "リバウンドの時期に入っています",
    kicker: "リバウンド予測",
    unit: "℃",
  };
  const exceeded = outlook.status === "exceeded";
  const pending = outlook.status === "pending";
  const unknown = outlook.status === "unknown";
  const observed = Number(outlook.observedGdd) || 0;
  const pct = exceeded
    ? 100
    : Math.min(100, Math.max(0, Math.round((observed / target) * 100)));

  const hero = document.createElement("div");
  hero.className = "pgr-outlook-hero";
  const kicker = document.createElement("span");
  kicker.className = "pgr-outlook-kicker";
  const date = document.createElement("span");
  date.className = "pgr-outlook-date";

  if (pending) {
    kicker.textContent = labels.pending;
    hero.append(kicker);
    container.append(hero);
    return;
  } else if (exceeded) {
    kicker.textContent = labels.exceeded;
    date.textContent = "";
  } else if (unknown || !outlook.reboundDate) {
    kicker.textContent = labels.kicker;
    date.textContent = "この先180日では届きません";
    date.classList.add("is-muted");
  } else {
    kicker.textContent = labels.kicker;
    date.textContent = formatPgrMonthDay(outlook.reboundDate);
  }
  hero.append(kicker, date);

  const meta = document.createElement("div");
  meta.className = "pgr-outlook-meta";
  const countdown = document.createElement("span");
  countdown.className = "pgr-outlook-countdown";
  if (!pending && !exceeded && outlook.reboundDate) {
    countdown.textContent = formatPgrDaysUntil(Number(outlook.reboundDays) || 0);
  }
  const fade = document.createElement("span");
  fade.className = "pgr-outlook-fade";
  if (!pending && !exceeded && outlook.fadeDate) {
    fade.textContent = `効果の弱まり ${formatPgrMonthDay(outlook.fadeDate)}`;
  }
  meta.append(countdown, fade);

  const track = document.createElement("div");
  track.className = "pgr-outlook-track";
  const fill = document.createElement("div");
  fill.className = "pgr-outlook-fill";
  fill.style.width = `${pct}%`;
  track.append(fill);

  const nums = document.createElement("div");
  nums.className = "pgr-outlook-nums";
  if (exceeded) {
    nums.textContent = `${target}${labels.unit}を超過`;
  } else if (!pending) {
    nums.textContent = `${formatPgrObserved(observed, target, false)} / ${target}${labels.unit}（${pct}%）`;
  }

  if (countdown.textContent || fade.textContent) {
    container.append(hero, meta, track, nums);
  } else {
    container.append(hero, track, nums);
  }
}

function buildGddPanelHtml() {
  return `<div class="gdd-stack">
    <div class="gdd-panel" id="gdd-panel-pgr">
    <h3 class="gdd-title"><a class="gdd-title-link" href="https://ja.wikipedia.org/wiki/%E6%A4%8D%E7%89%A9%E6%88%90%E9%95%B7%E8%AA%BF%E6%95%B4%E5%89%A4" target="_blank" rel="noopener noreferrer" title="植物成長調整剤（Wikipedia）">PGR</a>適時</h3>
    <div class="gdd-block" id="gdd-block-primomax">
      <div class="gdd-name">
        <span class="gdd-name-text">プリモマックス（トリネキサパックエチル　200℃リバウンド）</span>
        <span class="gdd-info-anchor">
          <button type="button" class="gdd-info-btn" aria-label="プリモマックスのリバウンドについて">i</button>
          <span class="gdd-info-popover" role="tooltip">
            <p class="gdd-info-lead">薬効が切れると今まで抑えられていた生長が一気に戻るリバウンド現象が起こります。<br>海外のグリーン管理では概ね下記の様相を呈します。</p>
            <table class="gdd-info-table">
              <thead>
                <tr>
                  <th scope="col">積算温度(GDD)</th>
                  <th scope="col">状態</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>0〜50</td><td>効き始め</td></tr>
                <tr><td>50〜180</td><td>安定して抑制</td></tr>
                <tr><td>180〜220</td><td>徐々に弱くなる</td></tr>
                <tr><td>220〜250前後</td><td>リバウンド開始</td></tr>
                <tr><td>250〜300</td><td>ほぼ効果終了</td></tr>
              </tbody>
            </table>
            <p class="gdd-info-foot">そのため海外では一般にリバウンド前に散布を行います。</p>
          </span>
        </span>
      </div>
      <div class="gdd-controls">
        <label for="date-primomax" class="gdd-date-label">散布日</label>
        <input type="date" id="date-primomax" aria-label="プリモマックスの散布日">
      </div>
      <div class="pgr-outlook" id="outlook-primomax"></div>
    </div>
    <div class="gdd-block" id="gdd-block-greenfield">
      <div class="gdd-name">
        <span class="gdd-name-text">グリーンフィールド（フルルプリミドール　300℃リバウンド）</span>
        <span class="gdd-info-anchor">
          <button type="button" class="gdd-info-btn" aria-label="グリーンフィールドのリバウンドについて">i</button>
          <span class="gdd-info-popover" role="tooltip">
            <p class="gdd-info-lead">薬効が切れると今まで抑えられていた生長が戻るリバウンド現象が起こります。<br>プリモと比べ作用やリバウンドは緩やか。海外のグリーン管理では概ね下記の様相を呈します。</p>
            <table class="gdd-info-table">
              <thead>
                <tr>
                  <th scope="col">積算温度(GDD)</th>
                  <th scope="col">状態</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>0〜80</td><td>徐々に効く</td></tr>
                <tr><td>80〜300</td><td>安定</td></tr>
                <tr><td>300〜450</td><td>ゆっくり低下</td></tr>
                <tr><td>450〜550</td><td>効果終了</td></tr>
              </tbody>
            </table>
          </span>
        </span>
      </div>
      <div class="gdd-controls">
        <label for="date-greenfield" class="gdd-date-label">散布日</label>
        <input type="date" id="date-greenfield" aria-label="グリーンフィールドの散布日">
      </div>
      <div class="pgr-outlook" id="outlook-greenfield"></div>
    </div>
    <p class="gdd-pgr-note">昨日までは実績気温。先は天気予報、予報期間を超える分は昨年同日の気温で積算した目安です。</p>
    </div>
    <div class="gdd-panel" id="gdd-panel-germ">
    <h3 class="gdd-title">発芽予測</h3>
    <div class="gdd-block" id="gdd-block-germ-warm">
      <div class="gdd-name" id="germ-warm-name"></div>
      <div class="gdd-controls">
        <label for="date-germ-warm" class="gdd-date-label">播種日</label>
        <input type="date" id="date-germ-warm" aria-label="暖地型芝種の播種日">
      </div>
      <div class="pgr-outlook" id="outlook-germ-warm"></div>
    </div>
    <div class="gdd-block" id="gdd-block-germ-cool">
      <div class="gdd-name" id="germ-cool-name"></div>
      <div class="gdd-controls">
        <label for="date-germ-cool" class="gdd-date-label">播種日</label>
        <input type="date" id="date-germ-cool" aria-label="寒地型芝種の播種日">
      </div>
      <div class="pgr-outlook" id="outlook-germ-cool"></div>
    </div>
    <p class="gdd-pgr-note">昨日までは実績気温。先は天気予報、予報期間を超える分は昨年同日の気温で積算した目安です。</p>
    </div>
  </div>`;
}

function formatGerminationGrassLabel(grassName, config) {
  return `${grassName}（基準 ${config.baseTemp}℃ / 発芽積算 ${config.targetGdd}℃日）`;
}

function updateGerminationGrassLabels(settings) {
  const warmConfig = getGerminationGddConfig(settings.warmGrass);
  const coolConfig = getGerminationGddConfig(settings.coolGrass);
  const warmNameEl = document.getElementById("germ-warm-name");
  const coolNameEl = document.getElementById("germ-cool-name");

  if (warmNameEl) {
    warmNameEl.textContent = formatGerminationGrassLabel(settings.warmGrass, warmConfig);
  }
  if (coolNameEl) {
    coolNameEl.textContent = formatGerminationGrassLabel(settings.coolGrass, coolConfig);
  }
}

function renderGddPlaceholder(message) {
  const area = document.getElementById("gdd-area");
  if (message) {
    area.innerHTML = `<p class="weather-placeholder">${message}</p>`;
    return;
  }

  if (!area.querySelector("#gdd-panel-pgr") || !area.querySelector("#gdd-panel-germ")) {
    area.innerHTML = buildGddPanelHtml();
    initGddPanelEvents();
  }

  updateGerminationGrassLabels(loadSettings());
}

function initGddPanelEvents() {
  const primoDate = getCookie("agromap_primomax_date");
  const greenDate = getCookie("agromap_greenfield_date");
  const warmSeedDate = getCookie("agromap_warm_seeding_date");
  const coolSeedDate = getCookie("agromap_cool_seeding_date");
  const primoInput = document.getElementById("date-primomax");
  const greenInput = document.getElementById("date-greenfield");
  const warmSeedInput = document.getElementById("date-germ-warm");
  const coolSeedInput = document.getElementById("date-germ-cool");

  if (primoDate) {
    primoInput.value = primoDate;
  }
  if (greenDate) {
    greenInput.value = greenDate;
  }
  if (warmSeedDate) {
    warmSeedInput.value = warmSeedDate;
  }
  if (coolSeedDate) {
    coolSeedInput.value = coolSeedDate;
  }

  primoInput.addEventListener("change", () => {
    if (primoInput.value) {
      setAgromapCookie("agromap_primomax_date", primoInput.value);
    }
    updateProductGdd("primomax", loadSettings());
  });

  greenInput.addEventListener("change", () => {
    if (greenInput.value) {
      setAgromapCookie("agromap_greenfield_date", greenInput.value);
    }
    updateProductGdd("greenfield", loadSettings());
  });

  warmSeedInput.addEventListener("change", () => {
    if (warmSeedInput.value) {
      setAgromapCookie("agromap_warm_seeding_date", warmSeedInput.value);
    }
    updateGerminationGdd("warm", loadSettings());
  });

  coolSeedInput.addEventListener("change", () => {
    if (coolSeedInput.value) {
      setAgromapCookie("agromap_cool_seeding_date", coolSeedInput.value);
    }
    updateGerminationGdd("cool", loadSettings());
  });
}

async function fetchPgrOutlook(lat, lon, startDate, target, secondary, baseTemp = 0) {
  const params = new URLSearchParams({
    lat,
    lon,
    start_date: startDate,
    outlook: "pgr",
    target: String(target),
    base_temp: String(baseTemp),
  });
  if (secondary) {
    params.set("secondary", String(secondary));
  }
  const data = await fetchApiJson(`${GDD_API}?${params.toString()}`);
  if (!data.success) {
    throw new Error(data.error || "GDD取得に失敗しました");
  }
  return data;
}

async function updateProductGdd(product, settings) {
  const dateEl = document.getElementById(`date-${product}`);
  const outlookEl = document.getElementById(`outlook-${product}`);
  const gddError = document.getElementById("gdd-error");
  const startDate = dateEl?.value;
  const config = PGR_PRODUCTS[product];

  if (!dateEl || !outlookEl || !config) {
    return;
  }

  if (!startDate) {
    renderPgrOutlook(outlookEl, null, config.target);
    return;
  }

  if (!hasLocation(settings)) {
    return;
  }

  try {
    const outlook = await fetchPgrOutlook(
      settings.lat,
      settings.lon,
      startDate,
      config.target,
      config.secondary
    );
    renderPgrOutlook(outlookEl, outlook, config.target);
    gddError.classList.add("hidden");
  } catch (err) {
    renderPgrOutlook(outlookEl, null, config.target);
    gddError.textContent = err.message;
    gddError.classList.remove("hidden");
  }
}

const GERM_OUTLOOK_COPY = {
  pending: "播種後に積算を開始します",
  exceeded: "発芽の目安に達しています",
  kicker: "発芽予測",
  unit: "℃日",
};

async function updateGerminationGdd(type, settings) {
  const dateEl = document.getElementById(`date-germ-${type}`);
  const outlookEl = document.getElementById(`outlook-germ-${type}`);
  const gddError = document.getElementById("gdd-error");
  const startDate = dateEl?.value;
  const grassName = type === "warm" ? settings.warmGrass : settings.coolGrass;
  const config = getGerminationGddConfig(grassName);

  if (!dateEl || !outlookEl) {
    return;
  }

  if (!startDate) {
    renderPgrOutlook(outlookEl, null, config.targetGdd, GERM_OUTLOOK_COPY);
    return;
  }

  if (!hasLocation(settings)) {
    return;
  }

  try {
    const outlook = await fetchPgrOutlook(
      settings.lat,
      settings.lon,
      startDate,
      config.targetGdd,
      null,
      config.baseTemp
    );
    renderPgrOutlook(outlookEl, outlook, config.targetGdd, GERM_OUTLOOK_COPY);
    gddError.classList.add("hidden");
  } catch (err) {
    renderPgrOutlook(outlookEl, null, config.targetGdd, GERM_OUTLOOK_COPY);
    gddError.textContent = err.message;
    gddError.classList.remove("hidden");
  }
}

async function refreshAllGdd(settings = loadSettings()) {
  renderGddPlaceholder("");

  if (!hasLocation(settings)) {
    return;
  }

  updateGerminationGrassLabels(settings);

  await Promise.all([
    updateProductGdd("primomax", settings),
    updateProductGdd("greenfield", settings),
    updateGerminationGdd("warm", settings),
    updateGerminationGdd("cool", settings),
  ]);
}

function validatePortalRacSearch(pesticideKeyword, targetKeyword) {
  const pesticide = pesticideKeyword.trim();
  const target = targetKeyword.trim();
  const hasOneCharKeyword =
    (pesticide.length > 0 && pesticide.length < 2) ||
    (target.length > 0 && target.length < 2);

  if ((!pesticide && !target) || hasOneCharKeyword) {
    return { ok: false, message: "2文字以上で検索してください" };
  }

  return { ok: true, pesticide, target };
}

function initPortalRacSearch() {
  const form = document.getElementById("portal-rac-search-form");
  const errorEl = document.getElementById("portal-rac-search-error");
  if (!form || !errorEl) {
    return;
  }

  const cropTextWrap = document.getElementById("portal-rac-crop-text-wrap");
  const cropTextInput = document.getElementById("portal-rac-crop-text");

  function syncPortalCropUi() {
    const mode = form.querySelector('input[name="portalCrop"]:checked')?.value || "shiba";
    const isOther = mode === "other";
    if (cropTextWrap) {
      cropTextWrap.hidden = !isOther;
    }
    if (!isOther && cropTextInput) {
      cropTextInput.value = "";
    }
  }

  form.querySelectorAll('input[name="portalCrop"]').forEach((radio) => {
    radio.addEventListener("change", syncPortalCropUi);
  });
  syncPortalCropUi();

  if (window.VoiceInput) {
    window.VoiceInput.bindVoiceField({
      input: document.getElementById("portal-rac-pesticide"),
      micBtn: document.getElementById("portal-rac-pesticide-mic"),
      micStatus: document.getElementById("portal-rac-pesticide-mic-status"),
      maxLength: 80,
    });
    window.VoiceInput.bindVoiceField({
      input: document.getElementById("portal-rac-target"),
      micBtn: document.getElementById("portal-rac-target-mic"),
      micStatus: document.getElementById("portal-rac-target-mic-status"),
      maxLength: 80,
    });
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const pesticideInput = document.getElementById("portal-rac-pesticide");
    const targetInput = document.getElementById("portal-rac-target");
    const mode = form.querySelector('input[name="portalCrop"]:checked')?.value || "shiba";
    const cropText = (cropTextInput?.value ?? "").trim();

    if (mode === "other" && cropText.length < 2) {
      errorEl.textContent = "対象作物を2文字以上入力してください（例: まつ、さかき）";
      errorEl.classList.remove("hidden");
      return;
    }

    const result = validatePortalRacSearch(
      pesticideInput?.value ?? "",
      targetInput?.value ?? ""
    );

    if (!result.ok) {
      errorEl.textContent = result.message;
      errorEl.classList.remove("hidden");
      return;
    }

    errorEl.classList.add("hidden");
    errorEl.textContent = "";

    const params = new URLSearchParams();
    if (mode === "other") {
      params.set("category", "other");
      params.set("crop", "other");
      params.set("cropText", cropText);
    } else {
      params.set("category", "turf");
      params.set("crop", "shiba");
    }
    if (result.pesticide) {
      params.set("pesticide", result.pesticide);
    }
    if (result.target) {
      params.set("target", result.target);
    }

    window.location.href = `/portal/rac/?${params.toString()}`;
  });
}

function initGddInfoPopovers() {
  if (window.__gddInfoPopoversInit) {
    return;
  }
  window.__gddInfoPopoversInit = true;

  const infoBtnSelector = ".gdd-info-btn, .series-info-btn";
  const infoAnchorSelector = ".gdd-info-anchor, .series-info-anchor";

  document.addEventListener("click", (event) => {
    const btn = event.target.closest(infoBtnSelector);
    if (btn) {
      event.preventDefault();
      event.stopPropagation();
      const anchor = btn.closest(infoAnchorSelector);
      if (!anchor) {
        return;
      }
      const isOpen = anchor.classList.contains("is-open");
      document.querySelectorAll(`${infoAnchorSelector}.is-open`).forEach((openAnchor) => {
        openAnchor.classList.remove("is-open");
      });
      if (!isOpen) {
        anchor.classList.add("is-open");
      }
      return;
    }

    if (!event.target.closest(infoAnchorSelector)) {
      document.querySelectorAll(`${infoAnchorSelector}.is-open`).forEach((anchor) => {
        anchor.classList.remove("is-open");
      });
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      document.querySelectorAll(`${infoAnchorSelector}.is-open`).forEach((anchor) => {
        anchor.classList.remove("is-open");
      });
    }
  });
}

function initPortalBrandInfo() {
  const anchor = document.querySelector(".portal-brand-info-anchor");
  const btn = anchor?.querySelector(".portal-brand-info-btn");
  if (!anchor || !btn) {
    return;
  }

  btn.addEventListener("click", (event) => {
    event.stopPropagation();
    anchor.classList.toggle("is-open");
  });

  document.addEventListener("click", (event) => {
    if (!anchor.contains(event.target)) {
      anchor.classList.remove("is-open");
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      anchor.classList.remove("is-open");
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("settings-open-btn").addEventListener("click", openSettingsModal);
  document.getElementById("settings-close-btn").addEventListener("click", closeSettingsModal);
  document.getElementById("settings-backdrop").addEventListener("click", closeSettingsModal);
  document.getElementById("get-current-location-btn").addEventListener("click", getCurrentLocation);
  document.getElementById("save-settings-btn").addEventListener("click", handleSaveSettings);
  DiseaseRiskUI.init();
  DiseaseRiskUI.bindLogicButtons(document.getElementById("disease-risk-area"));
  CbiUI.bindLogicButtons(document.getElementById("cbi-area"));
  WorkMemoUI.init(document.getElementById("work-memo-area"), loadSettings());

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeSettingsModal();
      DiseaseRiskUI.closeDiseaseLogicModal();
      CbiUI.closeCbiLogicModal();
    }
  });

  loadPortalData();
  updatePortalTitle(loadSettings());
  initPortalRacSearch();
  initPortalBrandInfo();
  initGddInfoPopovers();
  initAdvisorChat();
});

function getAdvisorSettingsPayload() {
  const settings = loadSettings();
  return {
    facilityName: settings.facilityName,
    lat: settings.lat,
    lon: settings.lon,
    locationType: settings.locationType,
    greenType: settings.greenType,
    overseed: settings.overseed,
    warmGrass: settings.warmGrass,
    coolGrass: settings.coolGrass,
    responseMode: settings.responseMode ?? "慎重に回答",
  };
}

function expandAdvisorChat() {
  const messagesEl = document.getElementById("ai-advisor-messages");
  if (!messagesEl || messagesEl.classList.contains("expanded")) {
    return;
  }
  messagesEl.classList.remove("collapsed");
  messagesEl.classList.add("expanded");
}

function scrollAdvisorMessageToStart(container, messageEl) {
  const paddingTop = Number.parseFloat(getComputedStyle(container).paddingTop) || 0;
  container.scrollTop = Math.max(0, messageEl.offsetTop - paddingTop);
}

const ADVISOR_VOICE_KEY = "portalAdvisorVoiceUri";
const advisorSpeechSource = new WeakMap();
let advisorSpeechSession = null;
let advisorSpeechListSeq = 0;

function advisorSpeechSupported() {
  return typeof window.speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance === "function";
}

function advisorJapaneseVoices() {
  if (!advisorSpeechSupported()) return [];
  return window.speechSynthesis.getVoices().filter((voice) => /^ja([-_]|$)/i.test(voice.lang || ""));
}

function advisorShortVoiceName(voice) {
  const name = String(voice.name || "")
    .replace(/^Microsoft\s+/i, "")
    .replace(/\s+(Online|Desktop)$/i, "")
    .replace(/\s*[-–]\s*.+$/, "")
    .trim();
  return name || "日本語";
}

function advisorSavedVoice() {
  const voices = advisorJapaneseVoices();
  let saved = "";
  try {
    saved = localStorage.getItem(ADVISOR_VOICE_KEY) || "";
  } catch {
    saved = "";
  }
  return voices.find((voice) => voice.voiceURI === saved) || voices[0] || null;
}

function advisorRememberVoice(voice) {
  if (voice) {
    try {
      localStorage.setItem(ADVISOR_VOICE_KEY, voice.voiceURI);
    } catch {
      /* storage unavailable */
    }
  }
  const label = voice ? `声：${advisorShortVoiceName(voice)}` : "声：日本語";
  document.querySelectorAll(".advisor-speech-voice").forEach((button) => {
    button.textContent = label;
  });
}

function advisorPlainSpeech(markdown) {
  return String(markdown || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/[*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function advisorSpeechChunks(text) {
  const pieces = text.split(/(?<=[。！？!?])/);
  const chunks = [];
  let buffer = "";
  for (const piece of pieces) {
    if ((buffer + piece).length > 180 && buffer.trim()) {
      chunks.push(buffer.trim());
      buffer = piece;
    } else {
      buffer += piece;
    }
  }
  if (buffer.trim()) chunks.push(buffer.trim());
  return chunks;
}

function advisorSpeechStatus(messageEl, message) {
  const status = messageEl.querySelector(".advisor-speech-status");
  if (!status) return;
  status.hidden = !message;
  status.textContent = message || "";
}

function advisorResetPlayButton(button) {
  if (!button) return;
  button.classList.remove("is-playing");
  button.textContent = "▶ 再生";
  button.setAttribute("aria-pressed", "false");
}

function advisorCloseVoiceLists() {
  document.querySelectorAll(".advisor-speech-list").forEach((list) => {
    list.hidden = true;
  });
  document.querySelectorAll(".advisor-speech-voice").forEach((button) => {
    button.setAttribute("aria-expanded", "false");
  });
}

function stopAdvisorSpeech() {
  advisorSpeechSession = null;
  if (advisorSpeechSupported()) window.speechSynthesis.cancel();
  document.querySelectorAll(".advisor-speech-play").forEach(advisorResetPlayButton);
}

function advisorMarkPlaying(messageEl) {
  document.querySelectorAll(".advisor-speech-play").forEach((button) => {
    if (button.closest(".ai-advisor-message") === messageEl) {
      button.classList.add("is-playing");
      button.textContent = "❚❚ 一時停止";
      button.setAttribute("aria-pressed", "true");
    } else {
      advisorResetPlayButton(button);
    }
  });
}

function advisorSpeakChunk(session) {
  if (advisorSpeechSession !== session) return;
  if (session.index >= session.chunks.length) {
    advisorSpeechSession = null;
    advisorResetPlayButton(session.messageEl.querySelector(".advisor-speech-play"));
    return;
  }
  const utterance = new SpeechSynthesisUtterance(session.chunks[session.index]);
  utterance.lang = "ja-JP";
  const voice = advisorSavedVoice();
  if (voice) utterance.voice = voice;
  utterance.onend = () => {
    if (advisorSpeechSession !== session || session.paused) return;
    session.index += 1;
    advisorSpeakChunk(session);
  };
  utterance.onerror = (event) => {
    if (advisorSpeechSession !== session) return;
    const reason = event.error || "";
    if (reason === "interrupted" || reason === "canceled" || reason === "cancelled") return;
    advisorSpeechSession = null;
    advisorResetPlayButton(session.messageEl.querySelector(".advisor-speech-play"));
    advisorSpeechStatus(session.messageEl, "読み上げを開始できませんでした。");
  };
  window.speechSynthesis.speak(utterance);
}

function advisorStartSpeech(messageEl, fromIndex) {
  const chunks = advisorSpeechChunks(advisorPlainSpeech(advisorSpeechSource.get(messageEl) || ""));
  advisorCloseVoiceLists();
  if (!advisorSpeechSupported()) {
    advisorSpeechStatus(messageEl, "このブラウザでは読み上げできません");
    return;
  }
  if (!chunks.length) {
    advisorSpeechStatus(messageEl, "読み上げる文章がありません。");
    return;
  }
  advisorSpeechStatus(messageEl, "");
  window.speechSynthesis.cancel();
  const session = { messageEl, chunks, index: fromIndex, paused: false };
  advisorSpeechSession = session;
  advisorMarkPlaying(messageEl);
  advisorSpeakChunk(session);
}

function advisorToggleSpeech(messageEl) {
  const session = advisorSpeechSession;
  const synth = window.speechSynthesis;
  if (session && session.messageEl === messageEl && !session.paused && (synth.speaking || synth.pending)) {
    session.paused = true;
    synth.pause();
    advisorResetPlayButton(messageEl.querySelector(".advisor-speech-play"));
    window.setTimeout(() => {
      if (advisorSpeechSession !== session || !session.paused) return;
      if (!synth.paused && (synth.speaking || synth.pending)) synth.cancel();
    }, 80);
    return;
  }
  if (session && session.messageEl === messageEl && session.paused) {
    session.paused = false;
    advisorMarkPlaying(messageEl);
    if (synth.paused) {
      synth.resume();
      return;
    }
    advisorSpeakChunk(session);
    return;
  }
  advisorStartSpeech(messageEl, 0);
}

function advisorFillVoiceList(list) {
  const voices = advisorJapaneseVoices();
  const current = advisorSavedVoice();
  list.replaceChildren();
  const caption = document.createElement("p");
  caption.textContent = "この端末の日本語の声";
  list.appendChild(caption);
  if (!voices.length) {
    const empty = document.createElement("p");
    empty.textContent = "この端末には日本語の声がありません";
    list.appendChild(empty);
    return;
  }
  voices.forEach((voice) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "advisor-speech-option";
    const selected = Boolean(current && voice.voiceURI === current.voiceURI);
    if (selected) button.classList.add("is-selected");
    const mark = document.createElement("span");
    mark.className = "mark";
    mark.textContent = selected ? "●" : "";
    const label = document.createElement("span");
    label.textContent = voice.name;
    button.append(mark, label);
    button.addEventListener("click", () => {
      advisorRememberVoice(voice);
      list.hidden = true;
      const opener = document.querySelector(`[aria-controls="${list.id}"]`);
      if (opener) opener.setAttribute("aria-expanded", "false");
      const session = advisorSpeechSession;
      if (session && !session.paused) advisorStartSpeech(session.messageEl, session.index);
    });
    list.appendChild(button);
  });
}

function attachAdvisorSpeech(messageEl, sourceText) {
  if (!messageEl || messageEl.querySelector(".advisor-speech")) return;
  advisorSpeechSource.set(messageEl, sourceText);
  const actions = document.createElement("div");
  actions.className = "advisor-speech";
  const play = document.createElement("button");
  play.type = "button";
  play.className = "advisor-speech-play";
  play.textContent = "▶ 再生";
  play.setAttribute("aria-pressed", "false");
  const voiceBtn = document.createElement("button");
  voiceBtn.type = "button";
  voiceBtn.className = "advisor-speech-voice";
  const saved = advisorSavedVoice();
  voiceBtn.textContent = saved ? `声：${advisorShortVoiceName(saved)}` : "声：日本語";
  voiceBtn.setAttribute("aria-expanded", "false");
  const listId = `advisor-voice-list-${++advisorSpeechListSeq}`;
  voiceBtn.setAttribute("aria-controls", listId);
  const list = document.createElement("div");
  list.className = "advisor-speech-list";
  list.id = listId;
  list.hidden = true;
  const status = document.createElement("p");
  status.className = "advisor-speech-status";
  status.hidden = true;
  actions.append(play, voiceBtn);
  messageEl.append(actions, list, status);
  play.addEventListener("click", () => {
    if (!advisorSpeechSupported()) {
      advisorSpeechStatus(messageEl, "このブラウザでは読み上げできません");
      return;
    }
    advisorToggleSpeech(messageEl);
  });
  voiceBtn.addEventListener("click", () => {
    if (!advisorSpeechSupported()) {
      advisorSpeechStatus(messageEl, "このブラウザでは読み上げできません");
      return;
    }
    const open = voiceBtn.getAttribute("aria-expanded") === "true";
    advisorCloseVoiceLists();
    if (open) return;
    advisorFillVoiceList(list);
    list.hidden = false;
    voiceBtn.setAttribute("aria-expanded", "true");
  });
}

function initAdvisorSpeech() {
  window.stopAdvisorSpeech = stopAdvisorSpeech;
  if (!advisorSpeechSupported()) return;
  window.speechSynthesis.addEventListener("voiceschanged", () => {
    advisorRememberVoice(advisorSavedVoice());
    document.querySelectorAll(".advisor-speech-list").forEach((list) => {
      if (!list.hidden) advisorFillVoiceList(list);
    });
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest(".advisor-speech-voice, .advisor-speech-list")) return;
    advisorCloseVoiceLists();
  });
}

function setAdvisorBotContent(contentDiv, text) {
  if (typeof marked !== "undefined" && typeof DOMPurify !== "undefined") {
    contentDiv.innerHTML = DOMPurify.sanitize(marked.parse(text));
  } else {
    contentDiv.textContent = text;
  }
}

function addAdvisorMessage(content, isUser = false) {
  const messagesEl = document.getElementById("ai-advisor-messages");
  const messageDiv = document.createElement("div");
  messageDiv.className = `ai-advisor-message ${isUser ? "ai-advisor-user" : "ai-advisor-bot"}`;

  const contentDiv = document.createElement("div");
  contentDiv.className = "ai-advisor-message-content";

  if (isUser) {
    contentDiv.textContent = content;
  } else {
    setAdvisorBotContent(contentDiv, content);
  }

  messageDiv.appendChild(contentDiv);
  messagesEl.appendChild(messageDiv);
  if (!isUser) attachAdvisorSpeech(messageDiv, content);

  if (isUser) {
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return;
  }

  requestAnimationFrame(() => {
    scrollAdvisorMessageToStart(messagesEl, messageDiv);
    messageDiv.scrollIntoView({ block: "start", behavior: "smooth" });
  });
}

function createAdvisorBotDraft() {
  const messagesEl = document.getElementById("ai-advisor-messages");
  const messageDiv = document.createElement("div");
  messageDiv.className = "ai-advisor-message ai-advisor-bot";
  const contentDiv = document.createElement("div");
  contentDiv.className = "ai-advisor-message-content";
  contentDiv.textContent = "…";
  messageDiv.appendChild(contentDiv);
  messagesEl.appendChild(messageDiv);
  requestAnimationFrame(() => {
    scrollAdvisorMessageToStart(messagesEl, messageDiv);
  });
  return { messageDiv, contentDiv };
}

function takeAdvisorDelta(chunk) {
  let text = "";
  let truncated = false;
  for (const line of chunk.split("\n")) {
    const payload = line.startsWith("data:") ? line.slice(5).trim() : "";
    if (!payload || payload === "[DONE]") continue;
    try {
      const parsed = JSON.parse(payload);
      if (parsed.choices?.[0]?.finish_reason === "length") truncated = true;
      if (typeof parsed.response === "string" && parsed.response) {
        text += parsed.response;
      } else {
        const content = parsed.choices?.[0]?.delta?.content;
        if (typeof content === "string") text += content;
      }
    } catch {
      /* ignore partial JSON */
    }
  }
  return { text, truncated };
}

async function readAdvisorSse(response, onDelta) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let output = "";
  let truncated = false;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() || "";
    for (const chunk of chunks) {
      const part = takeAdvisorDelta(chunk);
      output += part.text;
      if (part.truncated) truncated = true;
      if (output) onDelta(output);
    }
  }
  if (buffer) {
    const part = takeAdvisorDelta(buffer);
    output += part.text;
    if (part.truncated) truncated = true;
  }
  const text = output.trim();
  if (text) onDelta(text);
  return { text, truncated };
}

async function parseAdvisorJsonResponse(response) {
  const raw = await response.text();
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(raw.slice(0, 200) || "モデルの応答を解析できませんでした。");
  }
}

function advisorChatUrl() {
  const host = location.hostname;
  if (host === "www.turf-tools.jp" || host === "turf-tools.jp") {
    return "/aihelpdesk/api/chat";
  }
  return "/portal/api/chat";
}

function advisorErrorMessage(data) {
  if (typeof data.error === "string" && data.error.trim()) {
    return data.error;
  }
  if (data.error && typeof data.error.message === "string" && data.error.message.trim()) {
    return data.error.message;
  }
  return "エラーが発生しました";
}

async function sendAdvisorMessage() {
  const input = document.getElementById("ai-advisor-input");
  const sendButton = document.getElementById("ai-advisor-send");
  const message = input.value.trim();

  if (!message) {
    return;
  }

  if (typeof window.stopAdvisorVoice === "function") {
    window.stopAdvisorVoice();
  }
  if (typeof window.stopAdvisorSpeech === "function") {
    window.stopAdvisorSpeech();
  }

  expandAdvisorChat();
  addAdvisorMessage(message, true);
  input.value = "";

  sendButton.disabled = true;
  sendButton.innerHTML = '<span class="ai-advisor-loading"></span> 処理中...';

  let draft = null;
  try {
    const response = await fetch(advisorChatUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        message,
        settings: getAdvisorSettingsPayload(),
        sources:
          window.SourceLibrary && typeof window.SourceLibrary.search === "function"
            ? window.SourceLibrary.search(message)
            : [],
      }),
    });

    const contentType = response.headers.get("content-type") || "";
    if (!response.ok) {
      const data = await parseAdvisorJsonResponse(response);
      let errorMessage = advisorErrorMessage(data);
      if (data.details) {
        errorMessage += `\n\n詳細: ${data.details}`;
      }
      throw new Error(errorMessage);
    }

    if (contentType.includes("text/event-stream") && response.body) {
      draft = createAdvisorBotDraft();
      const { text, truncated } = await readAdvisorSse(response, (partial) => {
        setAdvisorBotContent(draft.contentDiv, partial);
      });
      if (!text) {
        throw new Error("モデルから空の応答が返りました。");
      }
      const display = truncated
        ? `${text}\n\n応答が長さの上限で切れました。「続きを書いて」と送ると続きが出ます。`
        : text;
      setAdvisorBotContent(draft.contentDiv, display);
      attachAdvisorSpeech(draft.messageDiv, display);
    } else {
      const data = await parseAdvisorJsonResponse(response);
      if (!data.success) {
        let errorMessage = advisorErrorMessage(data);
        if (data.details) {
          errorMessage += `\n\n詳細: ${data.details}`;
        }
        throw new Error(errorMessage);
      }
      addAdvisorMessage(data.response, false);
    }
  } catch (error) {
    let errorMsg = "申し訳ございません。エラーが発生しました。";
    if (error.message) {
      errorMsg += `\n\n${error.message}`;
    }
    if (draft) {
      draft.contentDiv.textContent = errorMsg;
      attachAdvisorSpeech(draft.messageDiv, errorMsg);
    } else {
      addAdvisorMessage(errorMsg, false);
    }
  } finally {
    sendButton.disabled = false;
    sendButton.textContent = "AIに質問";
    input.focus({ preventScroll: true });
  }
}

function initAdvisorVoice() {
  const input = document.getElementById("ai-advisor-input");
  const micBtn = document.getElementById("ai-advisor-mic");
  const micStatus = document.getElementById("ai-advisor-mic-status");
  if (!input || !micBtn || !micStatus || !window.VoiceInput) return;

  window.VoiceInput.bindVoiceField({
    input,
    micBtn,
    micStatus,
    maxLength: 16000,
    onListenStart() {
      if (typeof window.stopAdvisorSpeech === "function") window.stopAdvisorSpeech();
    },
  });
  window.stopAdvisorVoice = window.VoiceInput.stopAll;
}

const SOURCE_IDLE_LONG =
  "指定資料はAIの回答作成にのみ使用され、外部や他の利用者には共有されません。また、抽出データは次回再利用のため同フォルダ内に「OCR_元ファイル名.md」として保存されます（利用権限のあるファイルのみ指定可）。";
const SOURCE_IDLE_SHORT =
  "独自の資料（PDF / CSV / TXT / MD）を参照させたい場合に指定してください。未指定のままでも質問できます。";
const SOURCE_PICK_IDLE_LABEL = "AIに読ませる資料…";
const SOURCE_PICK_ACTIVE_LABEL = "資料を変更";

function isSourceIdleStatusText(text) {
  const value = String(text || "").trim();
  return (
    value === SOURCE_IDLE_LONG ||
    value.includes("OCR_元ファイル名") ||
    value === SOURCE_IDLE_SHORT ||
    value === "PDF / CSV / TXT / MD をAIの回答に使えます" ||
    value === "PDF / CSV をAIの回答に使えます"
  );
}

let sourceFolderUiSyncing = false;

function syncSourceFolderUi() {
  const pick = document.getElementById("source-pick");
  const status = document.getElementById("source-status");
  const clearBtn = document.getElementById("source-clear");
  if (!pick || !status || sourceFolderUiSyncing) {
    return;
  }

  sourceFolderUiSyncing = true;
  try {
    const hasFolder = Boolean(clearBtn && !clearBtn.classList.contains("hidden"));
    if (!pick.disabled) {
      const nextLabel = hasFolder ? SOURCE_PICK_ACTIVE_LABEL : SOURCE_PICK_IDLE_LABEL;
      if (pick.textContent !== nextLabel) {
        pick.textContent = nextLabel;
      }
    }

    // Only rewrite when the long idle copy from sources.js appears.
    // Rewriting the same textContent retriggers MutationObserver and freezes the page.
    if (!hasFolder && isSourceIdleStatusText(status.textContent) && status.textContent !== SOURCE_IDLE_SHORT) {
      status.textContent = SOURCE_IDLE_SHORT;
    }
  } finally {
    sourceFolderUiSyncing = false;
  }
}

function initSourceFolderUi() {
  const pick = document.getElementById("source-pick");
  const status = document.getElementById("source-status");
  const clearBtn = document.getElementById("source-clear");
  const infoAnchor = document.querySelector(".source-info-anchor");
  const infoBtn = infoAnchor?.querySelector(".source-info-btn");

  if (!pick || !status) {
    return;
  }

  syncSourceFolderUi();

  const observer = new MutationObserver(() => {
    if (sourceFolderUiSyncing) return;
    syncSourceFolderUi();
  });
  observer.observe(status, {
    characterData: true,
    childList: true,
    subtree: true,
  });
  if (clearBtn) {
    observer.observe(clearBtn, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }
  observer.observe(pick, {
    attributes: true,
    attributeFilter: ["disabled"],
  });

  if (infoBtn && infoAnchor) {
    infoBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      const open = infoAnchor.classList.toggle("is-open");
      infoBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("click", (event) => {
      if (!infoAnchor.contains(event.target)) {
        infoAnchor.classList.remove("is-open");
        infoBtn.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        infoAnchor.classList.remove("is-open");
        infoBtn.setAttribute("aria-expanded", "false");
      }
    });
  }
}

function initAdvisorChat() {
  const sendButton = document.getElementById("ai-advisor-send");
  const input = document.getElementById("ai-advisor-input");

  if (!sendButton || !input) {
    return;
  }

  initAdvisorSpeech();
  initAdvisorVoice();
  if (window.SourceLibrary && typeof window.SourceLibrary.bindBar === "function") {
    window.SourceLibrary.bindBar();
  }
  initSourceFolderUi();
  sendButton.addEventListener("click", sendAdvisorMessage);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendAdvisorMessage();
    }
  });
}
