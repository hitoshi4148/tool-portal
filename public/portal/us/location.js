const DEV_PLACES = {
  augusta: { lat: 33.5021, lon: -82.0232, label: "Augusta, GA" },
  pinehurst: { lat: 35.1954, lon: -79.4695, label: "Pinehurst, NC" },
  scottsdale: { lat: 33.4942, lon: -111.9261, label: "Scottsdale, AZ" },
  chicago: { lat: 41.8781, lon: -87.6298, label: "Chicago, IL" },
  seattle: { lat: 47.6062, lon: -122.3321, label: "Seattle, WA" },
};

const settingsSection = document.querySelector("#turf-settings");
const form = document.querySelector("#turf-settings-form");
const openButton = document.querySelector("#turf-settings-open");
const cancelButton = document.querySelector("#cancel-settings");
const placeNameInput = document.querySelector("#place-name");
const latInput = document.querySelector("#lat");
const lonInput = document.querySelector("#lon");
const warmSelect = document.querySelector("#warm-grass");
const coolSelect = document.querySelector("#cool-grass");
const locateButton = document.querySelector("#use-location");
const coordsEl = document.querySelector("#location-coords");
const advancedOpen = document.querySelector("#advanced-location-open");
const advancedPanel = document.querySelector("#advanced-location");
const advancedLat = document.querySelector("#advanced-lat");
const advancedLon = document.querySelector("#advanced-lon");
const advancedApply = document.querySelector("#advanced-location-apply");
const advancedError = document.querySelector("#advanced-location-error");
const statusEl = document.querySelector("#location-status");
const errorEl = document.querySelector("#location-error");
const devPanel = document.querySelector("#dev-location");
const devSelect = document.querySelector("#dev-place");
const devSave = document.querySelector("#dev-save");

let editing = false;
let pendingLabel = "";

function setStatus(message) {
  if (statusEl) statusEl.textContent = message || "";
}

function showError(message) {
  if (!errorEl) return;
  errorEl.hidden = !message;
  errorEl.textContent = message || "";
}

function fillForm() {
  const place = window.UsPortalSettings.readPlace();
  const turf = window.UsPortalSettings.readTurf();
  if (placeNameInput) placeNameInput.value = turf.placeName;
  if (latInput) latInput.value = place ? String(place.lat) : "";
  if (lonInput) lonInput.value = place ? String(place.lon) : "";
  showCoordinates(place ? place.lat : NaN, place ? place.lon : NaN);
  if (warmSelect) warmSelect.value = turf.warmGrass;
  if (coolSelect) coolSelect.value = turf.coolGrass;
  const overseed = document.querySelector(`input[name="overseed"][value="${turf.overseed}"]`);
  if (overseed) overseed.checked = true;
  pendingLabel = place?.label || "";
}

function renderSettingsUi() {
  const place = window.UsPortalSettings.readPlace();
  const showForm = !place || editing;
  if (settingsSection) settingsSection.hidden = !showForm;
  if (cancelButton) cancelButton.hidden = !place || !editing;
  if (devPanel) {
    devPanel.hidden = !(showForm && window.UsPortalSettings.isDevMode());
  }
  if (showForm) fillForm();
}

function showCoordinates(lat, lon) {
  if (!coordsEl) return;
  const hasPoint = Number.isFinite(lat) && Number.isFinite(lon);
  coordsEl.hidden = !hasPoint;
  coordsEl.textContent = hasPoint ? `Location set: ${lat}, ${lon}` : "";
}

function readCoordinate(value) {
  if (value == null || String(value).trim() === "") return NaN;
  return Number(value);
}

function fillCoordinates(lat, lon, label = "") {
  if (latInput) latInput.value = String(lat);
  if (lonInput) lonInput.value = String(lon);
  pendingLabel = label;
  showCoordinates(lat, lon);
}

