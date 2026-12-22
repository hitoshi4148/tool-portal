(() => {
const missingEl = document.querySelector("#gp-missing");
const errorEl = document.querySelector("#gp-error");
const loadingEl = document.querySelector("#gp-loading");
const resultEl = document.querySelector("#gp-result");

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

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

const GP_SERIES_COLORS = {
  warm: "#c45c12",
  cool: "#1f6b45",
  warmDefault: "#d9894a",
  coolDefault: "#6aa07e",
};

function showError(message) {
  if (!errorEl) return;
  errorEl.hidden = !message;
  errorEl.textContent = message || "";
}

function setLoading(isLoading) {
  if (loadingEl) loadingEl.hidden = !isLoading;
}

function cToF(celsius) {
  return (celsius * 9) / 5 + 32;
}

function varianceToF(celsius) {
  return (celsius * 9) / 5;
}

function localDateParts(timeZone, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const read = (type) => Number(parts.find((part) => part.type === type)?.value);
  return { year: read("year"), month: read("month"), day: read("day") };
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
  if (points.length === 0) return "";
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

function getTodayChartX(padLeft, chartWidth, timeZone) {
  const { year, month, day } = localDateParts(timeZone);
  const start = Date.UTC(year, 0, 1);
  const current = Date.UTC(year, month - 1, day);
  const dayOfYear = Math.round((current - start) / 86400000);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const lastDay = leap ? 365 : 364;
  const progress = Math.min(1, Math.max(0, dayOfYear / lastDay));
  return padLeft + progress * chartWidth;
}

function formatTodayChartLabel(timeZone) {
  const { month, day } = localDateParts(timeZone);
  return `${MONTH_LABELS[month - 1]} ${day}`;
}

function buildTodayAnnotationSvg(padLeft, padTop, chartWidth, chartHeight, timeZone) {
  const x = getTodayChartX(padLeft, chartWidth, timeZone);
  const label = formatTodayChartLabel(timeZone);
  const lineBottom = padTop + chartHeight;
  const labelBoxHeight = 13;
  const labelGap = 4;
  const labelBoxTop = Math.max(2, padTop - labelGap - labelBoxHeight);
  const labelTextY = labelBoxTop + labelBoxHeight - 3;
  const labelWidth = 42;
  const labelX = Math.min(
    padLeft + chartWidth - labelWidth / 2,
    Math.max(padLeft + labelWidth / 2, x)
  );

  return `<g class="gp-today-annotation" aria-label="Today ${label}">
    <line x1="${x.toFixed(1)}" y1="${padTop.toFixed(1)}" x2="${x.toFixed(1)}" y2="${lineBottom.toFixed(1)}" class="gp-today-line"></line>
    <rect x="${(labelX - labelWidth / 2).toFixed(1)}" y="${labelBoxTop.toFixed(1)}" width="${labelWidth}" height="${labelBoxHeight}" rx="3" class="gp-today-label-bg"></rect>
    <text x="${labelX.toFixed(1)}" y="${labelTextY.toFixed(1)}" class="gp-today-label" text-anchor="middle">${label}</text>
  </g>`;
}

function buildGpChartSvg(data, timeZone) {
  const width = 640;
  const height = 188;
  const padLeft = 36;
  const padRight = 10;
  const padTop = 18;
  const padBottom = 24;
  const chartWidth = width - padLeft - padRight;
  const chartHeight = height - padTop - padBottom;

  const gridLines = [0, 0.5, 1]
    .map((tick) => {
      const y = padTop + chartHeight - tick * chartHeight;
      const label = `${Math.round(tick * 100)}%`;
      return `<line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${(padLeft + chartWidth).toFixed(1)}" y2="${y.toFixed(1)}" class="gp-grid-line"></line>
        <text x="${padLeft - 6}" y="${(y + 4).toFixed(1)}" class="gp-axis-label" text-anchor="end">${label}</text>`;
    })
    .join("");

  const monthTicks = MONTH_LABELS.map((label, index) => {
    const x = padLeft + (index / 11) * chartWidth;
    return `<text x="${x.toFixed(1)}" y="${(height - 8).toFixed(1)}" class="gp-month-label" text-anchor="middle">${label}</text>`;
  }).join("");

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
              if (point.value === null || Number.isNaN(point.value)) return "";
              const percent = Math.round(point.value * 100);
              return `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="3" class="${style.pointClass}"></circle>
                <title>${escapeHtml(series.label)} ${MONTH_NAMES[point.month - 1]}: ${percent}%</title>`;
            })
            .join("")
        : "";
      return `<path d="${curvePath}" class="gp-line ${style.lineClass}"></path>${markers}`;
    })
    .join("");

  const monthHits = MONTH_NAMES.map((label, index) => {
    const x = padLeft + (index / 11) * chartWidth;
    const hitW = chartWidth / 11;
    const hitX = Math.max(0, x - hitW / 2);
    const hitRight = Math.min(width, x + hitW / 2);
    const temp = data.monthlyTemperatures[index];
    const payload = escapeHtml(
      JSON.stringify({
        label,
        temp: temp === null || Number.isNaN(temp) ? "—" : `${cToF(temp).toFixed(1)}°F`,
        rows: data.series.map((series) => {
          const gp = series.monthlyGp[index];
          return {
            name: series.label,
            color: GP_SERIES_COLORS[series.key] || GP_SERIES_COLORS.warm,
            score: gp === null || Number.isNaN(gp) ? null : Math.round(gp * 100),
          };
        }),
      })
    );
    return `<rect class="gp-month-hit" data-month="${payload}" x="${hitX.toFixed(1)}" y="0" width="${(hitRight - hitX).toFixed(1)}" height="${height}" fill="transparent" pointer-events="all" aria-label="${escapeHtml(label)} growth potential"></rect>`;
  }).join("");

  return `<svg class="gp-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Growth Potential chart">
    ${gridLines}
    ${seriesPaths}
    ${buildTodayAnnotationSvg(padLeft, padTop, chartWidth, chartHeight, timeZone)}
    ${monthTicks}
    ${monthHits}
  </svg>`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderGpChart(data, timeZone) {
  const legendHtml = data.series
    .map((series) => {
      const style = GP_SERIES_STYLES[series.key] ?? GP_SERIES_STYLES.warm;
      return `<span class="gp-legend-item ${style.legendClass}">${escapeHtml(series.label)}</span>`;
    })
    .join("");

  const tableHeaders = data.series
    .map((series) => `<th>${escapeHtml(series.label)}</th>`)
    .join("");

  const gpTableRows = data.monthlyTemperatures
    .map((temp, index) => {
      const tempText = temp === null ? "—" : `${cToF(temp).toFixed(1)}°F`;
      const gpCells = data.series
        .map((series) => {
          const gp = series.monthlyGp[index];
          const gpText = gp === null ? "—" : `${Math.round(gp * 100)}%`;
          return `<td>${gpText}</td>`;
        })
        .join("");
      return `<tr>
        <td>${MONTH_NAMES[index]}</td>
        <td>${tempText}</td>
        ${gpCells}
      </tr>`;
    })
    .join("");

  const footerText = data.series
    .map(
      (series) =>
        `${series.label} optimum ${cToF(series.optimum).toFixed(0)}°F / variance ${varianceToF(series.variance).toFixed(1)}°F`
    )
    .join(" — ");

  resultEl.innerHTML = `<div class="gp-chart-panel">
    <p class="gp-chart-subtitle">${data.year} monthly average temperature</p>
    <div class="gp-chart-legend">${legendHtml}</div>
    <div class="gp-chart-body">
      <div class="gp-chart-plot">
        ${buildGpChartSvg(data, timeZone)}
        <div class="gp-chart-hover" hidden></div>
      </div>
    </div>
    <details class="gp-chart-details">
      <summary>Monthly data</summary>
      <div class="gp-chart-table-wrap">
        <table class="gp-chart-table">
          <thead>
            <tr><th>Month</th><th>Temp</th>${tableHeaders}</tr>
          </thead>
          <tbody>${gpTableRows}</tbody>
        </table>
      </div>
    </details>
    <p class="gp-chart-footer">${escapeHtml(footerText)}</p>
    <p class="gp-chart-note">Last year's monthly averages come from NASA POWER. The curve shows how temperature favors growth. It is not a measurement of how much the grass actually grew.</p>
  </div>`;
  resultEl.hidden = false;
}

