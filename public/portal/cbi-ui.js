const CbiUI = (() => {
  const CBI_GP = { optimum: 20, variance: 10 };
  const CBI_RESPIRATION = { q10: 2, nightOptimum: 15 };
  const CBI_STAR_THRESHOLDS = [1.3, 1.1, 0.9, 0.7, 0.5];
  const CBI_STAR_LABELS = ["非常に良好", "良好", "注意", "かなり危険", "危険"];
  const CBI_HISTORY_WEIGHTS = [0.3, 0.25, 0.2, 0.1, 0.07, 0.05, 0.03];
  const CBI_ENERGY_RANGE = { highCbi: 1.3, lowCbi: 0.5, highPercent: 100, lowPercent: 15 };
  const CBI_CONCEPT_URL =
    "https://www.turf-tools.jp/post/%E3%83%99%E3%83%B3%E3%83%88%E3%82%B0%E3%83%A9%E3%82%B9%E3%81%AE%E3%80%8C%E5%A4%9C%E3%81%AE%E6%9A%91%E3%81%95%E3%80%8D%E3%81%8C%E8%87%B4%E5%91%BD%E7%9A%84%E3%81%AA%E7%90%86%E7%94%B1%EF%BC%9Aq10%E5%89%87%E3%81%8B%E3%82%89%E8%AA%AD%E3%81%BF%E8%A7%A3%E3%81%8F%E7%82%AD%E7%B4%A0%E5%8F%8E%E6%94%AF%E3%81%AE%E7%A7%91%E5%AD%A6";

  let currentReport = null;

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

  function formatTargetLabel(daysFromToday, hour = 6) {
    const { year, month, day } = getJstDateParts();
    const target = new Date(Date.UTC(year, month - 1, day));
    target.setUTCDate(target.getUTCDate() + daysFromToday);
    const m = target.getUTCMonth() + 1;
    const d = target.getUTCDate();
    return `${m}/${d} ${hour}:00`;
  }

  function formatShortDate(dateStr) {
    if (!dateStr) return "";
    const [, month, day] = dateStr.split("-").map(Number);
    return `${month}/${day}`;
  }

  function renderStarRating(stars) {
    const count = Math.max(1, Math.min(5, stars));
    return "★".repeat(count) + "☆".repeat(5 - count);
  }

  function getStarColor(stars) {
    if (stars >= 5) return "#10B981";
    if (stars >= 4) return "#34D399";
    if (stars >= 3) return "#FBBF24";
    if (stars >= 2) return "#F97316";
    return "#EF4444";
  }

  function getEnergyColor(percent) {
    if (percent >= 80) return "#10B981";
    if (percent >= 60) return "#34D399";
    if (percent >= 40) return "#FBBF24";
    if (percent >= 20) return "#F97316";
    return "#EF4444";
  }

  function getForecastByDay(forecasts, daysFromToday) {
    return forecasts.find((entry) => entry.daysFromToday === daysFromToday) ?? null;
  }

  function logicColorChip(hex) {
    return `<span class="logic-color-chip" style="background:${hex}" aria-hidden="true"></span>`;
  }

  const CBI_STAR_COLORS = ["#10B981", "#34D399", "#FBBF24", "#F97316", "#EF4444"];
  const CBI_STAR_COLOR_NAMES = ["濃緑", "緑", "黄", "橙", "赤"];

  function buildStarThresholdListHtml() {
    return CBI_STAR_THRESHOLDS.map((threshold, index) => {
      const stars = 5 - index;
      return `<div>CBI ≥ ${threshold.toFixed(1)} → ${stars}つ星（${CBI_STAR_LABELS[index]}・${logicColorChip(CBI_STAR_COLORS[index])}${CBI_STAR_COLOR_NAMES[index]}）</div>`;
    }).join("");
  }

  function energyColorMeta(percent) {
    if (percent >= 80) return { hex: "#10B981", name: "濃緑", label: "非常に元気" };
    if (percent >= 60) return { hex: "#34D399", name: "緑", label: "良好" };
    if (percent >= 40) return { hex: "#FBBF24", name: "黄", label: "注意" };
    if (percent >= 20) return { hex: "#F97316", name: "橙", label: "かなり弱っている" };
    return { hex: "#EF4444", name: "赤", label: "危険" };
  }

  function buildForecastDayCalcHtml(forecast, dayLabel) {
    if (!forecast) {
      return `<section class="disease-logic-section">
        <h3>${dayLabel}</h3>
        <p class="disease-logic-note">気象データ不足のため計算できませんでした。</p>
      </section>`;
    }

    const p = forecast.photosynthesisIndex.toFixed(2);
    const l = forecast.lightFactor.toFixed(3);
    const rli = forecast.respirationLoadIndex.toFixed(2);
    const cbi = forecast.cbi.toFixed(3);

    return `<section class="disease-logic-section disease-logic-calculation">
      <h3>${dayLabel}（${forecast.targetLabel}）</h3>
      <div class="disease-logic-calc-block">
        <div><strong>1. 光合成指数 P</strong></div>
        <div>P = Σ GP(T<sub>h</sub>) × L　（昼間 6:00–18:00）</div>
        <div>GP(T) = exp(−0.5 × ((T − ${CBI_GP.optimum}) / ${CBI_GP.variance})²)</div>
        <div class="disease-logic-calc-gap">L（光補正）= ${l}</div>
        <div>→ P = ${p}</div>
        <div class="disease-logic-calc-gap"><strong>2. 呼吸負荷指数 RLI</strong></div>
        <div>RLI = Σ ${CBI_RESPIRATION.q10}^((T − ${CBI_RESPIRATION.nightOptimum}) / 10)　（夜間 18:00–翌6:00）</div>
        <div>→ RLI = ${rli}</div>
        <div class="disease-logic-calc-gap"><strong>3. 炭素収支指数 CBI</strong></div>
        <div>CBI = P / RLI = ${p} / ${rli} = <strong>${cbi}</strong></div>
        <div class="disease-logic-calc-gap"><strong>4. 判定</strong></div>
        <div>${renderStarRating(forecast.stars)} ${forecast.starLabel}（${forecast.stars}つ星・${logicColorChip(CBI_STAR_COLORS[5 - forecast.stars] ?? "#EF4444")}${CBI_STAR_COLOR_NAMES[5 - forecast.stars] ?? "赤"}）</div>
      </div>
    </section>`;
  }

  function buildForecastLogicHtml(report) {
    const tomorrow = getForecastByDay(report.forecasts, 1);
    const dayAfter = getForecastByDay(report.forecasts, 2);

    return `<article class="disease-logic-content">
      <p class="disease-logic-subtitle">Bent Carbon Balance Index (CBI) v${report.version ?? 2}</p>
      <p class="disease-logic-description">MET Norway 96時間予報から、翌日・明後日の昼夜別気温と日射（または雲量）を用いて炭素収支を推定します。評価時刻は日本時間（JST）です。</p>
      <div class="disease-logic-formula">CBI = P / RLI</div>
      <section class="disease-logic-section">
        <h3>評価時間帯（JST）</h3>
        <ul class="disease-logic-list">
          <li>昼間（光合成）: 6:00–18:00 の気温・日射</li>
          <li>夜間（呼吸）: 18:00–翌6:00 の気温</li>
          <li>芝種: ベントグラス（T<sub>opt</sub>=${CBI_GP.optimum}℃, σ=${CBI_GP.variance}）</li>
        </ul>
      </section>
      <section class="disease-logic-section">
        <h3>光補正 L</h3>
        <div class="disease-logic-calc-block">
          <div>日射あり: L = clamp(0.5 + 0.5 × DLI / 20, 0.5, 1.0)</div>
          <div>雲量のみ: L = clamp(1 − 0.5 × 雲量, 0.5, 1.0)</div>
          <div>日射・雲量とも欠損: L = 0.85（既定値）</div>
        </div>
      </section>
      <section class="disease-logic-section">
        <h3>星評価の閾値（再キャリブ後）</h3>
        <div class="disease-logic-calc-block">${buildStarThresholdListHtml()}</div>
      </section>
      ${buildForecastDayCalcHtml(tomorrow, "明日")}
      ${buildForecastDayCalcHtml(dayAfter, "明後日")}
      <p class="disease-logic-note">※ 予測値は気象予報に基づく推定です</p>
    </article>`;
  }

  function buildEnergyHistoryRowsHtml(history) {
    if (!history || history.length === 0) {
      return `<tr><td colspan="4">履歴データがありません</td></tr>`;
    }

    return history
      .map((entry, index) => {
        const weight = CBI_HISTORY_WEIGHTS[index] ?? 0;
        const contribution = (entry.cbi * weight).toFixed(3);
        return `<tr>
          <td>${formatShortDate(entry.date)}</td>
          <td>${entry.cbi.toFixed(2)}</td>
          <td>${(weight * 100).toFixed(0)}%</td>
          <td>${contribution}</td>
        </tr>`;
      })
      .join("");
  }

  function buildEnergyLogicHtml(report) {
    const energy = report.energyReserve;
    const history = energy.history ?? [];
    const weightedCbi = energy.weightedCbi.toFixed(3);
    const { highCbi, lowCbi, highPercent, lowPercent } = CBI_ENERGY_RANGE;
    const ratio = ((energy.weightedCbi - lowCbi) / (highCbi - lowCbi)).toFixed(3);
    const colorMeta = energyColorMeta(energy.percent);

    return `<article class="disease-logic-content">
      <p class="disease-logic-subtitle">Bent Energy Reserve</p>
      <p class="disease-logic-description">NASA POWER の時間別実績（UTC取得→日本時間へ換算）から日次 CBI を最大7日分算出し、直近ほど重みを大きくした加重平均から体力指数（%）を求めます。欠損値（-999）は除外し、直近が欠けている場合は有効日がそろうまで遡ります。</p>
      <div class="disease-logic-formula">体力指数 = clamp(${lowPercent} + (CBI<sub>加重</sub> − ${lowCbi}) / (${highCbi} − ${lowCbi}) × ${highPercent - lowPercent}, 0, 100)</div>
      <section class="disease-logic-section">
        <h3>データと光補正</h3>
        <ul class="disease-logic-list">
          <li>評価時間帯は炭素収支予測と同じ（JST 昼 6–18 / 夜 18–翌6）</li>
          <li>日射が欠損のときは L = 0.85（既定値）。ゼロ日射扱いにしません</li>
          <li>%換算レンジ: CBI ${lowCbi} → ${lowPercent}% 〜 CBI ${highCbi} → ${highPercent}%</li>
          <li>セル色: 80%以上${logicColorChip("#10B981")}濃緑（非常に元気）、60–79%${logicColorChip("#34D399")}緑（良好）、40–59%${logicColorChip("#FBBF24")}黄（注意）、20–39%${logicColorChip("#F97316")}橙（かなり弱っている）、20%未満${logicColorChip("#EF4444")}赤（危険）</li>
        </ul>
      </section>
      <section class="disease-logic-section">
        <h3>日次 CBI の重み（新しい順）</h3>
        <div class="disease-logic-calc-block">
          <div>CBI<sub>加重</sub> = Σ(CBI<sub>i</sub> × w<sub>i</sub>) / Σw<sub>i</sub></div>
          <div>重み w = ${CBI_HISTORY_WEIGHTS.map((w) => (w * 100).toFixed(0) + "%").join(", ")}</div>
        </div>
      </section>
      <section class="disease-logic-section disease-logic-calculation">
        <h3>有効履歴の計算内訳（最大7日）</h3>
        <table class="cbi-logic-table">
          <thead>
            <tr><th>日付</th><th>CBI</th><th>重み</th><th>寄与</th></tr>
          </thead>
          <tbody>${buildEnergyHistoryRowsHtml(history)}</tbody>
        </table>
      </section>
      <section class="disease-logic-section disease-logic-calculation">
        <h3>今回の計算結果</h3>
        <div class="disease-logic-calc-block">
          <div>有効日数 = <strong>${history.length}</strong> 日</div>
          <div>CBI<sub>加重</sub> = <strong>${weightedCbi}</strong></div>
          <div class="disease-logic-calc-gap">比率 = (${weightedCbi} − ${lowCbi}) / (${highCbi} − ${lowCbi}) = ${ratio}</div>
          <div>体力指数 = ${lowPercent} + ${ratio} × ${highPercent - lowPercent} = <strong>${energy.percent}%</strong>（${energy.label}・${logicColorChip(colorMeta.hex)}${colorMeta.name}）</div>
        </div>
      </section>
      <p class="disease-logic-note">※ 日次 CBI の算出式は炭素収支予測と同じ（P / RLI）</p>
    </article>`;
  }

  function openCbiLogicModal(kind) {
    if (!currentReport) return;

    const modal = document.getElementById("disease-logic-modal");
    const titleEl = document.getElementById("disease-logic-title");
    const bodyEl = document.getElementById("disease-logic-body");
    if (!modal || !titleEl || !bodyEl) return;

    if (kind === "forecast") {
      titleEl.textContent = "ベント炭素収支予測 — 判定ロジック";
      bodyEl.innerHTML = buildForecastLogicHtml(currentReport);
    } else if (kind === "energy") {
      titleEl.textContent = "ベント体力指数 — 判定ロジック";
      bodyEl.innerHTML = buildEnergyLogicHtml(currentReport);
    } else {
      return;
    }

    modal.classList.remove("hidden");
    document.body.classList.add("modal-open");
  }

  function closeCbiLogicModal() {
    const modal = document.getElementById("disease-logic-modal");
    if (!modal || modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    document.body.classList.remove("modal-open");
  }

  function buildCbiValueCell(forecast) {
    if (!forecast) {
      return `<div class="disease-risk-item-value cbi-value-cell cbi-value-cell--empty">—</div>`;
    }

    const color = getStarColor(forecast.stars);
    return `<div class="disease-risk-item-value cbi-value-cell" style="background-color: ${color}" aria-label="${forecast.starLabel}、CBI ${forecast.cbi.toFixed(2)}">
      <span class="cbi-cell-stars">${renderStarRating(forecast.stars)}</span>
      <span class="cbi-cell-meta">${forecast.cbi.toFixed(2)}</span>
    </div>`;
  }

  function buildCombinedCbiPanel(forecasts, energy) {
    const tomorrow = getForecastByDay(forecasts, 1);
    const dayAfter = getForecastByDay(forecasts, 2);
    const tomorrowLabel = tomorrow?.targetLabel ?? formatTargetLabel(1);
    const dayAfterLabel = dayAfter?.targetLabel ?? formatTargetLabel(2);
    const forecastComments = [tomorrow, dayAfter]
      .filter(Boolean)
      .map((entry) => {
        const prefix = entry.daysFromToday === 2 ? "明後日" : "明日";
        return `${prefix}: ${entry.comment}`;
      })
      .join(" ");
    const energyColor = getEnergyColor(energy.percent);
    const footerParts = [
      forecastComments,
      `${energy.comment}（加重平均 CBI ${energy.weightedCbi.toFixed(2)}）`,
    ].filter(Boolean);

    return `<div class="disease-risk-panel disease-risk-panel--combined cbi-panel cbi-panel--combined">
      <div class="disease-risk-title-row">
        <h3 class="disease-risk-title">ベント炭素収支・体力指数</h3>
        <a href="${CBI_CONCEPT_URL}" class="weather-more-link disease-risk-more-link" target="_blank" rel="noopener noreferrer" title="炭素収支の考え方（ブログ記事）">炭素収支とは</a>
      </div>
      <p class="cbi-intro">芝は昼に作った糖を、夜の呼吸で消費します。夜が暑いほど支出が増え、貯まった体力が減ります。CBI はその「収支」の良し悪しを数値化したものです。</p>
      <div class="cbi-section">
        <div class="cbi-section-head">
          <span class="cbi-section-label">炭素収支予測</span>
          <button type="button" class="disease-logic-btn" data-cbi-logic="forecast">判定ロジック</button>
        </div>
        <div class="disease-risk-table">
          <div class="disease-risk-table-header">
            <div class="disease-risk-table-name"></div>
            <div class="disease-risk-table-col">${tomorrowLabel}</div>
            <div class="disease-risk-table-col">${dayAfterLabel}</div>
          </div>
          <div class="disease-risk-list">
            <div class="disease-risk-item cbi-item">
              <div class="disease-risk-item-name">
                <span class="disease-risk-item-label">炭素収支(CBI)</span>
              </div>
              <div class="disease-risk-item-values">
                ${buildCbiValueCell(tomorrow)}
                ${buildCbiValueCell(dayAfter)}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="cbi-section cbi-section--energy">
        <div class="cbi-section-head">
          <span class="cbi-section-label">体力指数（過去7日）</span>
          <button type="button" class="disease-logic-btn" data-cbi-logic="energy">判定ロジック</button>
        </div>
        <div class="disease-risk-list">
          <div class="disease-risk-item cbi-item">
            <div class="disease-risk-item-name">
              <span class="disease-risk-item-label">指数</span>
            </div>
            <div class="disease-risk-item-values cbi-energy-values">
              <div class="disease-risk-item-value cbi-value-cell cbi-value-cell--energy" style="background-color: ${energyColor}" aria-label="${energy.label}、${energy.percent}%">
                <span class="cbi-cell-percent">${energy.percent}%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <p class="disease-risk-footer">${footerParts.join(" ")}</p>
    </div>`;
  }

  function renderCbiPanels(container, report) {
    if (!container) {
      return;
    }

    currentReport = report;

    if (!report || !report.forecasts || report.forecasts.length === 0) {
      container.innerHTML =
        '<p class="weather-placeholder">ベント炭素収支を表示できませんでした（気象データ不足、またはサーバー更新反映待ち）。</p>';
      return;
    }

    container.innerHTML = buildCombinedCbiPanel(report.forecasts, report.energyReserve);
  }

  function renderCbiPlaceholder(container, message) {
    if (!container) {
      return;
    }
    currentReport = null;
    container.innerHTML = `<p class="weather-placeholder">${message}</p>`;
  }

  function bindLogicButtons(container) {
    if (!container || container.dataset.cbiLogicBound === "true") return;
    container.dataset.cbiLogicBound = "true";
    container.addEventListener("click", (event) => {
      const button = event.target.closest("[data-cbi-logic]");
      if (!button) return;
      openCbiLogicModal(button.dataset.cbiLogic);
    });
  }

  return {
    renderCbiPanels,
    renderCbiPlaceholder,
    bindLogicButtons,
    openCbiLogicModal,
    closeCbiLogicModal,
  };
})();
