(() => {
const missingEl = document.querySelector("#disease-missing");
const turfMissingEl = document.querySelector("#disease-turf-missing");
const errorEl = document.querySelector("#disease-error");
const loadingEl = document.querySelector("#disease-loading");
const resultEl = document.querySelector("#disease-result");

const RISK_BANDS = [
  { from: 0, max: 20, name: "Low", color: "#3B82F6" },
  { from: 20, max: 40, name: "Moderate", color: "#10B981" },
  { from: 40, max: 60, name: "Elevated", color: "#FBBF24" },
  { from: 60, max: 80, name: "High", color: "#F97316" },
  { from: 80, max: 101, name: "Very high", color: "#EF4444" },
];

const DISEASE_GUIDES = {
  dollar_spot: {
    name: "Dollar spot",
    symptom:
      "Small, round, straw-colored spots about the size of a silver dollar. They can grow together into larger patches. A leaf lesion is hourglass-shaped with a reddish-brown border. In early morning dew, a fine cobweb of mycelium may lie on the spot. It is thinner than the cottony growth of Pythium.",
    control:
      "Keep nitrogen adequate through the season. Remove dew by mowing, or by dragging a hose or pole across the lawn. Long leaf wetness is what lets the spots expand, so do not leave the grass wet for hours after it has been dry.",
    fungicide:
      "DMI (FRAC 3), SDHI (FRAC 7), and QoI (FRAC 11) are the groups most often rotated. Dollar spot loses sensitivity quickly, including to DMIs, so change groups.",
    grasses: "Most cool-season and warm-season turfgrasses.",
    season: "Late spring through fall, in mild weather.",
    conditions: "Many hours of leaf wetness, temperatures about 59–86°F, and nitrogen on the low side.",
    window: "The five days ending on that morning.",
    summary: "Average temperature and average humidity. Each can add up to 50, and the two parts are added.",
    steps: [
      "From 59°F to 77°F (15–25°C) the temperature part rises evenly from 0 to 50.",
      "From 77°F to 86°F (25–30°C) it falls evenly from 50 to 0. Outside 59–86°F, the temperature part is 0.",
      "Humidity at 60% adds 0. From there to 100% it rises evenly to 50.",
      "Above a five-day average of 86°F (30°C), only the humidity part remains, and it is scaled down. At 104°F (40°C) the score is 0.",
    ],
    limit:
      "This is not the Smith-Kerns dollar-spot model. Humidity stands in for leaf wetness, which this forecast does not measure.",
  },
  brown_patch: {
    name: "Brown patch",
    symptom:
      "Summer brown patch on cool-season turf (Rhizoctonia solani). On higher-cut turf the patches are large and brown. On a green they are often smaller. The field sign is a gray smoke ring on the active edge while dew is still down. It fades after the leaves dry. Yellow patch, the cool-weather disease, is separate and this score does not cover it.",
    control:
      "Skip heavy nitrogen during hot weather. Water early enough that the leaves are dry by evening. Keep air moving and thatch under control.",
    fungicide: "QoI (FRAC 11), SDHI (FRAC 7, including flutolanil), and DMI (FRAC 3). Change groups.",
    grasses: "Cool-season grasses. Bentgrass and annual bluegrass are the usual concern, especially on golf greens.",
    season: "Hot, humid summer weather.",
    conditions: "Nights that stay at or above about 68°F, with the leaves wet or the air near saturation.",
    window: "The night before that morning, from 8:00 p.m. through 5:00 a.m. local time.",
    summary: "The share of those night hours that were both at least 68°F and at least 90% humidity.",
    steps: [
      "An hour counts only when temperature and humidity both clear those marks.",
      "The score is twice that share of the night. In a full 10-hour night, 5 qualifying hours is a score of 100.",
      "The share uses the night hours present in the weather feed. If some hours are missing, each remaining hour counts for more.",
    ],
    limit:
      "The inputs are hourly air temperature and humidity. This is not an overnight-low rule, and it is not a leaf-wetness sensor.",
  },
  pythium: {
    name: "Pythium",
    symptom:
      "Foliar blight, the hot-weather form, looks greasy and water-soaked, then collapses in streaks that follow drainage. Cottony mycelium can cover the patch in the morning, and it can move in a day. Root rot on bentgrass looks different: the canopy thins, and the roots are tan or dark. This forecast uses one score for both.",
    control:
      "Get water off the surface and out of the rootzone. Do not irrigate in the evening. Avoid a lush, wet canopy and excess nitrogen in hot weather.",
    fungicide:
      "Phenylamides such as mefenoxam (FRAC 4), cyazofamid (FRAC 21), some QoIs (FRAC 11), and phosphonates (FRAC P07). Phosphonates are used more on root infections. Phenylamide resistance occurs, so change groups.",
    grasses: "Any lawn or green in this forecast can show a Pythium score. Foliar blight is most severe on lush cool-season turf.",
    season: "Hot, humid weather for foliar blight. Root rot also occurs in cool, wet soil.",
    conditions: "Standing water, poor drainage, and a canopy that stays wet. Foliar blight needs heat on top of that.",
    window: "The seven days ending on that morning. Each day uses its average temperature, not the afternoon high.",
    summary: "Count warm, humid days, then curve the count so the first days add the most.",
    steps: [
      "A day counts when its average is at least 77°F (25°C) and at least 85% humidity.",
      "Score = 100 × (1 − e^(−0.3 × days)).",
      "No such days is 0. One day is about 26. Three days is about 59. Seven days is about 88.",
    ],
    limit:
      "Many turf managers do not call foliar-blight weather until nights stay warm and afternoons reach the upper 80s or 90s°F. A 77°F daily average is enough for this formula.",
  },
  anthracnose: {
    name: "Anthracnose",
    symptom:
      "On annual bluegrass and creeping bentgrass the stand yellows and thins in irregular patches. Foliar anthracnose shows black fruiting bodies, like specks with tiny spines, on older leaves. Basal rot blackens the crown, and the plant pulls up easily.",
    control:
      "Keep a light, steady supply of nitrogen through summer. Raising fertility during stress helps; starving the green does not. Raise the mowing height, use lightweight rolling when you still need speed, and limit wilt and extra mechanical wear.",
    fungicide:
      "Chlorothalonil (FRAC M5), where the label allows it on greens, is a common protectant. DMIs (FRAC 3) are used with it. QoI (FRAC 11) resistance is widespread on annual bluegrass, so a QoI alone is a weak plan.",
    grasses: "Cool-season turf, especially annual bluegrass and creeping bentgrass.",
    season: "Summer heat, especially on annual bluegrass.",
    conditions: "Low nitrogen, a very low mowing height, wilt, and traffic make a hot spell worse.",
    window: "Up to ten days ending on that morning.",
    summary: "Three pieces are added: a mild-temperature fit, a run of days above 77°F, and humidity.",
    steps: [
      "Days from 59°F to 86°F (15–30°C) score 0 to 10, highest at 77°F (25°C). A day at 86°F scores 0. The average of those days is multiplied by 5, so this piece is at most 50. Days warmer than 86°F are left out of this average.",
      "Every day warmer than 77°F (25°C), including days above 86°F, extends a streak. Five days in a row add 0 from the streak. The sixth adds 10, and each further day adds 10, up to 50.",
      "If the average humidity of the whole window is above 70%, it adds up to 10 points as humidity reaches 100%.",
    ],
    limit:
      "A run of days above 86°F can score lower than a run of 77°F days, because those hotter days drop out of the temperature average. Turf managers watch sustained heat together with nitrogen rate and mowing height. This number knows only weather.",
  },
  large_patch: {
    name: "Large patch",
    symptom:
      "Large, roughly circular patches in bermudagrass or zoysiagrass, from a few feet across to much wider. At the edge, leaves die from the tip with an orange or reddish-brown margin, and the sheath is often rotted. In spring, zoysia inside a patch can stay brown after the surrounding turf has greened up.",
    control:
      "Improve drainage. Ease off nitrogen in late summer and fall while the soil is cooling. The useful fungicide window is fall, and sometimes spring, rather than midsummer.",
    fungicide:
      "QoI (FRAC 11), especially azoxystrobin, and SDHI (FRAC 7), especially flutolanil, are the groups used most. Some DMIs (FRAC 3) are labeled. Change groups.",
    grasses: "Shown for bermudagrass and zoysiagrass.",
    season: "Fall, as growth slows, and again at spring green-up.",
    conditions:
      "Wet turf while soil temperature is about 50–70°F. This score uses air temperature in place of soil temperature.",
    window:
      "Up to ten days ending on that morning. A day above 77°F (25°C) or below 46°F (8°C) sets the running total back to zero.",
    summary: "Mild days add points. Eight full days at the top rate are a score of 100.",
    steps: [
      "From 50°F to 59°F (10–15°C) a day rises from 0 to 10 points. From 59°F to 68°F (15–20°C) it falls from 10 back to 0.",
      "Days from 46°F to 50°F (8–10°C), and from 68°F to 77°F (20–25°C), add nothing and leave the total in place. A day below 46°F or above 77°F clears it, and later days start over.",
      "Score = running total ÷ (days × 10) × 100. The day count in the divisor stops at 8. Eight days at 10 points is 100. A ninth or tenth scoring day can push the raw figure past 100, and the score stops at 100.",
    ],
    limit:
      "Soil temperature is the measurement turf managers use for large patch. One warm or cold afternoon clears the whole total in this formula.",
  },
  snow_mold: {
    name: "Snow mold",
    symptom:
      "Two diseases share this name. Pink snow mold (Microdochium patch) has a pink edge or mycelium and can develop with or without snow. Gray snow mold (Typhula) follows snow that stays, looks gray-white, and often leaves small sclerotia in the thatch. Both leave round, straw-colored patches. This forecast does not tell them apart.",
    control:
      "Avoid a heavy nitrogen application in late fall. Gray snow mold is treated before snow cover is expected to last. Pink snow mold can also need treatment in cool, wet weather with bare ground. This score stays blank on those snow-free mornings.",
    fungicide:
      "Winter protection is usually a mixture. Common pieces are iprodione (FRAC 2), chlorothalonil (FRAC M5), fludioxonil (FRAC 12), fluazinam (FRAC 29), and a DMI such as propiconazole (FRAC 3).",
    grasses: "Cool-season turf. On golf greens, pink snow mold is the one seen more often. Gray snow mold is more typical under long-lasting snow on higher-cut lawns.",
    season: "December, January, and February in this forecast.",
    conditions:
      "Gray snow mold needs snow that stays. Pink snow mold needs a cool, wet leaf, and snow is optional. A number appears only on a morning with snow cover or snow in the forecast.",
    window:
      "The five days ending on that morning. Temperature and humidity set the score. Snow only decides whether that score is shown.",
    summary: "Cool and humid, highest when the five-day average is near 37°F (3°C) and the air is very moist.",
    steps: [
      "The temperature part is 0 at or below 28°F (−2°C) and at or above 54°F (12°C). Between those, it rises to 50 at 37°F (3°C), then falls back to 0.",
      "Humidity at 80% adds 0. From there to 100% it rises evenly to 50.",
      "Shown for cool-season turf in December, January, and February, and only when that morning has snow cover or forecast snow. The snow rule still applies.",
    ],
    limit:
      "A cool, wet week with no snow can still be Microdochium patch weather. Those mornings are left blank here.",
  },
};

const GUIDE_VIEW = {
  dollar_spot: {
    control: [
      "Keep nitrogen adequate through the season.",
      "Remove dew by mowing, or by dragging a hose or pole across the lawn.",
      "Do not leave the grass wet for hours after it has been dry.",
    ],
    fungicides: [
      ["DMI", "3"],
      ["SDHI", "7"],
      ["QoI", "11"],
    ],
    fungicideNote: "Rotate groups. Dollar spot loses sensitivity quickly, including to DMIs.",
    formula: "Score = temperature part + humidity part",
    rows: [
      ["Window", "Five days ending on that morning"],
      ["Temperature", "0 outside 59–86°F. Rises 0→50 from 59°F to 77°F. Falls 50→0 from 77°F to 86°F."],
      ["Humidity", "0 at 60%. Rises evenly to 50 at 100%."],
      ["Hot average", "If the five-day average is above 86°F, only humidity remains and is scaled down. Score is 0 at 104°F."],
    ],
  },
  brown_patch: {
    control: [
      "Skip heavy nitrogen during hot weather.",
      "Water early enough that the leaves are dry by evening.",
      "Keep air moving and thatch under control.",
    ],
    fungicides: [
      ["QoI", "11"],
      ["SDHI, including flutolanil", "7"],
      ["DMI", "3"],
    ],
    fungicideNote: "Change groups.",
    formula: "Score = min(100, 2 × qualifying hours ÷ night hours × 100)",
    rows: [
      ["Window", "Night before that morning, 8:00 p.m. to 5:00 a.m. local time"],
      ["An hour counts", "Temperature ≥ 68°F and humidity ≥ 90%"],
      ["Full night", "10 hours. 5 qualifying hours = 100."],
      ["Missing hours", "The share uses the hours present in the weather feed."],
    ],
  },
  pythium: {
    control: [
      "Get water off the surface and out of the rootzone.",
      "Do not irrigate in the evening.",
      "Avoid a lush, wet canopy and excess nitrogen in hot weather.",
    ],
    fungicides: [
      ["Phenylamides, such as mefenoxam", "4"],
      ["Cyazofamid", "21"],
      ["Some QoIs", "11"],
      ["Phosphonates", "P07"],
    ],
    fungicideNote: "Phosphonates are used more on root infections. Change groups; phenylamide resistance occurs.",
    formula: "Score = 100 × (1 − e^(−0.3 × days))",
    rows: [
      ["Window", "Seven days ending on that morning. Each day uses average temperature."],
      ["A day counts", "Average temperature ≥ 77°F and humidity ≥ 85%"],
      ["0 days", "0"],
      ["1 day", "about 26"],
      ["3 days", "about 59"],
      ["7 days", "about 88"],
    ],
  },
  anthracnose: {
    control: [
      "Keep a light, steady supply of nitrogen through summer.",
      "Raise the mowing height.",
      "Use lightweight rolling when you still need speed.",
      "Limit wilt and extra mechanical wear.",
    ],
    fungicides: [
      ["Chlorothalonil, where the label allows it", "M5"],
      ["DMI", "3"],
      ["QoI alone", "11"],
    ],
    fungicideNote: "QoI resistance is widespread on annual bluegrass, so a QoI alone is a weak plan.",
    formula: "Score = temperature fit + heat streak + humidity",
    rows: [
      ["Window", "Up to ten days ending on that morning"],
      ["Temperature fit", "Days from 59–86°F score 0–10, highest at 77°F. Average × 5, at most 50. Days above 86°F are left out."],
      ["Heat streak", "Days above 77°F. First five days add 0. Day 6 adds 10, then +10 per day, at most 50."],
      ["Humidity", "If the window average is above 70%, add up to 10 as humidity reaches 100%."],
    ],
  },
  large_patch: {
    control: [
      "Improve drainage.",
      "Ease off nitrogen in late summer and fall while the soil is cooling.",
      "The useful fungicide window is fall, and sometimes spring, rather than midsummer.",
    ],
    fungicides: [
      ["QoI, especially azoxystrobin", "11"],
      ["SDHI, especially flutolanil", "7"],
      ["Some DMIs", "3"],
    ],
    fungicideNote: "Change groups.",
    formula: "Score = min(100, running total ÷ (min(days, 8) × 10) × 100)",
    rows: [
      ["Window", "Up to ten days ending on that morning"],
      ["50–59°F", "Day points rise from 0 to 10"],
      ["59–68°F", "Day points fall from 10 to 0"],
      ["46–50°F and 68–77°F", "Add 0. Keep the running total."],
      ["Below 46°F or above 77°F", "Clear the running total. Later days start over."],
    ],
  },
  snow_mold: {
    control: [
      "Avoid a heavy nitrogen application in late fall.",
      "Gray snow mold is treated before snow cover is expected to last.",
      "Pink snow mold can also need treatment in cool, wet weather with bare ground.",
    ],
    fungicides: [
      ["Iprodione", "2"],
      ["Chlorothalonil", "M5"],
      ["Fludioxonil", "12"],
      ["Fluazinam", "29"],
      ["DMI, such as propiconazole", "3"],
    ],
    fungicideNote: "Winter protection is usually a mixture. This score stays blank on snow-free mornings.",
    formula: "Score = temperature part + humidity part",
    rows: [
      ["Window", "Five days ending on that morning"],
      ["Temperature", "0 at or below 28°F and at or above 54°F. Peak 50 at 37°F."],
      ["Humidity", "0 at 80%. Rises evenly to 50 at 100%."],
      ["When a number is shown", "Cool-season turf in December, January, or February, and only with snow cover or forecast snow."],
    ],
  },
};

let guideOpener = null;

function showError(message) {
  if (!errorEl) return;
  errorEl.hidden = !message;
  errorEl.textContent = message || "";
}

function setLoading(isLoading) {
  if (loadingEl) loadingEl.hidden = !isLoading;
}

function hidePrompts() {
  if (missingEl) missingEl.hidden = true;
  if (turfMissingEl) turfMissingEl.hidden = true;
}

function localParts(timeZone, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const read = (type) => Number(parts.find((part) => part.type === type)?.value);
  return { year: read("year"), month: read("month"), day: read("day") };
}

function localDateKey(timeZone, daysFromToday) {
  const today = localParts(timeZone);
  const date = new Date(Date.UTC(today.year, today.month - 1, today.day + daysFromToday, 12));
  return date.toISOString().slice(0, 10);
}

function dayTitle(dateKey) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

function greensChoice(turf, timeZone) {
  const month = localParts(timeZone).month;
  const overseedSeason = month >= 10 || month <= 4;
  if (turf.overseed === "Yes" && overseedSeason) {
    return { greens: "cool", label: "Overseeded turf" };
  }
  if (turf.coolGrass && turf.coolGrass !== "Unspecified") {
    return { greens: "cool", label: "Cool-season turf" };
  }
  if (turf.warmGrass === "Bermudagrass") {
    return { greens: "bermuda", label: "Bermudagrass" };
  }
  if (turf.warmGrass === "Zoysiagrass") {
    return { greens: "zoysia", label: "Zoysiagrass" };
  }
  if (turf.warmGrass && turf.warmGrass !== "Unspecified") {
    return { greens: "other", label: "Warm-season turf" };
  }
  return null;
}

function snowMoldSeason(greens, timeZone) {
  if (greens !== "cool") return false;
  const month = localParts(timeZone).month;
  return month === 12 || month === 1 || month === 2;
}

function riskBand(score) {
  if (score == null || Number.isNaN(Number(score))) return null;
  return RISK_BANDS.find((band) => score < band.max) || null;
}

function weatherLine(period) {
  if (!period || period.temperatureF == null) return "6:00 a.m. weather unavailable";
  return `${period.temperatureF}°F · humidity ${period.relativeHumidity}%`;
}

let scoreSpinTimer = 0;
let scoreSettleTimers = [];

function scoreHtml(disease) {
  if (!disease || disease.reason === "no_snow" || disease.score == null) {
    return `<span class="disease-score is-missing">—</span>`;
  }
  const score = Math.round(disease.score);
  return `<span class="disease-score is-calculating" data-score="${score}">0%</span>`;
}

function paintScore(cell, score) {
  const band = riskBand(score);
  const color = band ? band.color : "#808080";
  const level = band ? band.name : "";
  cell.style.background = color;
  cell.title = level;
  cell.textContent = `${score}%`;
}

function stopScoreAnimation() {
  if (scoreSpinTimer) {
    window.clearInterval(scoreSpinTimer);
    scoreSpinTimer = 0;
  }
  for (const timer of scoreSettleTimers) window.clearTimeout(timer);
  scoreSettleTimers = [];
}

function settleScore(cell) {
  const score = Number(cell.dataset.score);
  paintScore(cell, score);
  cell.classList.remove("is-calculating");
  cell.dataset.settled = "1";
}

function animateScores() {
  stopScoreAnimation();
  const rows = [...(resultEl?.querySelectorAll(".disease-row") || [])];
  const cells = rows.flatMap((row) => [...row.querySelectorAll(".disease-score[data-score]")]);
  if (!resultEl || cells.length === 0) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) {
    cells.forEach(settleScore);
    resultEl.removeAttribute("aria-busy");
    return;
  }

  resultEl.setAttribute("aria-busy", "true");
  const spin = () => {
    for (const cell of cells) {
      if (cell.dataset.settled === "1") continue;
      paintScore(cell, Math.floor(Math.random() * 101));
    }
  };
  spin();
  scoreSpinTimer = window.setInterval(spin, 55);

  rows.forEach((row, rowIndex) => {
    const timer = window.setTimeout(() => {
      row.querySelectorAll(".disease-score[data-score]").forEach(settleScore);
      if (rowIndex === rows.length - 1) {
        stopScoreAnimation();
        resultEl.removeAttribute("aria-busy");
      }
    }, 780 + rowIndex * 260);
    scoreSettleTimers.push(timer);
  });
}

function renderForecast(data, timeZone, greensLabel) {
  const tomorrowKey = localDateKey(timeZone, 1);
  const dayAfterKey = localDateKey(timeZone, 2);
  const periods = new Map((data.periods || []).map((period) => [period.localDate, period]));
  const tomorrow = periods.get(tomorrowKey) || null;
  const dayAfter = periods.get(dayAfterKey) || null;
  const names = [];
  for (const period of [tomorrow, dayAfter]) {
    for (const disease of period?.diseases || []) {
      if (disease.reason === "no_snow") continue;
      if (!names.some((item) => item.id === disease.id)) {
        names.push({ id: disease.id, name: disease.name });
      }
    }
  }

  const rows = names
    .map((item) => {
      const first = (tomorrow?.diseases || []).find((disease) => disease.id === item.id);
      const second = (dayAfter?.diseases || []).find((disease) => disease.id === item.id);
      return `<div class="disease-row">
        <div class="disease-name">
          <span>${escapeHtml(item.name)}</span>
          <span class="disease-actions">
            <button type="button" class="disease-info-btn" data-guide="${escapeHtml(item.id)}">Symptoms &amp; control</button>
            <button type="button" class="disease-logic-btn" data-logic="${escapeHtml(item.id)}">How it's scored</button>
          </span>
        </div>
        ${scoreHtml(first)}
        ${scoreHtml(second)}
      </div>`;
    })
    .join("");

  resultEl.innerHTML = `<article class="disease-card">
    <p class="disease-greens">${escapeHtml(greensLabel)}</p>
    <div class="disease-table-head">
      <span></span>
      <span>${escapeHtml(dayTitle(tomorrowKey))}<small>6:00 a.m.</small></span>
      <span>${escapeHtml(dayTitle(dayAfterKey))}<small>6:00 a.m.</small></span>
    </div>
    <div class="disease-day-weather">
      <span></span>
      <span>${escapeHtml(weatherLine(tomorrow))}</span>
      <span>${escapeHtml(weatherLine(dayAfter))}</span>
    </div>
    ${rows || `<p class="disease-empty">Not enough weather for these mornings.</p>`}
    <p class="disease-note">Scores are weather pressure from 0 to 100. They are not the chance of disease, and they are not a pesticide recommendation.</p>
  </article>`;
  resultEl.hidden = false;
  animateScores();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function fetchForecast(params) {
  let lastError = new Error("The disease forecast could not be loaded.");
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`/portal/us/api/disease?${params}`);
      const text = await response.text();
      try {
        return JSON.parse(text);
      } catch {
        throw new Error(readableForecastError(text, response.status));
      }
    } catch (error) {
      lastError = error instanceof Error ? error : lastError;
    }
  }
  throw lastError;
}