function showGpHover(hit) {
  const plot = hit.closest(".gp-chart-plot");
  const tip = plot && plot.querySelector(".gp-chart-hover");
  if (!plot || !tip) return;

  let month;
  try {
    month = JSON.parse(hit.dataset.month || "");
  } catch (error) {
    return;
  }

  const rows = (month.rows || [])
    .map((row) => {
      const score = row.score == null || Number.isNaN(Number(row.score)) ? "—" : `${Math.round(Number(row.score))}%`;
      return `<li><i style="background:${escapeHtml(row.color)}"></i><span>${escapeHtml(row.name)}</span><strong>${score}</strong></li>`;
    })
    .join("");
  tip.innerHTML = `<p class="gp-chart-hover-month">${escapeHtml(month.label || "")}</p>
    <p class="gp-chart-hover-temp">${escapeHtml(month.temp || "—")}</p>
    <ul>${rows}</ul>`;
  tip.hidden = false;
  plot.querySelectorAll(".gp-month-hit.is-active").forEach((node) => node.classList.remove("is-active"));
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

function hideGpHover(root) {
  root.querySelectorAll(".gp-chart-hover").forEach((tip) => {
    tip.hidden = true;
  });
  root.querySelectorAll(".gp-month-hit.is-active").forEach((node) => node.classList.remove("is-active"));
}

function bindGpHover(root) {
  if (!root || root.dataset.gpHover === "1") return;
  root.dataset.gpHover = "1";
  root.addEventListener("pointerover", (event) => {
    const hit = event.target.closest(".gp-month-hit");
    if (!hit || !root.contains(hit)) return;
    showGpHover(hit);
  });
  root.addEventListener("pointerout", (event) => {
    const hit = event.target.closest(".gp-month-hit");
    if (!hit) return;
    const next =
      event.relatedTarget && event.relatedTarget.closest
        ? event.relatedTarget.closest(".gp-month-hit")
        : null;
    if (next && root.contains(next)) return;
    hideGpHover(root);
  });
  root.addEventListener("pointerdown", (event) => {
    const hit = event.target.closest(".gp-month-hit");
    if (!hit || !root.contains(hit)) {
      hideGpHover(root);
      return;
    }
    showGpHover(hit);
  });
}

async function resolveTimeZone(place) {
  if (place.timeZone) return place.timeZone;
  if (place.fromPortal) return "Asia/Tokyo";
  const response = await fetch(
    `/portal/us/api/place?lat=${encodeURIComponent(place.lat)}&lon=${encodeURIComponent(place.lon)}`
  );
  const data = await response.json();
  if (!response.ok || !data.success || !data.timeZone) {
    throw new Error(data.error || "The time zone for this point could not be loaded.");
  }
  return data.timeZone;
}

async function loadGrowthPotential() {
  if (!resultEl) return;
  showError("");
  if (missingEl) missingEl.hidden = true;
  resultEl.hidden = true;
  resultEl.innerHTML = "";

  const place = window.UsPortalSettings.readWeatherPlace();
  if (!place) {
    if (missingEl) missingEl.hidden = false;
    setLoading(false);
    return;
  }

  setLoading(true);
  try {
    const timeZone = await resolveTimeZone(place);
    const turf = window.UsPortalSettings.readTurf();
    const params = new URLSearchParams({
      lat: String(place.lat),
      lon: String(place.lon),
      timeZone,
      warmGrass: turf.warmGrass || "Unspecified",
      coolGrass: turf.coolGrass || "Unspecified",
    });
    const response = await fetch(`/portal/us/api/growth-potential?${params.toString()}`, {
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.error || "Growth potential could not be loaded.");
    }
    renderGpChart(data, timeZone);
  } catch (error) {
    showError(error instanceof Error ? error.message : "Growth potential could not be loaded.");
  } finally {
    setLoading(false);
  }
}

bindGpHover(resultEl);
loadGrowthPotential();
window.addEventListener("us-portal-settings-saved", loadGrowthPotential);
})();
