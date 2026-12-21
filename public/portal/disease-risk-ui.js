const DiseaseRiskUI = (() => {
  function getJstDateParts(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const get = (type) => Number(parts.find((p) => p.type === type).value);
    return { year: get("year"), month: get("month"), day: get("day") };
  }

  function formatDiseaseTargetLabel(daysFromToday, hour = 6) {
    const { year, month, day } = getJstDateParts();
    const target = new Date(Date.UTC(year, month - 1, day));
    target.setUTCDate(target.getUTCDate() + daysFromToday);
    const m = target.getUTCMonth() + 1;
    const d = target.getUTCDate();
    return `${m}/${d} ${hour}:00`;
  }

  function getRiskColor(risk) {
    if (risk === null || risk === undefined || Number.isNaN(risk)) {
      return "#808080";
    }
    if (risk < 20) return "#3B82F6";
    if (risk < 40) return "#10B981";
    if (risk < 60) return "#FBBF24";
    if (risk < 80) return "#F97316";
    return "#EF4444";
  }

  const DISEASE_ITEMS = [
    { key: "dollarSpot", name: "ダラースポット" },
    { key: "brownPatch", name: "ブラウンパッチ" },
    { key: "pythium", name: "ピシウム" },
    { key: "anthracnose", name: "炭疽病" },
    { key: "largePatch", name: "ラージパッチ" },
  ];

  /** Map portal risk keys → diagnosis AI class / disease_info.json keys */
  const RISK_TO_DIAGNOSIS_CLASS = {
    dollarSpot: "dollar_spot",
    brownPatch: "brown_patch",
    pythium: "pythium",
    anthracnose: "anthracnose_decline",
    largePatch: "large_patch",
  };

  const RISK_TO_RAC_TARGET = {
    dollarSpot: "ダラースポット",
    brownPatch: "ブラウンパッチ",
    pythium: "ピシウム",
    anthracnose: "炭疽病",
    largePatch: "ラージパッチ",
  };

  let diseaseInfoByClass = null;
  let diseaseInfoLoadPromise = null;

  const DISEASE_LOGIC = {
    dollarSpot: {
      title: "ダラースポット",
      subtitle: "Dollar Spot",
      description:
        "日次の気温・湿度の5日移動平均で評価します。NASA POWER の欠損（-999）は除外し、直近が欠けている場合は有効日が5日そろうまで最大18日程度遡ります（不足時は「?」）。",
      formula: "移動平均(5日) = Σ(気温・湿度) / 5",
      conditions: [
        "気温: 15-30℃でリスク上昇",
        "湿度: 60%以上でリスク上昇",
        "気温30℃以上で減衰",
        "リスク = 気温リスク(50%) + 湿度リスク(50%)",
        "データ: NASA日次（欠損除外）＋必要に応じてMET予報の日集計",
      ],
      calculationHtml: `<div class="disease-logic-calc-block">
      <div>気温リスク:</div>
      <div>15-25℃: 線形上昇 (0→50%)</div>
      <div>25-30℃: 線形減少 (50%→0%)</div>
      <div class="disease-logic-calc-gap">湿度リスク:</div>
      <div>60-100%: 線形上昇 (0→50%)</div>
      <div class="disease-logic-calc-gap">減衰係数:</div>
      <div>30℃超: (40-気温)/10倍</div>
    </div>`,
    },
    brownPatch: {
      title: "ブラウンパッチ",
      subtitle: "Brown Patch",
      description:
        "時間別の気温・湿度による夜間条件評価です。時刻は日本時間（JST）。NASA POWER は UTC 取得後に JST へ換算し、欠損（-999）は除外。予報側は MET Norway を併用します。",
      formula: "リスク比 = 該当時間数 / 夜間総時間数",
      conditions: [
        "評価時間: JST 20:00–翌6:00",
        "METの6時間間隔は、その時刻から続く夜間の時間として数える",
        "条件: 気温≥20℃ かつ 湿度≥90%",
        "リスク = 該当時間の割合×2",
        "50%以上で最大リスク",
      ],
      calculationHtml: `<div class="disease-logic-calc-block">
      <div>夜間時間を抽出（JST）</div>
      <div>条件該当時間をカウント</div>
      <div class="disease-logic-calc-gap">リスク計算:</div>
      <div>割合 = 該当/夜間総数</div>
      <div>リスク% = 割合×100 ×2</div>
      <div class="disease-logic-calc-gap">上限: 100%</div>
    </div>`,
    },
    pythium: {
      title: "ピシウム",
      subtitle: "Pythium",
      description:
        "直近7日分の有効な日次データで条件該当日数を数え、指数関数で評価します。NASA 欠損は除外し、遅延時は取得期間を延ばして有効日を確保します。",
      formula: "リスク = 100 × (1 - e^(-0.3×日数))",
      conditions: [
        "評価期間: 直近7日（有効日）",
        "条件: 気温≥25℃ かつ 湿度≥85%",
        "該当日数を指数関数で評価",
        "7日間で最大リスク",
      ],
      calculationHtml: `<div class="disease-logic-calc-block">
      <div>条件該当日数をカウント</div>
      <div class="disease-logic-calc-gap">指数関数:</div>
      <div>risk = 100×(1-e^(-0.3×days))</div>
      <div class="disease-logic-calc-gap">例:</div>
      <div>1日: ~26%</div>
      <div>3日: ~59%</div>
      <div>7日: ~88%</div>
    </div>`,
    },
    anthracnose: {
      title: "炭疽病",
      subtitle: "Anthracnose",
      description:
        "日次データによる気温・高温継続評価です。NASA 欠損は除外し、遅延時は最大18日程度遡って直近10日分の有効日を集めます。",
      formula: "リスク = 気温リスク + 高温継続リスク + 湿度補助",
      conditions: [
        "評価期間: 直近10日（有効日）",
        "気温: 15-30℃でリスク上昇",
        "高温: 25℃超が5日以上継続で高リスク",
        "湿度: 70%以上で補助",
      ],
      calculationHtml: `<div class="disease-logic-calc-block">
      <div>1. 気温リスク:</div>
      <div>15-25℃: 線形 (0→10点/日)</div>
      <div>25-30℃: 線形 (10→0点/日)</div>
      <div class="disease-logic-calc-gap">2. 高温継続:</div>
      <div>5日以上: +(日数-5)×10点</div>
      <div class="disease-logic-calc-gap">3. 湿度補助:</div>
      <div>70%以上: +(湿度-70)/3%</div>
    </div>`,
    },
    largePatch: {
      title: "ラージパッチ",
      subtitle: "Large Patch",
      description:
        "直近8–10日分の有効な日次気温の積算で評価します。NASA 欠損は除外し、遅延時は取得期間を延ばして有効日を確保します。",
      formula: "リスク = Σ(日リスク) / (評価日数×10) × 100",
      conditions: [
        "評価期間: 直近8-10日（有効日）",
        "気温: 10-20℃でリスク上昇",
        "リセット: 25℃超 または 8℃未満",
        "積算値で評価",
      ],
      calculationHtml: `<div class="disease-logic-calc-block">
      <div>日リスク計算:</div>
      <div>10-15℃: 線形 (0→10点)</div>
      <div>15-20℃: 線形 (10→0点)</div>
      <div class="disease-logic-calc-gap">リセット条件:</div>
      <div>25℃超 または 8℃未満</div>
      <div class="disease-logic-calc-gap">リスク =</div>
      <div>積算値 / (日数×10) ×100%</div>
    </div>`,
    },
  };

  function logicColorChip(hex) {
    return `<span class="logic-color-chip" style="background:${hex}" aria-hidden="true"></span>`;
  }

  function buildDiseaseLogicHtml(key) {
    const logic = DISEASE_LOGIC[key];
    if (!logic) return "";

    const conditionsHtml = logic.conditions.map((condition) => `<li>${condition}</li>`).join("");

    return `<article class="disease-logic-content">
    <p class="disease-logic-subtitle">${logic.subtitle}</p>
    <p class="disease-logic-description">${logic.description}</p>
    <div class="disease-logic-formula">${logic.formula}</div>
    <section class="disease-logic-section">
      <h3>条件</h3>
      <ul class="disease-logic-list">${conditionsHtml}</ul>
    </section>
    <section class="disease-logic-section disease-logic-calculation">
      <h3>計算式</h3>
      ${logic.calculationHtml}
    </section>
    <p class="disease-logic-note">※ リスク値は0–100%に正規化し、セル色は 0–19%${logicColorChip("#3B82F6")}青、20–39%${logicColorChip("#10B981")}緑、40–59%${logicColorChip("#FBBF24")}黄、60–79%${logicColorChip("#F97316")}橙、80–100%${logicColorChip("#EF4444")}赤 です</p>
    <p class="disease-logic-note">※ 評価は日本時間（JST）。NASA POWER の欠損（-999）は除外します</p>
    <p class="disease-logic-note">※ 有効日が足りない場合は${logicColorChip("#808080")}グレーの「?」表示になります</p>
  </article>`;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function ensureDiseaseInfoLoaded() {
    if (diseaseInfoByClass) {
      return Promise.resolve(diseaseInfoByClass);
    }
    if (diseaseInfoLoadPromise) {
      return diseaseInfoLoadPromise;
    }
    diseaseInfoLoadPromise = fetch("/portal/diagnosis/disease_info.json")
      .then((response) => {
        if (!response.ok) {
          throw new Error("disease_info.json の取得に失敗しました");
        }
        return response.json();
      })
      .then((data) => {
        diseaseInfoByClass = data;
        return data;
      })
      .catch((error) => {
        diseaseInfoLoadPromise = null;
        throw error;
      });
    return diseaseInfoLoadPromise;
  }

  function getModalPanel() {
    return document.querySelector("#disease-logic-modal .modal-panel");
  }

  function openDiseaseModalShell(title, bodyHtml, withImageLayout) {
    const modal = document.getElementById("disease-logic-modal");
    const titleEl = document.getElementById("disease-logic-title");
    const bodyEl = document.getElementById("disease-logic-body");
    const panel = getModalPanel();
    if (!modal || !titleEl || !bodyEl) return;

    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    if (panel) {
      panel.classList.toggle("disease-logic-panel--info", Boolean(withImageLayout));
    }
    modal.classList.remove("hidden");
    document.body.classList.add("modal-open");
  }

  function buildDiseaseInfoHtml(key, info, className) {
    const item = DISEASE_ITEMS.find((entry) => entry.key === key);
    const title = info?.name || item?.name || key;
    const imagePath = `/portal/diagnosis/images/${className}.jpg`;
    const racTarget = RISK_TO_RAC_TARGET[key] || title;
    const racUrl = `/portal/rac/?target=${encodeURIComponent(racTarget)}`;

    return `<article class="disease-logic-content disease-info-content">
      <p class="disease-logic-subtitle">病害画像診断AIの参考情報</p>
      <div class="disease-info-layout">
        <div class="disease-info-media">
          <img
            class="disease-info-image"
            src="${escapeHtml(imagePath)}"
            alt="${escapeHtml(title)}のサンプル画像"
            width="320"
            height="240"
            loading="lazy"
            onerror="this.style.display='none'; this.nextElementSibling.hidden=false;"
          >
          <p class="disease-info-image-missing" hidden>サンプル画像は現在準備中です</p>
        </div>
        <div class="disease-info-text">
          <section class="disease-logic-section">
            <h3>症状</h3>
            <p>${escapeHtml(info?.symptom || "情報を準備中です。")}</p>
          </section>
          <section class="disease-logic-section">
            <h3>防除のポイント</h3>
            <p>${escapeHtml(info?.management || "情報を準備中です。")}</p>
          </section>
          <section class="disease-logic-section">
            <h3>推奨薬剤系統</h3>
            <p>${escapeHtml(info?.fungicide || "情報を準備中です。")}</p>
          </section>
          <section class="disease-logic-section">
            <h3>発生しやすい条件</h3>
            <p>${escapeHtml(
              [info?.turf_type, info?.season, info?.conditions]
                .filter(Boolean)
                .join(" ／ ") || "情報を準備中です。"
            )}</p>
          </section>
          <p class="disease-info-links">
            <a class="disease-info-link" href="${escapeHtml(racUrl)}">この病害の防除農薬をみる</a>
            <a class="disease-info-link" href="/portal/diagnosis/">病害画像診断AIを開く</a>
          </p>
        </div>
      </div>
      <p class="disease-logic-note">※ 内容は病害画像診断AI（/portal/diagnosis/）と同じ参考情報です</p>
    </article>`;
  }

  async function openDiseaseInfoModal(key) {
    const className = RISK_TO_DIAGNOSIS_CLASS[key];
    const item = DISEASE_ITEMS.find((entry) => entry.key === key);
    if (!className || !item) return;

    openDiseaseModalShell(
      `${item.name} — 症状・防除`,
      `<p class="disease-logic-note">読み込み中…</p>`,
      true
    );

    try {
      const infoMap = await ensureDiseaseInfoLoaded();
      const info = infoMap[className] ?? {};
      openDiseaseModalShell(
        `${item.name} — 症状・防除`,
        buildDiseaseInfoHtml(key, info, className),
        true
      );
    } catch {
      openDiseaseModalShell(
        `${item.name} — 症状・防除`,
        `<p class="disease-logic-note">病害情報を読み込めませんでした。再読み込みしてください。</p>`,
        true
      );
    }
  }

  function openDiseaseLogicModal(key) {
    const logic = DISEASE_LOGIC[key];
    if (!logic) return;

    openDiseaseModalShell(
      `${logic.title} — 判定ロジック`,
      buildDiseaseLogicHtml(key),
      false
    );
  }

  function closeDiseaseLogicModal() {
    const modal = document.getElementById("disease-logic-modal");
    if (!modal) return;
    modal.classList.add("hidden");
    document.body.classList.remove("modal-open");
    const panel = getModalPanel();
    if (panel) {
      panel.classList.remove("disease-logic-panel--info");
    }
  }

  const riskScoreAnimations = new WeakMap();

  function buildRiskValueHtml(risk) {
    const riskValue =
      risk !== null && risk !== undefined && !Number.isNaN(risk) ? Math.round(risk) : null;
    if (riskValue === null) {
      return `<div class="disease-risk-item-value" style="background-color: ${getRiskColor(risk)}">?</div>`;
    }
    return `<div class="disease-risk-item-value is-calculating" data-score="${riskValue}">0%</div>`;
  }

  function paintRiskScore(cell, score) {
    cell.style.backgroundColor = getRiskColor(score);
    cell.textContent = `${score}%`;
  }

  function stopRiskScoreAnimation(container) {
    const state = riskScoreAnimations.get(container);
    if (!state) return;
    window.clearInterval(state.spin);
    state.timers.forEach((timer) => window.clearTimeout(timer));
    riskScoreAnimations.delete(container);
  }

  function settleRiskScore(cell) {
    paintRiskScore(cell, Number(cell.dataset.score));
    cell.classList.remove("is-calculating");
    cell.dataset.settled = "1";
  }

  function animateRiskScores(container) {
    if (!container) return;
    stopRiskScoreAnimation(container);
    const rows = [...container.querySelectorAll(".disease-risk-item")];
    const cells = rows.flatMap((row) => [...row.querySelectorAll(".disease-risk-item-value[data-score]")]);
    if (cells.length === 0) return;

    cells.forEach((cell) => {
      delete cell.dataset.settled;
      cell.classList.add("is-calculating");
    });

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      cells.forEach(settleRiskScore);
      container.removeAttribute("aria-busy");
      return;
    }

    container.setAttribute("aria-busy", "true");
    const spin = () => {
      for (const cell of cells) {
        if (cell.dataset.settled === "1") continue;
        paintRiskScore(cell, Math.floor(Math.random() * 101));
      }
    };
    spin();
    const state = { spin: window.setInterval(spin, 55), timers: [] };
    riskScoreAnimations.set(container, state);

    rows.forEach((row, rowIndex) => {
      const timer = window.setTimeout(() => {
        row.querySelectorAll(".disease-risk-item-value[data-score]").forEach(settleRiskScore);
        if (rowIndex === rows.length - 1) {
          stopRiskScoreAnimation(container);
          container.removeAttribute("aria-busy");
        }
      }, 780 + rowIndex * 260);
      state.timers.push(timer);
    });
  }

  function buildCombinedDiseaseRiskPanelHtml(
    title,
    footerLabel,
    firstLabel,
    secondLabel,
    firstRisks,
    secondRisks,
    showRegionLink = false
  ) {
    const titleHtml = showRegionLink
      ? `<div class="disease-risk-title-row">
      <h3 class="disease-risk-title">${title}</h3>
      <a href="/portal/risk/" class="weather-more-link disease-risk-more-link" title="病害リスク予報">他地域を見る</a>
    </div>`
      : `<h3 class="disease-risk-title">${title}</h3>`;

    let html = `<div class="disease-risk-panel disease-risk-panel--combined">
    ${titleHtml}
    <div class="disease-risk-table">
      <div class="disease-risk-table-header">
        <div class="disease-risk-table-name"></div>
        <div class="disease-risk-table-col">${firstLabel}</div>
        <div class="disease-risk-table-col">${secondLabel}</div>
      </div>
      <div class="disease-risk-list">`;

    DISEASE_ITEMS.forEach(({ key, name }) => {
      html += `<div class="disease-risk-item">
      <div class="disease-risk-item-name">
        <span class="disease-risk-item-label">${name}</span>
        <button type="button" class="disease-info-btn" data-disease-info-key="${key}">症状・防除</button>
        <button type="button" class="disease-logic-btn" data-disease-key="${key}">判定ロジック</button>
      </div>
      <div class="disease-risk-item-values">
        ${buildRiskValueHtml(firstRisks[key])}
        ${buildRiskValueHtml(secondRisks[key])}
      </div>
    </div>`;
    });

    html += `</div>
    </div>
    <p class="disease-risk-footer">${footerLabel}</p>
  </div>`;

    return html;
  }

  function buildForecastPanelHtml(forecast, options = {}) {
    const title = options.title ?? "病害リスク予測";
    const tomorrowLabel = formatDiseaseTargetLabel(1);
    const dayAfterTomorrowLabel = formatDiseaseTargetLabel(2);
    const footerLabel =
      options.footerLabel ??
      `予測時刻: ${tomorrowLabel} / ${dayAfterTomorrowLabel} 時点`;

    return buildCombinedDiseaseRiskPanelHtml(
      title,
      footerLabel,
      tomorrowLabel,
      dayAfterTomorrowLabel,
      forecast.tomorrow,
      forecast.dayAfterTomorrow,
      options.showRegionLink === true
    );
  }

  function renderDiseaseRiskPanels(container, forecast, options = {}) {
    if (!container) return;
    container.innerHTML = buildForecastPanelHtml(forecast, options);
    animateRiskScores(container);
  }

  function getRiskValues(risks) {
    if (!risks) return [];
    return Object.values(risks).filter((v) => v !== null && v !== undefined && !Number.isNaN(v));
  }

  function getMaxRisk(risks) {
    const values = getRiskValues(risks);
    return values.length > 0 ? Math.max(...values) : null;
  }

  function getMaxRiskFromForecast(forecast) {
    const tomorrowMax = getMaxRisk(forecast?.tomorrow);
    const dayAfterMax = getMaxRisk(forecast?.dayAfterTomorrow);
    const values = [tomorrowMax, dayAfterMax].filter((v) => v !== null);
    return values.length > 0 ? Math.max(...values) : null;
  }

  function getMaxRiskDiseaseFromForecast(forecast) {
    let maxRisk = null;
    let maxKey = null;

    for (const dayKey of ["tomorrow", "dayAfterTomorrow"]) {
      const risks = forecast?.[dayKey];
      if (!risks) continue;
      for (const { key, name } of DISEASE_ITEMS) {
        const value = risks[key];
        if (value !== null && value !== undefined && !Number.isNaN(value)) {
          if (maxRisk === null || value > maxRisk) {
            maxRisk = value;
            maxKey = name;
          }
        }
      }
    }

    return {
      name: maxKey,
      risk: maxRisk !== null ? Math.round(maxRisk) : null,
    };
  }

  function buildFacilityPopupHtml(facilityName, forecast) {
    const escapedName = String(facilityName)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    return `<div class="risk-popup">
      <h3 class="risk-popup-title">${escapedName}</h3>
      ${buildForecastPanelHtml(forecast)}
    </div>`;
  }

  function bindLogicButtons(container) {
    if (!container || container.dataset.logicBound === "true") return;
    container.dataset.logicBound = "true";
    container.addEventListener("click", (event) => {
      const infoButton = event.target.closest(".disease-info-btn");
      if (infoButton) {
        openDiseaseInfoModal(infoButton.dataset.diseaseInfoKey);
        return;
      }
      const logicButton = event.target.closest(".disease-logic-btn");
      if (!logicButton) return;
      openDiseaseLogicModal(logicButton.dataset.diseaseKey);
    });
  }

  const OUTLOOK_LINE_COLORS = {
    dollarSpot: "#1d6a4f",
    brownPatch: "#1e3a8a",
    pythium: "#c2410c",
    anthracnose: "#6b4c9a",
    largePatch: "#0f766e",
  };

  const OUTLOOK_BANDS = [
    { from: 0, max: 20, name: "低い", bar: "#3B82F6" },
    { from: 20, max: 40, name: "やや高", bar: "#10B981" },
    { from: 40, max: 60, name: "高め", bar: "#FBBF24" },
    { from: 60, max: 80, name: "高い", bar: "#F97316" },
    { from: 80, max: 101, name: "非常に高", bar: "#EF4444" },
  ];

  const OUTLOOK_WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

  function escapeOutlookHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function outlookBand(score) {
    return OUTLOOK_BANDS.find((band) => score < band.max) || null;
  }

  function outlookAxisLabel(dateStr) {
    const [year, month, day] = String(dateStr).split("-").map(Number);
    if (!year || !month || !day) return String(dateStr);
    const weekday = OUTLOOK_WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
    return `${month}/${day}(${weekday})`;
  }

  function buildOutlookChartHtml(outlook) {
    const points = Array.isArray(outlook) ? outlook : [];
    const hasScore = points.some((point) =>
      DISEASE_ITEMS.some((item) => point.risks && point.risks[item.key] != null)
    );
    if (!hasScore) {
      return `<p class="risk-outlook-empty">リスクの変化を計算できませんでした。</p>`;
    }

    const series = DISEASE_ITEMS.map((item) => ({
      name: item.name,
      color: OUTLOOK_LINE_COLORS[item.key] || "#1d6a4f",
      points: points.map((point, index) => {
        const score = point.risks ? point.risks[item.key] : null;
        return { index, score: score == null || Number.isNaN(Number(score)) ? null : Number(score) };
      }),
    }));
    const count = Math.max(points.length, 1);
    const width = Math.max(640, count * 88);
    const height = 220;
    const left = 36;
    const right = 14;
    const top = 16;
    const bottom = 28;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const xAt = (index) => left + ((index + 0.5) * plotWidth) / count;
    const yAt = (score) => top + (1 - score / 100) * plotHeight;
    const bands = OUTLOOK_BANDS.map((band) => {
      const ceiling = Math.min(band.max, 100);
      const y = yAt(ceiling);
      const bandHeight = ((ceiling - band.from) / 100) * plotHeight;
      return `<rect x="${left}" y="${y}" width="${plotWidth}" height="${bandHeight}" fill="${band.bar}" opacity="0.2"></rect>`;
    }).join("");
    const guides = [0, 20, 40, 60, 80, 100]
      .map((tick) => {
        const y = yAt(tick);
        return `<line x1="${left}" y1="${y}" x2="${left + plotWidth}" y2="${y}" stroke="#f7faf7" stroke-width="1"></line><text x="${left - 8}" y="${y + 4}" text-anchor="end" class="chart-tick">${tick}</text>`;
      })
      .join("");
    const labels = points
      .map(
        (point, index) =>
          `<text x="${xAt(index)}" y="${height - 10}" text-anchor="middle" class="chart-tick">${escapeOutlookHtml(outlookAxisLabel(point.date))}</text>`
      )
      .join("");
    const pendingLabels = [];
    const segments = [];
    const lines = series
      .map((item) => {
        const runs = [];
        let run = [];
        for (const point of item.points) {
          if (point.score == null) {
            if (run.length) runs.push(run);
            run = [];
          } else {
            run.push(point);
          }
        }
        if (run.length) runs.push(run);
        const paths = runs
          .filter((segment) => segment.length > 1)
          .map((segment) => {
            const coords = segment.map((point) => [xAt(point.index), yAt(point.score)]);
            for (let i = 1; i < coords.length; i += 1) segments.push([...coords[i - 1], ...coords[i]]);
            const length = coords.reduce((sum, coord, index) => {
              if (index === 0) return 0;
              const previous = coords[index - 1];
              return sum + Math.hypot(coord[0] - previous[0], coord[1] - previous[1]);
            }, 0);
            return `<polyline class="chart-line" style="--line-length:${length.toFixed(2)}" points="${coords.map((coord) => coord.join(",")).join(" ")}" fill="none" stroke="${item.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"></polyline>`;
          })
          .join("");
        const dots = item.points
          .filter((point) => point.score != null)
          .map((point) => {
            const delay = ((point.index / Math.max(count - 1, 1)) * 2.6).toFixed(2);
            return `<circle class="chart-dot" style="animation-delay:${delay}s" cx="${xAt(point.index)}" cy="${yAt(point.score)}" r="4" fill="${item.color}"></circle>`;
          })
          .join("");
        const peak = item.points.reduce(
          (best, point) => (point.score != null && (!best || point.score > best.score) ? point : best),
          null
        );
        if (peak) {
          const band = outlookBand(peak.score);
          pendingLabels.push({
            index: peak.index,
            score: peak.score,
            name: band ? band.name : "",
            color: item.color,
          });
        }
        return paths + dots;
      })
      .join("");
    const lineClearance = (x, y) => {
      let nearest = Infinity;
      for (const [x1, y1, x2, y2] of segments) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = dx * dx + dy * dy || 1;
        let t = ((x - x1) * dx + (y - y1) * dy) / len;
        t = Math.max(0, Math.min(1, t));
        nearest = Math.min(nearest, Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)));
      }
      return nearest;
    };
    const labelOptions = (label) => {
      const px = xAt(label.index);
      const py = yAt(label.score);
      const approx = Math.max(36, label.name.length * 12);
      const gap = 18;
      return [
        { anchor: "start", x: px + 9, y: py - gap },
        { anchor: "end", x: px - 9, y: py - gap },
        { anchor: "start", x: px + 9, y: py + gap },
        { anchor: "end", x: px - 9, y: py + gap },
      ]
        .map((option) => {
          const textLeft = option.anchor === "start" ? option.x : option.x - approx;
          if (textLeft < left + 2 || textLeft + approx > left + plotWidth - 2) return null;
          if (option.y < top + 8 || option.y > height - bottom - 2) return null;
          const samples = [0.12, 0.5, 0.88].map((t) => textLeft + approx * t);
          const gapFromLine = Math.min(...samples.map((sample) => lineClearance(sample, option.y)));
          return { ...option, approx, gapFromLine, textLeft };
        })
        .filter(Boolean)
        .sort((a, b) => b.gapFromLine - a.gapFromLine || (a.y < py ? -1 : 1));
    };
    const boxesOverlap = (a, b) =>
      a.textLeft < b.textLeft + b.approx + 4 &&
      b.textLeft < a.textLeft + a.approx + 4 &&
      Math.abs(a.y - b.y) < 16;
    const peakLabels = [];
    for (const label of [...pendingLabels].sort((a, b) => b.score - a.score)) {
      const placed = labelOptions(label).find((option) => peakLabels.every((kept) => !boxesOverlap(option, kept)));
      if (placed) peakLabels.push({ ...label, ...placed });
    }
    const peakText = peakLabels
      .map((label) => {
        const rectX = label.textLeft - 3;
        const rectY = label.y - 8;
        const delay = ((label.index / Math.max(count - 1, 1)) * 2.6 + 0.15).toFixed(2);
        return `<g class="chart-tag" style="animation-delay:${delay}s"><rect x="${rectX}" y="${rectY}" width="${label.approx + 6}" height="15" rx="3" fill="#ffffff" opacity="0.94"></rect><text x="${label.x}" y="${label.y}" text-anchor="${label.anchor}" class="chart-peak" fill="${label.color}" dominant-baseline="middle">${escapeOutlookHtml(label.name)}</text></g>`;
      })
      .join("");
    const dayHits = points
      .map((point, index) => {
        const label = outlookAxisLabel(point.date);
        const payload = escapeOutlookHtml(
          JSON.stringify({
            label,
            rows: series.map((item) => ({
              name: item.name,
              color: item.color,
              score: item.points[index].score,
            })),
          })
        );
        const hitX = left + (index * plotWidth) / count;
        const hitW = plotWidth / count;
        return `<rect class="chart-day-hit" data-day="${payload}" x="${hitX}" y="${top}" width="${hitW}" height="${height - top - 2}" fill="transparent" pointer-events="all" aria-label="${escapeOutlookHtml(label)}の病害リスク"></rect>`;
      })
      .join("");
    const legend = series
      .map(
        (item) =>
          `<li><i style="background:${item.color}"></i>${escapeOutlookHtml(item.name)}</li>`
      )
      .join("");
    const scale = OUTLOOK_BANDS.map(
      (band) =>
        `<li><i style="background:${band.bar}"></i>${escapeOutlookHtml(band.name)} ${band.from}–${Math.min(band.max, 100) === 100 ? 100 : band.max - 1}</li>`
    ).join("");

    return `<div class="risk-outlook-plot"><svg class="pressure-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="朝6時の病害リスク">${bands}${guides}${labels}${lines}${peakText}${dayHits}</svg><div class="risk-outlook-hover" hidden></div></div><ul class="chart-legend">${legend}</ul><ul class="risk-outlook-scale">${scale}</ul>`;
  }

  function showOutlookHover(root, hit) {
    const plot = hit.closest(".risk-outlook-plot");
    const tip = plot && plot.querySelector(".risk-outlook-hover");
    if (!plot || !tip) return;
    let day;
    try {
      day = JSON.parse(hit.dataset.day || "");
    } catch (error) {
      return;
    }
    const rows = (day.rows || [])
      .map((row) => {
        const numeric = Number(row.score);
        const score = row.score == null || Number.isNaN(numeric) ? "—" : `${Math.round(numeric)}%`;
        return `<li><i style="background:${escapeOutlookHtml(row.color)}"></i><span>${escapeOutlookHtml(row.name)}</span><strong>${score}</strong></li>`;
      })
      .join("");
    tip.innerHTML = `<p class="risk-outlook-hover-date">${escapeOutlookHtml(day.label || "")}</p><ul>${rows}</ul>`;
    tip.hidden = false;
    plot.querySelectorAll(".chart-day-hit.is-active").forEach((node) => node.classList.remove("is-active"));
    hit.classList.add("is-active");

    const plotRect = plot.getBoundingClientRect();
    const hitRect = hit.getBoundingClientRect();
    let left = hitRect.right - plotRect.left + 8;
    if (left + tip.offsetWidth > plotRect.width - 4) {
      left = hitRect.left - plotRect.left - tip.offsetWidth - 8;
    }
    left = Math.max(4, Math.min(left, plotRect.width - tip.offsetWidth - 4));
    let top = hitRect.top - plotRect.top + 6;
    if (top + tip.offsetHeight > plotRect.height - 4) {
      top = plotRect.height - tip.offsetHeight - 4;
    }
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  function hideOutlookHover(root) {
    root.querySelectorAll(".risk-outlook-hover").forEach((tip) => {
      tip.hidden = true;
    });
    root.querySelectorAll(".chart-day-hit.is-active").forEach((node) => node.classList.remove("is-active"));
  }

  function bindOutlookChart(root) {
    if (!root || root.dataset.outlookBound === "1") return;
    root.dataset.outlookBound = "1";
    root.addEventListener("pointerover", (event) => {
      const hit = event.target.closest(".chart-day-hit");
      if (!hit || !root.contains(hit)) return;
      showOutlookHover(root, hit);
    });
    root.addEventListener("pointerout", (event) => {
      const hit = event.target.closest(".chart-day-hit");
      if (!hit) return;
      const next = event.relatedTarget && event.relatedTarget.closest ? event.relatedTarget.closest(".chart-day-hit") : null;
      if (next && root.contains(next)) return;
      hideOutlookHover(root);
    });
  }

  let initialized = false;

  function init() {
    if (initialized) return;
    initialized = true;
    ensureDiseaseInfoLoaded().catch(() => {});

    const closeBtn = document.getElementById("disease-logic-close-btn");
    const backdrop = document.getElementById("disease-logic-backdrop");
    if (closeBtn) closeBtn.addEventListener("click", closeDiseaseLogicModal);
    if (backdrop) backdrop.addEventListener("click", closeDiseaseLogicModal);
  }

  return {
    DISEASE_ITEMS,
    getRiskColor,
    formatDiseaseTargetLabel,
    buildForecastPanelHtml,
    renderDiseaseRiskPanels,
    animateRiskScores,
    getMaxRisk,
    getMaxRiskFromForecast,
    getMaxRiskDiseaseFromForecast,
    buildFacilityPopupHtml,
    buildOutlookChartHtml,
    bindOutlookChart,
    bindLogicButtons,
    openDiseaseLogicModal,
    closeDiseaseLogicModal,
    init,
  };
})();