function readableForecastError(text, status) {
  const compact = String(text || "").replace(/\s+/g, " ").trim();
  if (
    compact.startsWith("<!") ||
    compact.startsWith("<html") ||
    /error code:\s*1102/i.test(compact) ||
    compact.includes("exceeded resource")
  ) {
    return "The disease forecast ran out of time. Try again in a moment.";
  }
  if (compact && compact.length < 180 && !compact.includes("<")) return compact;
  return `The disease forecast could not be loaded (${status}).`;
}

async function resolveTimeZone(place) {
  if (place.timeZone) return place.timeZone;
  const response = await fetch(
    `/portal/us/api/place?lat=${encodeURIComponent(place.lat)}&lon=${encodeURIComponent(place.lon)}`
  );
  const data = await response.json();
  if (!response.ok || !data.success || !data.timeZone) {
    throw new Error(data.error || "The time zone for this point could not be loaded.");
  }
  return data.timeZone;
}

async function loadForecast() {
  if (!resultEl) return;
  showError("");
  hidePrompts();
  resultEl.hidden = true;

  const place = window.UsPortalSettings.readPlace();
  if (!place) {
    if (missingEl) missingEl.hidden = false;
    setLoading(false);
    return;
  }

  stopScoreAnimation();
  setLoading(true);
  try {
    const timeZone = await resolveTimeZone(place);
    const turf = window.UsPortalSettings.readTurf();
    const choice = greensChoice(turf, timeZone);
    if (!choice) {
      if (turfMissingEl) turfMissingEl.hidden = false;
      return;
    }

    const params = new URLSearchParams({
      lat: String(place.lat),
      lon: String(place.lon),
      timeZone,
      greens: choice.greens,
      snowMold: snowMoldSeason(choice.greens, timeZone) ? "1" : "0",
    });
    const data = await fetchForecast(params);
    if (!data.success) {
      throw new Error(data.error || "The disease forecast could not be loaded.");
    }
    renderForecast(data, timeZone, choice.label);
  } catch (error) {
    showError(error instanceof Error ? error.message : "The disease forecast could not be loaded.");
  } finally {
    setLoading(false);
  }
}

