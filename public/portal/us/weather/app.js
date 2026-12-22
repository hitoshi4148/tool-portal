(() => {
const statusEl = document.querySelector("#place-status");
const missingEl = document.querySelector("#place-missing");
const errorEl = document.querySelector("#weather-error");
const loadingEl = document.querySelector("#weather-loading");
const resultEl = document.querySelector("#weather-result");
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
    ]
      .filter(Boolean)
      .join(" · ");
    summaries.push(
      `<span class="weather-day-chip"><strong>${escapeHtml(dayTitle(hour.dateKey))}</strong>${
        stats ? ` · ${escapeHtml(stats)}` : ""
      }</span>`
    );
  }

  let html = `<p class="weather-place">${escapeHtml(placeLabel(data.location))} · ${escapeHtml(
    data.location.timeZone
  )}</p>`;
  if (summaries.length) {
    html += `<div class="weather-day-strip">${summaries.join("")}</div>`;
  }
  html += `<div class="weather-scroll">`;

  lastDate = "";
  for (const hour of hours) {
    const dayStart = hour.dateKey !== lastDate;
    lastDate = hour.dateKey;
    const wind = [hour.windDirection, hour.wind].filter(Boolean).join(" ");
    const rain = hour.precipChance == null ? "" : `${hour.precipChance}% rain`;
    const humidity = detailed && hour.humidity != null ? `${hour.humidity}% humidity` : "";
    const forecast = detailed
      ? `<p class="weather-hour-forecast">${escapeHtml(hour.shortForecast)}</p>`
      : "";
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
    </article>`;
  }

  html += `</div>`;
  resultEl.innerHTML = html;
  resultEl.hidden = false;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function loadForecast(place) {
  if (!resultEl) return;
  showError("");
  if (missingEl) missingEl.hidden = true;
  resultEl.hidden = true;
  setLoading(true);
  setStatus(`Using the saved location: ${window.UsPortalSettings.formatPlace(place)}`);

  try {
    const response = await fetch(
      `/portal/us/api/weather?lat=${encodeURIComponent(place.lat)}&lon=${encodeURIComponent(place.lon)}`
    );
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.error || "The forecast could not be loaded.");
    }

    window.UsPortalSettings.writePlace({
      ...place,
      lat: place.lat,
      lon: place.lon,
      city: data.location.city || place.city || "",
      state: data.location.state || place.state || "",
      timeZone: data.location.timeZone || place.timeZone || "",
      label: place.label || "",
    });

    setStatus(
      `Using the saved location: ${window.UsPortalSettings.formatPlace(window.UsPortalSettings.readPlace())}`
    );
    renderForecast({
      ...data,
      location: {
        ...data.location,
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
  const saved = window.UsPortalSettings.readPlace();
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
