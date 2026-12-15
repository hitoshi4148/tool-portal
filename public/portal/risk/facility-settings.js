const FacilitySettings = (() => {
  const SEARCH_LIMIT = 30;
  let rows = [];
  let facilityItems = [];
  let modal = null;
  let onUpdated = null;
  let onCommitted = null;

  let facilityName = "";
  let latitude = "";
  let longitude = "";
  let showManualInput = false;
  let errorMessage = "";
  let searchQuery = "";
  let searchHits = [];

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function notifyParent() {
    facilityItems = Facilities.loadFacilityItemsFromCookie();
    const panel = document.getElementById("facility-settings-panel");
    if (panel) render(panel);
    if (onUpdated) onUpdated();
  }

  function commitAndClose() {
    notifyParent();
    if (onCommitted) onCommitted();
  }

  function renderFacilityList() {
    const displayItems = Facilities.getDisplayFacilityItems();
    if (displayItems.length === 0) {
      return '<p class="facility-muted">施設が登録されていません。</p>';
    }
    return `<ul class="settings-facility-list">${displayItems
      .map(
        (item) => `<li class="settings-facility-item">
        <span>${escapeHtml(item.name)}</span>
        ${item.fromPortalSettings ? "" : `<button type="button" class="settings-remove-btn" data-remove-id="${escapeHtml(item.id)}">削除</button>`}
      </li>`
      )
      .join("")}</ul>`;
  }

  function searchRank(row, query) {
    const name = row.name.toLowerCase();
    const region2 = row.region2.toLowerCase();
    const region1 = row.region1.toLowerCase();
    if (name.startsWith(query)) return 0;
    if (name.includes(query)) return 1;
    if (region2 === query || region2.startsWith(query)) return 2;
    if (region2.includes(query)) return 3;
    if (region1 === query || region1.startsWith(query)) return 4;
    if (region1.includes(query)) return 5;
    return -1;
  }

  function collectSearchHits() {
    const query = searchQuery.trim().toLowerCase();
    searchHits = [];
    if (!query || rows.length === 0) {
      return false;
    }
    const ranked = [];
    rows.forEach((row, index) => {
      const rank = searchRank(row, query);
      if (rank >= 0) ranked.push({ row, rank, index });
    });
    ranked.sort((a, b) => a.rank - b.rank || a.index - b.index);
    const hasAreaOrName = ranked.some((item) => item.rank <= 3);
    const relevant = ranked.filter((item) => !hasAreaOrName || item.rank <= 4);
    searchHits = relevant.slice(0, SEARCH_LIMIT).map((item) => item.row);
    return relevant.length > SEARCH_LIMIT;
  }

  function renderSearchResults() {
    const query = searchQuery.trim();
    if (!query) return "";
    if (rows.length === 0 && !errorMessage) {
      return '<p class="facility-muted">コース一覧を読み込んでいます。</p>';
    }
    const truncated = collectSearchHits();
    if (searchHits.length === 0) {
      return '<p class="facility-muted">該当するコースがありません。</p>';
    }
    const items = searchHits
      .map(
        (row, index) => `<li><button type="button" class="facility-search-item" data-search-index="${index}">
          <span class="facility-search-name">${escapeHtml(row.name)}</span>
          <span class="facility-muted">${escapeHtml(row.region2)}・${escapeHtml(row.region1)}</span>
        </button></li>`
      )
      .join("");
    const note = truncated
      ? `<p class="facility-muted">関連の高い${SEARCH_LIMIT}件です。名前をもう少し入れてください。</p>`
      : "";
    return `<ul class="facility-search-results">${items}</ul>${note}`;
  }

  function renderModal() {
    if (!modal) return "";
    const title =
      modal.replaceMode === "manual"
        ? "登録上限のため、削除する施設を1つ選んでください"
        : "リストから追加するには、削除する施設を1つ選んでください";
    return `<div class="settings-modal-backdrop" id="facilityReplaceModal" role="dialog" aria-modal="true">
      <div class="settings-modal-panel">
        <h4>${title}</h4>
        <p class="facility-muted">追加: <strong>${escapeHtml(modal.newItem.name)}</strong></p>
        <ul class="settings-replace-list">${modal.current
          .map(
            (item) => `<li><button type="button" class="settings-replace-btn" data-replace-id="${escapeHtml(item.id)}" data-replace-mode="${modal.replaceMode ? "manual" : "csv"}">
              削除して入れ替え: ${escapeHtml(item.name)}
            </button></li>`
          )
          .join("")}</ul>
        <button type="button" class="settings-cancel-btn" id="facilityModalCancel">キャンセル</button>
      </div>
    </div>`;
  }

  function render(panel) {
    const savedCount = Facilities.loadFacilityItemsFromCookie().length;
    const portalNote = Facilities.usesPortalSettingsFallback()
      ? '<p class="facility-note">ポータルの施設を初期表示に使っています。保存するとこのページ専用の施設になります。</p>'
      : "";
    const clearButton =
      savedCount > 0
        ? '<button type="button" class="facility-text-btn" id="clearAllFacilitiesBtn">すべてクリア</button>'
        : "";

    panel.innerHTML = `<div class="facility-settings">
      ${portalNote}
      <div class="facility-list-head">
        <h3>予報している施設</h3>
        ${clearButton}
      </div>
      ${renderFacilityList()}
      <label class="settings-label" for="courseSearch">コースを探す</label>
      <input type="search" id="courseSearch" class="settings-input facility-search" value="${escapeHtml(searchQuery)}" placeholder="コース名を入力" autocomplete="off">
      <div id="courseSearchResults">${renderSearchResults()}</div>
      <button type="button" class="facility-text-btn" id="showManualInputBtn">座標で指定</button>
      <div id="manualLatLonFields" class="${showManualInput ? "" : "hidden"}">
        <label class="settings-label" for="manualFacilityName">施設名</label>
        <input type="text" id="manualFacilityName" class="settings-input" value="${escapeHtml(facilityName)}" placeholder="例: 〇〇ゴルフクラブ">
        <div class="settings-latlon-grid">
          <div><label class="settings-label" for="manualLatitude">緯度</label><input type="number" id="manualLatitude" class="settings-input" step="any" value="${escapeHtml(latitude)}"></div>
          <div><label class="settings-label" for="manualLongitude">経度</label><input type="number" id="manualLongitude" class="settings-input" step="any" value="${escapeHtml(longitude)}"></div>
        </div>
        <button type="button" class="facility-save-btn" id="saveManualFacilityBtn">保存</button>
        <button type="button" class="facility-text-btn" id="getLocationBtn">現在地を使う</button>
      </div>
      ${errorMessage ? `<div class="settings-error">${escapeHtml(errorMessage)}</div>` : ""}
      ${renderModal()}
    </div>`;

    bindEvents(panel);
  }

  function bindSearchClicks(panel) {
    panel.querySelectorAll(".facility-search-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const row = searchHits[Number(btn.dataset.searchIndex)];
        if (!row) return;
        const result = tryAddCsvRow(row);
        if (result === "added") {
          searchQuery = "";
          commitAndClose();
          return;
        }
        render(panel);
      });
    });
  }

  function bindEvents(panel) {
    panel.querySelector("#courseSearch")?.addEventListener("input", (event) => {
      searchQuery = event.target.value;
      const box = panel.querySelector("#courseSearchResults");
      if (box) box.innerHTML = renderSearchResults();
      bindSearchClicks(panel);
    });
    bindSearchClicks(panel);

    panel.querySelector("#showManualInputBtn")?.addEventListener("click", () => {
      showManualInput = !showManualInput;
      render(panel);
      if (showManualInput) panel.querySelector("#manualFacilityName")?.focus();
    });
    panel.querySelector("#getLocationBtn")?.addEventListener("click", getCurrentLocation);
    panel.querySelector("#saveManualFacilityBtn")?.addEventListener("click", handleSaveManual);
    panel.querySelector("#clearAllFacilitiesBtn")?.addEventListener("click", handleClearAll);
    panel.querySelector("#manualFacilityName")?.addEventListener("input", (event) => {
      facilityName = event.target.value;
    });
    panel.querySelector("#manualLatitude")?.addEventListener("input", (event) => {
      latitude = event.target.value;
    });
    panel.querySelector("#manualLongitude")?.addEventListener("input", (event) => {
      longitude = event.target.value;
    });

    panel.querySelectorAll(".settings-remove-btn").forEach((btn) => {
      btn.addEventListener("click", () => removeFacility(btn.dataset.removeId));
    });

    panel.querySelector("#facilityModalCancel")?.addEventListener("click", () => {
      modal = null;
      render(panel);
    });

    panel.querySelectorAll(".settings-replace-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.replaceMode === "manual") {
          confirmReplaceManual(btn.dataset.replaceId);
        } else {
          confirmReplace(btn.dataset.replaceId);
        }
      });
    });
  }

  function tryAddCsvRow(row) {
    const current = Facilities.loadFacilityItemsFromCookie();
    const csvCount = current.filter((item) => item.source === "csv").length;
    const total = current.length;
    const newItem = {
      source: "csv",
      id: Facilities.makeCsvFacilityId(row.region1, row.region2, row.name),
      region1: row.region1,
      region2: row.region2,
      name: row.name,
      latitude: row.latitude,
      longitude: row.longitude,
    };

    if (current.some((item) => item.id === newItem.id)) {
      errorMessage = "この施設はすでに追加されています。";
      return "error";
    }

    if (csvCount < Facilities.MAX_CSV_FACILITIES && total < Facilities.MAX_TOTAL_FACILITIES) {
      Facilities.saveFacilityItemsToCookie([...current, newItem]);
      errorMessage = "";
      return "added";
    }

    modal = { newItem, current };
    errorMessage = "";
    return "replace";
  }

  function confirmReplace(removeId) {
    if (!modal) return;
    const filtered = modal.current.filter((item) => item.id !== removeId);
    Facilities.saveFacilityItemsToCookie([...filtered, modal.newItem]);
    modal = null;
    searchQuery = "";
    commitAndClose();
  }

  function confirmReplaceManual(removeId) {
    if (!modal) return;
    const filtered = modal.current.filter((item) => item.id !== removeId);
    Facilities.saveFacilityItemsToCookie([...filtered, modal.newItem]);
    modal = null;
    commitAndClose();
  }

  function removeFacility(id) {
    const current = Facilities.loadFacilityItemsFromCookie();
    Facilities.saveFacilityItemsToCookie(current.filter((item) => item.id !== id));
    if (String(id).startsWith("manual:")) {
      facilityName = "";
      latitude = "";
      longitude = "";
    }
    notifyParent();
  }

  function getCurrentLocation() {
    errorMessage = "";
    const panel = document.getElementById("facility-settings-panel");
    if (!navigator.geolocation) {
      errorMessage = "お使いのブラウザは位置情報に対応していません。";
      showManualInput = true;
      if (panel) render(panel);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        latitude = position.coords.latitude.toFixed(6);
        longitude = position.coords.longitude.toFixed(6);
        showManualInput = true;
        if (panel) render(panel);
      },
      () => {
        showManualInput = true;
        errorMessage = "位置情報が取得できませんでした。緯度と経度を入力してください。";
        if (panel) render(panel);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function handleSaveManual() {
    errorMessage = "";
    const panel = document.getElementById("facility-settings-panel");
    facilityName = panel?.querySelector("#manualFacilityName")?.value?.trim() ?? facilityName;
    latitude = panel?.querySelector("#manualLatitude")?.value ?? latitude;
    longitude = panel?.querySelector("#manualLongitude")?.value ?? longitude;

    if (!facilityName) {
      errorMessage = "施設名を入力してください。";
      if (panel) render(panel);
      return;
    }
    if (!latitude || !longitude) {
      errorMessage = "緯度・経度を入力するか、現在地を使ってください。";
      if (panel) render(panel);
      return;
    }
    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      errorMessage = "緯度・経度は数値で入力してください。";
      if (panel) render(panel);
      return;
    }

    const manualItem = {
      source: "manual",
      id: "manual:1",
      name: facilityName,
      latitude: lat,
      longitude: lng,
    };

    const current = Facilities.loadFacilityItemsFromCookie();
    const withoutManual = current.filter((item) => item.source !== "manual");
    const hasManual = current.some((item) => item.source === "manual");

    if (hasManual || withoutManual.length < Facilities.MAX_TOTAL_FACILITIES) {
      Facilities.saveFacilityItemsToCookie([...withoutManual, manualItem]);
      commitAndClose();
      return;
    }

    modal = { newItem: manualItem, current, replaceMode: "manual" };
    if (panel) render(panel);
  }

  function handleClearAll() {
    Facilities.clearAllFacilitiesCookie();
    facilityName = "";
    latitude = "";
    longitude = "";
    errorMessage = "";
    modal = null;
    notifyParent();
  }

  function prepareOpen() {
    searchQuery = "";
    errorMessage = "";
    showManualInput = false;
    modal = null;
    const panel = document.getElementById("facility-settings-panel");
    if (panel) render(panel);
  }

  async function init(options) {
    onUpdated = options.onUpdated;
    onCommitted = options.onCommitted || null;
    facilityItems = Facilities.loadFacilityItemsFromCookie();
    const manual = Facilities.getManualFacilityFromCookie();
    if (manual) {
      facilityName = manual.name;
      latitude = String(manual.latitude);
      longitude = String(manual.longitude);
    } else {
      const portal = Facilities.loadPortalSettingsAsFacilityItem();
      if (portal) {
        facilityName = portal.name === "ポータル設定の施設" ? "" : portal.name;
        latitude = String(portal.latitude);
        longitude = String(portal.longitude);
      }
    }

    render(options.panel);

    try {
      const res = await fetch("data/golfCourse20260525.csv");
      if (!res.ok) throw new Error(`コース一覧の取得に失敗しました (${res.status})`);
      const text = await res.text();
      rows = GolfCourseCsv.parseGolfCourseCsv(text);
    } catch (error) {
      errorMessage = error.message || "コース一覧の読み込みに失敗しました";
    }

    render(options.panel);
  }

  return { init, prepareOpen };
})();