function closeAdvanced() {
  if (advancedPanel) advancedPanel.hidden = true;
  document.body.classList.remove("advanced-location-open");
}

function openAdvanced() {
  if (!advancedPanel) return;
  if (advancedLat) advancedLat.value = latInput?.value || "";
  if (advancedLon) advancedLon.value = lonInput?.value || "";
  if (advancedError) {
    advancedError.hidden = true;
    advancedError.textContent = "";
  }
  advancedPanel.hidden = false;
  document.body.classList.add("advanced-location-open");
  advancedLat?.focus();
}

async function saveSettings() {
  const lat = readCoordinate(latInput.value);
  const lon = readCoordinate(lonInput.value);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    showError("Tap Use my location, or open Advanced settings to enter a place.");
    return;
  }

  showError("");
  setStatus("Checking this location with the National Weather Service…");

  const response = await fetch(
    `/portal/us/api/place?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
  );
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.error || "These settings could not be saved.");
  }

  const overseed = document.querySelector('input[name="overseed"]:checked')?.value === "Yes" ? "Yes" : "No";
  window.UsPortalSettings.write({
    ...window.UsPortalSettings.read(),
    placeName: placeNameInput.value.trim(),
    lat,
    lon,
    city: data.city || "",
    state: data.state || "",
    timeZone: data.timeZone || "",
    label: pendingLabel,
    warmGrass: warmSelect.value || "Unspecified",
    coolGrass: coolSelect.value || "Unspecified",
    overseed,
  });

  editing = false;
  setStatus("");
  renderSettingsUi();
  window.dispatchEvent(new Event("us-portal-settings-saved"));
}

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await saveSettings();
  } catch (error) {
    showError(error instanceof Error ? error.message : "These settings could not be saved.");
    setStatus("");
  }
});

latInput?.addEventListener("input", () => {
  pendingLabel = "";
});
lonInput?.addEventListener("input", () => {
  pendingLabel = "";
});

locateButton?.addEventListener("click", () => {
  if (!navigator.geolocation) {
    showError("This browser cannot read a location.");
    return;
  }
  setStatus("Reading this device location…");
  navigator.geolocation.getCurrentPosition(
    (position) => {
      fillCoordinates(
        Number(position.coords.latitude.toFixed(4)),
        Number(position.coords.longitude.toFixed(4))
      );
      showError("");
      setStatus("Location set. Save settings to keep it.");
    },
    () => {
      showError("The location could not be read. Open Advanced settings to enter a place.");
      setStatus("");
    }
  );
});

advancedOpen?.addEventListener("click", openAdvanced);
advancedApply?.addEventListener("click", () => {
  const lat = readCoordinate(advancedLat?.value);
  const lon = readCoordinate(advancedLon?.value);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    if (advancedError) {
      advancedError.hidden = false;
      advancedError.textContent = "Enter a latitude and longitude.";
    }
    return;
  }
  fillCoordinates(lat, lon);
  showError("");
  setStatus("Location set. Save settings to keep it.");
  closeAdvanced();
});
advancedPanel?.addEventListener("click", (event) => {
  if (event.target.closest("[data-close-advanced]")) closeAdvanced();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && advancedPanel && !advancedPanel.hidden) closeAdvanced();
});

openButton?.addEventListener("click", () => {
  editing = true;
  showError("");
  setStatus("");
  renderSettingsUi();
  settingsSection?.scrollIntoView({ block: "nearest" });
  placeNameInput?.focus();
});

cancelButton?.addEventListener("click", () => {
  editing = false;
  showError("");
  setStatus("");
  renderSettingsUi();
});

devSave?.addEventListener("click", () => {
  const place = DEV_PLACES[devSelect.value];
  if (!place) {
    showError("Select a US test point.");
    return;
  }
  fillCoordinates(place.lat, place.lon, place.label);
  showError("");
  setStatus(`${place.label} filled. Save settings to keep it.`);
});

renderSettingsUi();
