(() => {
const statusEl = document.querySelector("#place-status");
const missingEl = document.querySelector("#place-missing");
const errorEl = document.querySelector("#weather-error");
const loadingEl = document.querySelector("#weather-loading");
const resultEl = document.querySelector("#weather-result");
const creditEl = document.querySelector("#weather-credit");
const detailed = document.body.classList.contains("weather-detail");

function setStatus(message) {
  if (statusEl) statusEl.textContent = message || "";
}

function showError(message) {
  if (!errorEl) return;
  errorEl.hidden = !message;
  errorEl.textContent = message || "";
}

function setLoading(isLoading) {
  if (loadingEl) loadingEl.hidden = !isLoading;
}

function placeLabel(location) {
  return window.UsPortalSettings.formatPlace(location);
}

function dayTitle(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

const WEATHER_MARKS = {
  sun: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="6.2" fill="#d39a12"/><g stroke="#d39a12" stroke-width="2" stroke-linecap="round"><path d="M16 3.2v3.2M16 25.6v3.2M3.2 16h3.2M25.6 16h3.2M6.8 6.8l2.3 2.3M22.9 22.9l2.3 2.3M25.2 6.8l-2.3 2.3M9.1 22.9l-2.3 2.3"/></g></svg>`,
  moon: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M19.8 5.2A10.6 10.6 0 1 0 26.6 22 8.4 8.4 0 0 1 19.8 5.2Z" fill="#4f6274"/></svg>`,
  partly: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="12.2" cy="12" r="4.6" fill="#d39a12"/><g stroke="#d39a12" stroke-width="1.7" stroke-linecap="round"><path d="M12.2 4.2v2.2M4.4 12h2.2M6.6 6.4l1.6 1.6M17.8 6.4l-1.6 1.6"/></g><path d="M11.2 24.6h12.2a4.4 4.4 0 0 0 .3-8.8 6 6 0 0 0-11.4-1.5 4.3 4.3 0 0 0-1.1 10.3Z" fill="#7d8a80"/></svg>`,
  "partly-night": `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16.8 5.4A7.4 7.4 0 1 0 21.6 17 5.8 5.8 0 0 1 16.8 5.4Z" fill="#4f6274"/><path d="M11.2 24.6h12.2a4.4 4.4 0 0 0 .3-8.8 6 6 0 0 0-11.4-1.5 4.3 4.3 0 0 0-1.1 10.3Z" fill="#7d8a80"/></svg>`,
  cloud: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8.4 24.2h15.4a5.2 5.2 0 0 0 .4-10.4 7.1 7.1 0 0 0-13.5-1.8A5.1 5.1 0 0 0 8.4 24.2Z" fill="#7d8a80"/></svg>`,
  rain: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8.4 19.4h15.4a5.2 5.2 0 0 0 .4-10.4 7.1 7.1 0 0 0-13.5-1.8A5.1 5.1 0 0 0 8.4 19.4Z" fill="#7d8a80"/><g stroke="#3a78a8" stroke-width="2" stroke-linecap="round"><path d="M11.2 22.4v4.2M16 23.2v4.2M20.8 22.4v4.2"/></g></svg>`,
  snow: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8.4 19.4h15.4a5.2 5.2 0 0 0 .4-10.4 7.1 7.1 0 0 0-13.5-1.8A5.1 5.1 0 0 0 8.4 19.4Z" fill="#7d8a80"/><g fill="#5b86a8"><circle cx="11.4" cy="24.2" r="1.5"/><circle cx="16" cy="26.2" r="1.5"/><circle cx="20.6" cy="24.2" r="1.5"/></g></svg>`,
  storm: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8.4 18.6h15.4a5.2 5.2 0 0 0 .4-10.4 7.1 7.1 0 0 0-13.5-1.8A5.1 5.1 0 0 0 8.4 18.6Z" fill="#5f6b64"/><path d="M17.4 17.2 13 24.2h3.3L14.6 29l6.2-8.2h-3.4l1.8-3.6Z" fill="#d39a12"/></svg>`,
  fog: `<svg viewBox="0 0 32 32" aria-hidden="true"><g stroke="#7d8a80" stroke-width="2.2" stroke-linecap="round"><path d="M6 11.5h20M8 16h16M6 20.5h20M9.5 25h13"/></g></svg>`,
};

function weatherKind(hour) {
  const text = String(hour.shortForecast || "").toLowerCase();
  const icon = String(hour.icon || "").toLowerCase();
  const source = `${text} ${icon}`;
  const night = !hour.isDaytime;

  if (/thunder|tstm|tsra/.test(source)) return "storm";
  if (/snow|sleet|blizzard|flurries|freezing|ice pellet|wintry|fzra/.test(source)) return "snow";
  if (/rain|shower|drizzle/.test(source)) return "rain";
  if (/fog|haze|smoke|dust/.test(source)) return "fog";
  if (/partly cloudy|partly sunny|mostly sunny|few clouds|scattered/.test(text)) {
    return night ? "partly-night" : "partly";
  }
  if (/mostly cloudy|cloudy|overcast/.test(text)) return "cloud";
  if (/mostly clear|sunny|clear|fair|hot|cold/.test(text)) return night ? "moon" : "sun";
  if (/\/(ovc|bkn)(?:\?|,|$)|wind_(?:bkn|ovc)/.test(icon)) return "cloud";
  if (/\/sct(?:\?|,|$)|wind_sct/.test(icon)) return night ? "partly-night" : "partly";
  if (/\/(skc|few)(?:\?|,|$)|wind_(?:skc|few)|\/(?:hot|cold)/.test(icon)) {
    return night ? "moon" : "sun";
  }
  return night ? "cloud" : "partly";
}

function weatherIcon(hour) {
  const kind = weatherKind(hour);
  const mark = WEATHER_MARKS[kind] || WEATHER_MARKS.cloud;
  const label = hour.shortForecast || "Weather";
  return `<span class="weather-hour-icon" role="img" aria-label="${escapeHtml(label)}">${mark}</span>`;
}

const SPRAY_STATUS_LABELS = {
  GREEN: "Good to apply",
  YELLOW: "Use caution",
  RED: "Avoid applying",
};

const MAX_WIND_OK_MS = 3.5;
const MAX_PRECIP_OK_MM = 0.2;
const MAX_TEMP_C = 30;
const MIN_TEMP_C = 5;
const MAX_WIND_FOLIAR_MS = 0.5;
const HIGH_TEMP_C = 30;
const HIGH_TEMP_HOURS = 3;
const RAIN_AFTER_HOURS = 6;

function renderForecast(data) {
  const days = new Map((data.days || []).map((day) => [day.dateKey, day]));
  const hours = data.hourly || [];
  const summaries = [];
  let lastDate = "";

  for (const hour of hours) {
    if (hour.dateKey === lastDate) continue;
    lastDate = hour.dateKey;
    const day = days.get(hour.dateKey) || {};
    const stats = [
      day.highF != null ? `High ${day.highF}°F` : "",
      day.lowF != null ? `Low ${day.lowF}°F` : "",
      day.maxWindMph != null ? `Wind up to ${day.maxWindMph} mph` : "",
      day.maxPrecipChance != null ? `Rain chance ${day.maxPrecipChance}%` : "",
      day.maxPrecipMm != null ? `Rain up to ${mmToInches(day.maxPrecipMm)} in` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const sprayLabel = SPRAY_STATUS_LABELS[day.sprayDayStatus] || "";
    summaries.push(
      `<span class="weather-day-chip">${sprayStatusIconHtml(day.sprayDayStatus, true)}<span class="weather-day-chip-copy"><strong>${escapeHtml(
        dayTitle(hour.dateKey)
      )}</strong>${stats ? ` · ${escapeHtml(stats)}` : ""}${
        sprayLabel
          ? `<span class="weather-day-spray-label weather-day-spray-label--${String(
              day.sprayDayStatus
            ).toLowerCase()}">${escapeHtml(sprayLabel)}</span>`
          : ""
      }</span></span>`
    );
  }

  let html = `<p class="weather-place">${escapeHtml(placeLabel(data.location))} · ${escapeHtml(
    data.location.timeZone
  )}</p>`;
  if (summaries.length) {
    html += `<div class="weather-day-strip">${summaries.join("")}</div>`;
  }
  html += sprayLegendHtml();
  html += `<div class="weather-scroll">`;

  lastDate = "";
  for (const hour of hours) {
    const dayStart = hour.dateKey !== lastDate;
    lastDate = hour.dateKey;
    const wind = [hour.windDirection, hour.wind].filter(Boolean).join(" ");
    const rain = hourRainText(hour);
    const humidity = detailed && hour.humidity != null ? `${hour.humidity}% humidity` : "";
    const forecast = detailed
      ? `<p class="weather-hour-forecast">${escapeHtml(hour.shortForecast)}</p>`
      : "";
    const sprayLabel = SPRAY_STATUS_LABELS[hour.sprayStatus] || "";
    const sprayNote = sprayHourNote(hour);
    html += `<article class="weather-hour${detailed ? " weather-hour-detail" : ""}${
      dayStart ? " is-day-start" : ""
    }">
      <p class="weather-hour-day">${dayStart ? escapeHtml(dayTitle(hour.dateKey)) : ""}</p>
      <p class="weather-hour-time">${escapeHtml(hour.hourLabel)}</p>
      ${weatherIcon(hour)}
      <p class="weather-hour-temp">${hour.temperatureF}°</p>
      ${forecast}
      <p class="weather-hour-meta">${escapeHtml(wind)}</p>
      <p class="weather-hour-rain">${escapeHtml(rain)}</p>
      ${humidity ? `<p class="weather-hour-humidity">${escapeHtml(humidity)}</p>` : ""}
      ${sprayStatusIconHtml(hour.sprayStatus, true)}
      ${
        sprayLabel
          ? `<p class="weather-hour-spray weather-hour-spray--${String(hour.sprayStatus).toLowerCase()}" title="${escapeHtml(
              sprayNote
            )}">${escapeHtml(sprayLabel)}</p>`
          : ""
      }
    </article>`;
  }

  html += `</div>`;
  resultEl.innerHTML = html;
  resultEl.hidden = false;
}

function sprayLegendHtml() {
  return `<div class="weather-spray-legend" aria-label="Application conditions">
    <p class="weather-spray-legend-title">Fertilizer and pesticide conditions</p>
    <div class="weather-spray-legend-items">
      ${["GREEN", "YELLOW", "RED"]
        .map(
          (status) =>
            `<span class="weather-spray-legend-item">${sprayStatusIconHtml(status, true)}<span>${escapeHtml(
              SPRAY_STATUS_LABELS[status]
            )}</span></span>`
        )
        .join("")}
    </div>
    <p class="weather-spray-legend-note">Any hour can be used when the weather allows. Always follow the product label.</p>
  </div>`;
}

function sprayStatusIconHtml(status, compact) {
  if (!status || !SPRAY_STATUS_LABELS[status]) return "";
  const file = String(status).toLowerCase();
  const label = SPRAY_STATUS_LABELS[status];
  const ground = file === "red" ? '<span class="spray-status-ground" aria-hidden="true"></span>' : "";
  const size = compact ? 40 : 81;
  return `<span class="spray-status-stage spray-status-stage--${file}${
    compact ? " spray-status-stage--legend weather-spray-stage" : ""
  }"><img class="spray-status-icon" src="/portal/spray-status/${file}.png?v=20261127v218" alt="${escapeHtml(
    label
  )}" title="${escapeHtml(label)}" width="${size}" height="${size}" loading="lazy">${ground}</span>`;
}

function sprayHourNote(hour) {
  return [...(hour.sprayReasons || []), ...(hour.sprayWarnings || []), ...(hour.sprayRecommendations || [])]
    .filter(Boolean)
    .join(" ");
}

function attachSprayJudgment(forecast) {
  const hours = forecast.hourly || [];
  const judged = judgeSprayHours(hours);
  for (let i = 0; i < hours.length; i++) {
    hours[i].sprayStatus = judged[i].status;
    hours[i].sprayReasons = judged[i].reasons;
    hours[i].sprayWarnings = judged[i].warnings;
    hours[i].sprayRecommendations = judged[i].recommendations;
  }

  const byDay = new Map();
  for (const hour of hours) {
    const list = byDay.get(hour.dateKey) || [];
    list.push(hour.sprayStatus);
    byDay.set(hour.dateKey, list);
  }

  for (const day of forecast.days || []) {
    day.sprayDayStatus = aggregateSprayStatus(byDay.get(day.dateKey) || []);
  }
  return forecast;
}

function judgeSprayHours(hours) {
  const rainLaterSameDay = hours.map(() => false);
  const highTempDuration = hours.map(() => false);

  let i = 0;
  while (i < hours.length) {
    let j = i + 1;
    while (j < hours.length && hours[j].dateKey === hours[i].dateKey) j += 1;

    let anyRainAfter = false;
    for (let k = j - 1; k >= i; k--) {
      rainLaterSameDay[k] = anyRainAfter;
      if (hourPrecipMm(hours[k]) > MAX_PRECIP_OK_MM) anyRainAfter = true;
    }

    for (let k = i; k < j; k++) {
      let streak = 0;
      let maxStreak = 0;
      for (let t = k + 1; t < j; t++) {
        if (hourTempC(hours[t]) >= HIGH_TEMP_C) {
          streak += 1;
          maxStreak = Math.max(maxStreak, streak);
        } else {
          streak = 0;
        }
      }
      highTempDuration[k] = maxStreak >= HIGH_TEMP_HOURS;
    }
    i = j;
  }

  return hours.map((hour, index) => {
    const windMs = hourWindMs(hour);
    const tempC = hourTempC(hour);
    const precipMm = hourPrecipMm(hour);
    let status = "GREEN";
    const reasons = [];
    const recommendations = [];
    const warnings = [];

    if (windMs > MAX_WIND_OK_MS) {
      status = "RED";
      reasons.push("Wind is too strong.");
    } else if (windMs < MAX_WIND_FOLIAR_MS) {
      recommendations.push("Wind is suitable for foliar fertilizer.");
    }

    if (precipMm > MAX_PRECIP_OK_MM) {
      status = "RED";
      reasons.push("Rain risk.");
    }

    if (tempC < MIN_TEMP_C || tempC > MAX_TEMP_C) {
      status = "YELLOW";
      reasons.push("Temperature caution.");
    }

    if (rainLaterSameDay[index]) {
      warnings.push("Rain is forecast later today. Fertilizer or pesticide may wash off.");
    }
    if (highTempDuration[index]) {
      warnings.push("Temperature stays at or above 86°F for 3 hours or more. Watch for fertilizer or pesticide burn.");
    }
    if (rainedWithinHours(hours, index, RAIN_AFTER_HOURS)) {
      recommendations.push("Rain fell within the last 6 hours. This can be a good time for insecticide.");
    }

    return { status, reasons, warnings, recommendations };
  });
}

function rainedWithinHours(hours, index, lookbackHours) {
  const current = Date.parse(hours[index].time || "");
  if (!Number.isFinite(current)) return false;
  const limit = current - lookbackHours * 60 * 60 * 1000;

  for (let i = index - 1; i >= 0; i--) {
    const start = Date.parse(hours[i].time || "");
    if (!Number.isFinite(start) || start < limit) break;
    if (hourPrecipMm(hours[i]) > MAX_PRECIP_OK_MM) return true;
  }
  return false;
}

function aggregateSprayStatus(statuses) {
  if (!statuses.length) return null;
  let green = 0;
  let yellow = 0;
  let red = 0;
  for (const status of statuses) {
    if (status === "GREEN") green += 1;
    else if (status === "YELLOW") yellow += 1;
    else red += 1;
  }
  const total = green + yellow + red;
  if (red >= Math.ceil(total / 2)) return "RED";
  if (green >= 3) return "GREEN";
  if (green >= 1 || yellow >= 1) return "YELLOW";
  return "RED";
}

function hourWindMs(hour) {
  if (hour.windMs != null && Number.isFinite(Number(hour.windMs))) return Number(hour.windMs);
  return parseWindMph(hour.wind) / 2.23694;
}

function hourTempC(hour) {
  if (hour.tempC != null && Number.isFinite(Number(hour.tempC))) return Number(hour.tempC);
  return ((Number(hour.temperatureF) - 32) * 5) / 9;
}

function hourPrecipMm(hour) {
  const value = Number(hour.precipMm);
  return Number.isFinite(value) ? value : 0;
}

function parseWindMph(wind) {
  const matches = String(wind || "").match(/\d+/g);
  if (!matches) return 0;
  return Math.max(...matches.map(Number));
}

function hourRainText(hour) {
  const parts = [];
  if (hour.precipChance != null) parts.push(`${hour.precipChance}% rain`);
  if (hour.precipMm != null && (hour.precipChance == null || Number(hour.precipMm) > 0)) {
    parts.push(`${mmToInches(hour.precipMm)} in`);
  }
  return parts.join(" · ");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatHourLabel(hour) {
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 || 12;
  return `${twelve} ${suffix}`;
}

function mmToInches(mm) {
  const inches = Number(mm) / 25.4;
  if (!Number.isFinite(inches)) return "0.00";
  return inches.toFixed(2);
}

function cToF(tempC) {
  return Math.round((Number(tempC) * 9) / 5 + 32);
}

function msToMph(windMs) {
  return Math.max(0, Math.round(Number(windMs) * 2.23694));
}

function sunEventJstHour(dateKey, lat, lon, rising) {
  const [year, month, day] = String(dateKey).split("-").map(Number);
  if (!year || !month || !day) return null;

  const rad = Math.PI / 180;
  const zenith = 90.833;
  const n1 = Math.floor((275 * month) / 9);
  const n2 = Math.floor((month + 9) / 12);
  const n3 = 1 + Math.floor((year - 4 * Math.floor(year / 4) + 2) / 3);
  const dayOfYear = n1 - n2 * n3 + day - 30;
  const lngHour = lon / 15;
  const t = rising ? dayOfYear + (6 - lngHour) / 24 : dayOfYear + (18 - lngHour) / 24;
  const meanAnomaly = 0.9856 * t - 3.289;
  let trueLong =
    meanAnomaly + 1.916 * Math.sin(meanAnomaly * rad) + 0.02 * Math.sin(2 * meanAnomaly * rad) + 282.634;
  trueLong = ((trueLong % 360) + 360) % 360;
  let rightAscension = Math.atan(0.91764 * Math.tan(trueLong * rad)) / rad;
  rightAscension = ((rightAscension % 360) + 360) % 360;
  const longQuad = Math.floor(trueLong / 90) * 90;
  const ascQuad = Math.floor(rightAscension / 90) * 90;
  rightAscension = (rightAscension + (longQuad - ascQuad)) / 15;
  const sinDec = 0.39782 * Math.sin(trueLong * rad);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosHour =
    (Math.cos(zenith * rad) - sinDec * Math.sin(lat * rad)) / (cosDec * Math.cos(lat * rad));
  if (cosHour > 1 || cosHour < -1) return null;

  let hourAngle = rising ? 360 - Math.acos(cosHour) / rad : Math.acos(cosHour) / rad;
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

function portalForecastText(condition) {
  if (condition === "雨強め") return "Rain";
  if (condition === "弱い雨") return "Light rain";
  if (condition === "くもり") return "Cloudy";
  if (condition === "晴れ") return "Clear";
  return condition || "Weather";
}

function adaptPortalForecast(data, place) {
  const hourly = (data.hourly || []).map((row) => {
    const hour = Number(row.hour);
    const windMph = msToMph(row.wind);
    return {
      time: row.time || "",
      dateKey: row.dateKey,
      hour,
      hourLabel: formatHourLabel(hour),
      temperatureF: cToF(row.temp),
      tempC: Number(row.temp),
      wind: `${windMph} mph`,
      windMs: Number(row.wind) || 0,
      windDirection: "",
      precipChance: null,
      precipMm: Number(row.precip) || 0,
      humidity: row.humidity == null ? null : Math.round(Number(row.humidity)),
      shortForecast: portalForecastText(row.condition),
      icon: "",
      isDaytime: !isNightHour(hour, row.dateKey, place.lat, place.lon),
    };
  });

  const grouped = new Map();
  for (const hour of hourly) {
    const list = grouped.get(hour.dateKey) || [];
    list.push(hour);
    grouped.set(hour.dateKey, list);
  }

  const days = [...grouped.entries()].map(([dateKey, rows]) => {
    const temps = rows.map((row) => row.temperatureF);
    const winds = rows.map((row) => Number(String(row.wind).replace(" mph", "")));
    const rains = rows.map((row) => row.precipMm);
    return {
      dateKey,
      highF: Math.max(...temps),
      lowF: Math.min(...temps),
      maxWindMph: Math.max(...winds),
      maxPrecipChance: null,
      maxPrecipMm: Math.max(...rains),
    };
  });

  return {
    success: true,
    location: {
      lat: place.lat,
      lon: place.lon,
      city: "",
      state: "",
      timeZone: "Asia/Tokyo",
      placeName: place.placeName || "",
      label: place.label || "",
    },
    hourly,
    days,
    source: "MET Norway",
  };
}

function setCredit(source) {
  if (!creditEl) return;
  if (source === "MET Norway") {
    creditEl.innerHTML =
      'Forecast hours come from <a href="https://www.met.no/" target="_blank" rel="noopener noreferrer">MET Norway</a>.';
    return;
  }
  creditEl.innerHTML =
    'Forecast hours come from the <a href="https://www.weather.gov/" target="_blank" rel="noopener noreferrer">National Weather Service</a>.';
}

function placeStatus(place, savedPlace) {
  const label = window.UsPortalSettings.formatPlace(savedPlace || place);
  return `Using the saved location: ${label}`;
}

async function loadForecast(place) {
  if (!resultEl) return;
  showError("");
  if (missingEl) missingEl.hidden = true;
  resultEl.hidden = true;
  setLoading(true);
  setStatus(placeStatus(place));

  try {
    const useNws = window.UsPortalSettings.isNwsCoverage(place.lat, place.lon);
    const response = await fetch(
      useNws
        ? `/portal/us/api/weather?lat=${encodeURIComponent(place.lat)}&lon=${encodeURIComponent(place.lon)}`
        : `/portal/api/weather?lat=${encodeURIComponent(place.lat)}&lon=${encodeURIComponent(place.lon)}`
    );
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.error || "The forecast could not be loaded.");
    }

    const forecast = attachSprayJudgment(useNws ? data : adaptPortalForecast(data, place));
    if (!forecast.hourly || forecast.hourly.length === 0) {
      throw new Error("The forecast could not be loaded.");
    }
    if (useNws && !place.fromPortal) {
      window.UsPortalSettings.writePlace({
        ...place,
        lat: place.lat,
        lon: place.lon,
        city: data.location.city || place.city || "",
        state: data.location.state || place.state || "",
        timeZone: data.location.timeZone || place.timeZone || "",
        label: place.label || "",
      });
    }

    const savedPlace = place.fromPortal ? place : window.UsPortalSettings.readPlace();
    setStatus(placeStatus(place, savedPlace));
    setCredit(forecast.source || (useNws ? "National Weather Service" : "MET Norway"));
    renderForecast({
      ...forecast,
      location: {
        ...forecast.location,
        placeName: place.placeName || "",
        label: place.label || "",
      },
    });
  } catch (error) {
    showError(error instanceof Error ? error.message : "The forecast could not be loaded.");
    setStatus("");
  } finally {
    setLoading(false);
  }
}

function startWeather() {
  const saved = window.UsPortalSettings.readWeatherPlace();
  if (saved) {
    loadForecast(saved);
  } else if (missingEl) {
    missingEl.hidden = false;
    setStatus("");
  }
}

startWeather();
window.addEventListener("us-portal-settings-saved", startWeather);
})();
