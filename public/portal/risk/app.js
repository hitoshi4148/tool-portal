document.addEventListener("DOMContentLoaded", () => {
  const mapContainer = document.getElementById("risk-map");
  const mapStatus = document.getElementById("map-status");
  const settingsPanel = document.getElementById("facility-settings-panel");
  const settingsToggleBtn = document.getElementById("settings-toggle-btn");
  const facilityDialog = document.getElementById("facility-dialog");
  const facilityDialogClose = document.getElementById("facility-dialog-close");
  const facilityDialogBackdrop = document.getElementById("facility-dialog-backdrop");
  const outlookSection = document.getElementById("risk-outlook");
  const outlookTabs = document.getElementById("risk-outlook-tabs");
  const outlookChart = document.getElementById("risk-outlook-chart");

  let map = null;
  let markersLayer = null;
  let outlookResults = [];
  let selectedOutlookId = null;

  DiseaseRiskUI.init();
  DiseaseRiskUI.bindOutlookChart(outlookChart);

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const logicModal = document.getElementById("disease-logic-modal");
    if (logicModal && !logicModal.classList.contains("hidden")) {
      DiseaseRiskUI.closeDiseaseLogicModal();
      return;
    }
    if (facilityDialog && !facilityDialog.classList.contains("hidden")) {
      closeFacilityDialog();
    }
  });

  function openFacilityDialog() {
    if (!facilityDialog) return;
    FacilitySettings.prepareOpen();
    facilityDialog.classList.remove("hidden");
    const search = facilityDialog.querySelector("#courseSearch");
    if (search) search.focus();
  }

  function closeFacilityDialog() {
    if (!facilityDialog) return;
    facilityDialog.classList.add("hidden");
    settingsToggleBtn?.focus();
    window.setTimeout(() => refreshMapLayout(), 150);
  }

  settingsToggleBtn.addEventListener("click", () => {
    if (facilityDialog.classList.contains("hidden")) {
      openFacilityDialog();
    } else {
      closeFacilityDialog();
    }
  });
  facilityDialogClose?.addEventListener("click", closeFacilityDialog);
  facilityDialogBackdrop?.addEventListener("click", closeFacilityDialog);

  function updateFacilitySummary() {
    const saved = Facilities.loadFacilityItemsFromCookie();
    const portalFallback = saved.length === 0 && Facilities.usesPortalSettingsFallback();
    const unset = saved.length === 0 && !portalFallback;
    let text = "未設定";
    if (saved.length > 0) {
      text = saved.map((item) => item.name).join("、");
    } else if (portalFallback) {
      const portal = Facilities.loadPortalSettingsAsFacilityItem();
      text = `${portal.name}（ポータル設定）`;
    }
    document.querySelectorAll(".facility-summary").forEach((element) => {
      const inBar = Boolean(element.closest(".risk-facility-bar"));
      element.textContent = unset && inBar ? "施設は未設定です" : text;
    });
    document.querySelector(".risk-facility-bar")?.classList.toggle("risk-facility-bar--empty", unset);
    if (settingsToggleBtn) {
      settingsToggleBtn.textContent = unset ? "施設を設定" : "施設を変更";
    }
  }

  function setMapStatus(message, isError = false) {
    mapStatus.textContent = message;
    mapStatus.classList.toggle("map-status--error", isError);
    mapStatus.classList.remove("hidden");
  }

  function clearMapStatus() {
    mapStatus.classList.add("hidden");
  }

  function initMap() {
    map = L.map(mapContainer, {
      scrollWheelZoom: true,
      preferCanvas: true,
    }).setView([36.5, 138.0], 6);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 18,
    }).addTo(map);

    markersLayer = L.layerGroup().addTo(map);

    window.setTimeout(() => {
      map.invalidateSize(true);
    }, 0);
    window.setTimeout(() => {
      map.invalidateSize(true);
    }, 250);
  }

  function refreshMapLayout() {
    if (map) {
      map.invalidateSize(true);
    }
  }

  if (!mapContainer || typeof L === "undefined") {
    setMapStatus(
      typeof L === "undefined"
        ? "地図ライブラリの読み込みに失敗しました。ページを再読み込みしてください。"
        : "地図コンテナが見つかりません。",
      true
    );
  } else {
    initMap();
  }

  FacilitySettings.init({
    panel: settingsPanel,
    onUpdated: () => {
      updateFacilitySummary();
      loadMapData();
    },
    onCommitted: () => {
      closeFacilityDialog();
    },
  });

  updateFacilitySummary();
  loadMapData();

  function getRadiusFromRisk(maxRisk) {
    if (maxRisk === null || maxRisk === undefined || Number.isNaN(maxRisk)) {
      return 12.5;
    }
    return 12.5 + (maxRisk / 100) * 12.5;
  }

  function createDiseaseLabelIcon(diseaseName, riskValue, radius) {
    if (!diseaseName || riskValue === null) {
      return L.divIcon({ className: "disease-label-marker", html: "", iconSize: [0, 0] });
    }
    return L.divIcon({
      className: "disease-label-marker",
      html: `<div class="disease-label">${escapeHtml(diseaseName)} ${riskValue}%</div>`,
      iconSize: [120, 24],
      iconAnchor: [0, 12],
    });
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function hideOutlook() {
    outlookResults = [];
    selectedOutlookId = null;
    if (!outlookSection) return;
    outlookSection.hidden = true;
    outlookTabs.innerHTML = "";
    outlookChart.innerHTML = "";
  }

  function renderOutlook(facilityId, options = {}) {
    if (!outlookSection || outlookResults.length === 0) {
      hideOutlook();
      return;
    }

    const selected =
      outlookResults.find((item) => item.id === facilityId) || outlookResults[0];
    selectedOutlookId = selected.id;
    outlookSection.hidden = false;

    if (outlookResults.length > 1) {
      outlookTabs.innerHTML = outlookResults
        .map(
          (item) =>
            `<button type="button" class="risk-outlook-tab${
              item.id === selected.id ? " is-active" : ""
            }" role="tab" aria-selected="${item.id === selected.id}" data-facility-id="${escapeHtml(
              item.id
            )}">${escapeHtml(item.name)}</button>`
        )
        .join("");
    } else {
      outlookTabs.innerHTML = "";
    }

    outlookChart.innerHTML = `
      <p class="risk-outlook-place">${escapeHtml(selected.name)}</p>
      ${DiseaseRiskUI.buildOutlookChartHtml(selected.outlook)}
    `;

    if (options.scroll) {
      outlookSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  if (outlookTabs) {
    outlookTabs.addEventListener("click", (event) => {
      const tab = event.target.closest(".risk-outlook-tab");
      if (!tab) return;
      renderOutlook(tab.dataset.facilityId);
    });
  }

  async function loadMapData() {
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();
    hideOutlook();
    const facilities = Facilities.getForecastFacilities();

    if (facilities.length === 0) {
      setMapStatus("施設を設定すると、地図上に病害リスクが表示されます。");
      return;
    }

    setMapStatus("病害リスクを取得中…");

    try {
      const response = await fetch("/portal/api/risk-map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          facilities: facilities.map((f) => ({
            id: f.id,
            name: f.name,
            latitude: f.latitude,
            longitude: f.longitude,
          })),
        }),
      });

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || "病害リスクの取得に失敗しました");
      }

      const resultMap = new Map(
        (data.results || []).map((item) => [item.id, item])
      );

      const bounds = [];
      outlookResults = (data.results || []).filter(
        (item) => item.success && Array.isArray(item.outlook) && item.outlook.length > 0
      );

      facilities.forEach((facility) => {
        const result = resultMap.get(facility.id);
        if (!result || !result.success) {
          return;
        }

        const forecast = {
          tomorrow: result.tomorrow,
          dayAfterTomorrow: result.dayAfterTomorrow,
        };

        const maxRisk = DiseaseRiskUI.getMaxRiskFromForecast(forecast);
        const maxDisease = DiseaseRiskUI.getMaxRiskDiseaseFromForecast(forecast);
        const color = DiseaseRiskUI.getRiskColor(maxRisk);
        const radius = getRadiusFromRisk(maxRisk);

        const marker = L.circleMarker([facility.latitude, facility.longitude], {
          radius,
          fillColor: color,
          fillOpacity: 0.7,
          color: "#FFFFFF",
          weight: 3,
          opacity: 1,
        });

        marker.bindTooltip(facility.name, {
          permanent: true,
          direction: "top",
          offset: [0, -radius - 5],
          className: "facility-name-tooltip",
        });

        const popupContent = document.createElement("div");
        popupContent.innerHTML = DiseaseRiskUI.buildFacilityPopupHtml(
          facility.name,
          forecast
        );
        DiseaseRiskUI.bindLogicButtons(popupContent);

        marker.bindPopup(popupContent, {
          maxWidth: 420,
          minWidth: 280,
          className: "risk-map-popup",
        });
        marker.on("popupopen", () => {
          DiseaseRiskUI.animateRiskScores(popupContent);
        });

        marker.on("click", () => {
          renderOutlook(facility.id, { scroll: true });
        });

        marker.addTo(markersLayer);

        if (maxDisease.name && maxDisease.risk !== null) {
          L.marker([facility.latitude, facility.longitude], {
            icon: createDiseaseLabelIcon(maxDisease.name, maxDisease.risk, radius),
            interactive: false,
          }).addTo(markersLayer);
        }

        bounds.push([facility.latitude, facility.longitude]);
      });

      if (bounds.length === 1) {
        map.setView(bounds[0], 10);
      } else if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 10 });
      } else {
        setMapStatus("施設は見つかりましたが、リスクデータを地図に反映できませんでした。", true);
        refreshMapLayout();
        return;
      }

      clearMapStatus();
      refreshMapLayout();
      renderOutlook(selectedOutlookId);
    } catch (err) {
      setMapStatus(err.message || "データ取得に失敗しました", true);
    }
  }
});