function guideTable(rows, headers) {
  const head = headers
    ? `<thead><tr>${headers.map((cell) => `<th>${escapeHtml(cell)}</th>`).join("")}</tr></thead>`
    : "";
  const body = rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell, index) =>
            index === 0 && !headers ? `<th>${escapeHtml(cell)}</th>` : `<td>${escapeHtml(cell)}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("");
  return `<table class="disease-guide-table">${head}<tbody>${body}</tbody></table>`;
}

function guideInfoHtml(id, guide) {
  const view = GUIDE_VIEW[id] || {};
  const control = (view.control || [guide.control])
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join("");
  const fungicideRows = view.fungicides || [];
  return `<div class="disease-guide-layout">
    <div>
      <img class="disease-guide-photo" src="https://turf-disease-forecast.pages.dev/images/${escapeHtml(
        id
      )}.jpg" alt="Reference photo of ${escapeHtml(guide.name)}" width="320" height="240" />
    </div>
    <div>
      <section class="disease-guide-section"><h3>Symptoms</h3><p>${escapeHtml(guide.symptom)}</p></section>
      <section class="disease-guide-section"><h3>Where and when</h3>${guideTable(
        [
          ["Grasses", guide.grasses],
          ["Season", guide.season],
          ["Favorable weather", guide.conditions],
        ],
      )}</section>
      <section class="disease-guide-section"><h3>Control points</h3><ul class="disease-guide-list">${control}</ul></section>
      <section class="disease-guide-section"><h3>Fungicide groups</h3>${
        fungicideRows.length
          ? guideTable(fungicideRows, ["Group", "FRAC"])
          : `<p>${escapeHtml(guide.fungicide)}</p>`
      }${view.fungicideNote ? `<p class="disease-guide-note">${escapeHtml(view.fungicideNote)}</p>` : ""}</section>
    </div>
  </div>
  <p class="disease-guide-note">Reference photo and field notes. The groups above are not a pesticide recommendation. Follow the product label and local rules.</p>`;
}

function guideLogicHtml(guide, id) {
  const view = GUIDE_VIEW[id] || {};
  const colors = RISK_BANDS.map((band) => {
    const high = band.max === 101 ? 100 : band.max - 1;
    return [`${band.name}`, `${band.from}–${high}%`];
  });
  return `<p class="disease-guide-lead">${escapeHtml(guide.summary)}</p>
    <p class="disease-guide-formula">${escapeHtml(view.formula || guide.window)}</p>
    <h3>How the number is built</h3>
    ${guideTable(view.rows || [["Window", guide.window]])}
    ${guide.limit ? `<p class="disease-guide-note">${escapeHtml(guide.limit)}</p>` : ""}
    <h3>What the colors mean</h3>
    ${guideTable(colors, ["Level", "Score"])}
    <p class="disease-guide-note">The number is weather pressure from 0 to 100. It is not the chance of infection and not a pesticide threshold.</p>
    <p class="disease-guide-note">The calculation uses Celsius. The forecast displays Fahrenheit. Hours are local time at your location. Forecast hours come from the National Weather Service. Recent observations come from the nearest NWS station, and earlier missing days come from NASA POWER. These formulas were adapted from a Japanese turf forecast. They are not a validated US model.</p>`;
}

function openGuide(id, kind, opener) {
  const guide = DISEASE_GUIDES[id];
  const modal = document.querySelector("#disease-guide");
  const titleEl = document.querySelector("#disease-guide-title");
  const bodyEl = document.querySelector("#disease-guide-body");
  if (!guide || !modal || !titleEl || !bodyEl) return;
  guideOpener = opener || null;
  titleEl.textContent =
    kind === "info" ? `${guide.name} — symptoms and control` : `${guide.name} — how this score is calculated`;
  bodyEl.innerHTML = kind === "info" ? guideInfoHtml(id, guide) : guideLogicHtml(guide, id);
  modal.hidden = false;
  document.body.classList.add("disease-guide-open");
  modal.querySelector(".disease-guide-close")?.focus();
}

function closeGuide() {
  const modal = document.querySelector("#disease-guide");
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  document.body.classList.remove("disease-guide-open");
  guideOpener?.focus();
  guideOpener = null;
}

resultEl?.addEventListener("click", (event) => {
  const infoButton = event.target.closest("[data-guide]");
  const logicButton = event.target.closest("[data-logic]");
  if (infoButton) {
    openGuide(infoButton.dataset.guide, "info", infoButton);
    return;
  }
  if (logicButton) openGuide(logicButton.dataset.logic, "logic", logicButton);
});

document.querySelector("#disease-guide")?.addEventListener("click", (event) => {
  if (event.target.closest("[data-close-guide]")) closeGuide();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeGuide();
});

function diseaseForecastBase() {
  const host = location.hostname;
  if (host === "127.0.0.1" || host === "localhost") {
    return "http://127.0.0.1:8790/";
  }
  return "https://turf-disease-forecast.pages.dev/";
}

function updateDiseaseMoreLink() {
  const link = document.querySelector("#disease-more-link");
  if (!link || !window.UsPortalSettings) return;

  const url = new URL(diseaseForecastBase());
  const place = window.UsPortalSettings.readPlace();
  const turf = window.UsPortalSettings.readTurf();
  if (place) {
    url.searchParams.set("from", "lawnera");
    url.searchParams.set("lat", String(place.lat));
    url.searchParams.set("lon", String(place.lon));
    if (place.placeName) url.searchParams.set("name", place.placeName);
    if (place.city) url.searchParams.set("city", place.city);
    if (place.state) url.searchParams.set("state", place.state);
    if (place.timeZone) url.searchParams.set("timeZone", place.timeZone);
    if (turf.warmGrass) url.searchParams.set("warmGrass", turf.warmGrass);
    if (turf.coolGrass) url.searchParams.set("coolGrass", turf.coolGrass);
    url.searchParams.set("overseed", turf.overseed === "Yes" ? "Yes" : "No");
  }
  link.href = url.toString();
}

updateDiseaseMoreLink();
loadForecast();
window.addEventListener("us-portal-settings-saved", () => {
  updateDiseaseMoreLink();
  loadForecast();
});
})();
