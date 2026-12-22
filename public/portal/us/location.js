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

function fillCoordinates(lat, lon, label = "") {
  if (latInput) latInput.value = String(lat);
  if (lonInput) lonInput.value = String(lon);
  pendingLabel = label;
}

async function saveSettings() {
  const lat = Number(latInput.value);
  const lon = Number(lonInput.value);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    showError("Enter a latitude and longitude.");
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
      setStatus("Location filled. Save settings to keep it.");
    },
    () => {
      showError("The location could not be read.");
      setStatus("");
    }
  );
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
