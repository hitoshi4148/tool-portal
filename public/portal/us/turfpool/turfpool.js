import {
  ANALYSIS_MAX_EDGE_PX,
  analyzeTurfImage,
  buildInitialSampleSlots,
  canvasToPreviewDataUrl,
  captureVideoFrameToCanvas,
  fileToAnalysisCanvas,
  formatMetricValue,
  indicesFromSlots,
  METRIC_IDS,
  METRIC_LABELS,
  PITCH_POINT_EXTRA_9,
  pitchPointOrder,
  POINT_LABELS,
  createSampleSlot,
} from "./analysis.js";

const MARKER_POS_5 = {
  tl: { left: "18%", top: "22%" },
  tr: { left: "82%", top: "22%" },
  c: { left: "50%", top: "50%" },
  bl: { left: "18%", top: "78%" },
  br: { left: "82%", top: "78%" },
};

const MARKER_POS_9 = {
  tl: { left: "10%", top: "14%" },
  tm: { left: "50%", top: "14%" },
  tr: { left: "90%", top: "14%" },
  ml: { left: "10%", top: "50%" },
  c: { left: "50%", top: "50%" },
  mr: { left: "90%", top: "50%" },
  bl: { left: "10%", top: "86%" },
  bm: { left: "50%", top: "86%" },
  br: { left: "90%", top: "86%" },
};

const MAP_LABELS = {
  tl: "NW",
  tm: "N",
  tr: "NE",
  ml: "W",
  c: "Center",
  mr: "E",
  bl: "SW",
  bm: "S",
  br: "SE",
};

const GUIDE = {
  vari: {
    meaning:
      "How lively the green looks compared with soil and dry color. Higher values usually mean stronger green turf. Lower values often mean more yellow, brown, or bare ground in the photo.",
    hint: "If two photos look alike but only one VARI value drops, check that both shots were taken from the same height and angle.",
    logic: "VARI = mean((G′ − R′) / (G′ + R′ − B′)), using only pixels where |G′ + R′ − B′| ≥ 0.02.",
  },
  exg: {
    meaning:
      "How strong the green looks. Higher values look greener. Lower or negative values look more yellow or soil-colored. Light and camera settings change this, so compare photos taken the same day.",
    hint: "Use the 3D map to see which spots look stronger or more tired.",
    logic: "ExG = mean(2G′ − R′ − B′), with R′, G′, and B′ scaled from 0 to 1.",
  },
  gcp: {
    meaning:
      "How much of the photo looks like green turf. Higher numbers mean more of the frame is grass. Soil, lines, feet, or leaves pull the number down. Around 80% or higher usually means the photo is mostly turf. Bare soil or lines can drop it below 20%.",
    hint: "Photograph a thin spot and a healthy spot from the same distance and angle, then compare.",
    logic: "GCP (%) = (pixels classed as turf / all pixels) × 100. Turf is judged in HSV: H 35–90, S 40–255, V 40–255.",
  },
  colorUniformity: {
    meaning:
      "How even the color is. Values near 100 mean the green is consistent. Mottling, stripes, shade, or mixed soil pull the number down.",
    hint: "Compare a cared-for area with a worn area, or the lawn before and after care, to see whether the color looks more even.",
    logic: "Color Uniformity = clip(1 − σ_G / 88, 0, 1) × 100, using green-channel variation on turf pixels, or the whole photo if no turf pixels are found.",
  },
  textureQuality: {
    meaning:
      "How smooth the surface looks. Higher values look smoother. Lower values show more grain, mowing marks, or roughness. Soft focus and different photo sizes change this, so keep the shooting method the same.",
    hint: "Useful after mowing, or when comparing a busy path with a quieter area.",
    logic: "Surface smoothness = clip(exp(−mean edge strength / 292), 0, 1) × 100.",
  },
};

const root = document.querySelector("#turfpool");
if (root) {
  void initTurfPool(root);
}

async function initTurfPool(rootEl) {
  const lawnEl = rootEl.querySelector("#turfpool-lawn");
  const spotsEl = rootEl.querySelector("#turfpool-spots");
  const statusEl = rootEl.querySelector("#turfpool-status");
  const poolBtn = rootEl.querySelector("#turfpool-open");
  const poolWrap = rootEl.querySelector("#turfpool-pool");
  const metricSelect = rootEl.querySelector("#turfpool-metric");
  const stageEl = rootEl.querySelector("#turfpool-stage");
  const legendEl = rootEl.querySelector("#turfpool-legend");
  const cameraDialog = rootEl.querySelector("#turfpool-camera");
  const cameraVideo = rootEl.querySelector("#turfpool-camera-video");
  const cameraStatus = rootEl.querySelector("#turfpool-camera-status");
  const cameraTitle = rootEl.querySelector("#turfpool-camera-title");
  const cameraShot = rootEl.querySelector("#turfpool-camera-shot");
  const cameraCancel = rootEl.querySelector("#turfpool-camera-cancel");
  const guideEl = rootEl.querySelector("#turfpool-guide");
  const poolNoteEl = rootEl.querySelector("#turfpool-pool-note");
  const modeInputs = rootEl.querySelectorAll('input[name="turfpool-mode"]');

  const slots = {};
  let pointMode = 5;
  let processing = false;
  let cameraSlot = null;
  let cameraStream = null;
  let poolView = null;
  let poolMetric = "vari";
  let showPool = false;

  function activeOrder() {
    return pitchPointOrder(pointMode);
  }

  function markerPos(id) {
    return pointMode === 9 ? MARKER_POS_9[id] : MARKER_POS_5[id];
  }

  METRIC_IDS.forEach((id) => {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = METRIC_LABELS[id];
    metricSelect.appendChild(option);
  });
  metricSelect.value = poolMetric;

  guideEl.innerHTML = METRIC_IDS.map((id) => {
    const g = GUIDE[id];
    return `<article class="turfpool-guide-card">
      <h4>${METRIC_LABELS[id]}</h4>
      <p>${g.meaning}</p>
      <p><strong>Hint.</strong> ${g.hint}</p>
      <p class="turfpool-guide-logic"><strong>How it is calculated.</strong> ${g.logic}</p>
    </article>`;
  }).join("");

  function allSample() {
    return activeOrder().every((id) => slots[id]?.isSample);
  }

  function poolReady() {
    return indicesFromSlots(slots, pointMode) != null;
  }

  function updateModeCopy() {
    lawnEl.classList.toggle("is-nine", pointMode === 9);
    lawnEl.setAttribute(
      "aria-label",
      pointMode === 9 ? "Nine photo spots" : "Five photo spots",
    );
    if (poolNoteEl) {
      poolNoteEl.textContent =
        pointMode === 9
          ? "The nine photos are spread across the lawn. Change Show to see color and height move. Drag to turn the map. Scroll or pinch to zoom."
          : "The five photos are spread across the lawn. Change Show to see color and height move. Drag to turn the map. Scroll or pinch to zoom.";
    }
    modeInputs.forEach((input) => {
      input.disabled = processing;
    });
  }

  function updateStatus() {
    const ready = poolReady();
    poolBtn.disabled = !ready;
    updateModeCopy();
    if (!ready) {
      statusEl.textContent = `Add a photo at all ${pointMode} spots to open the 3D map.`;
      return;
    }
    if (allSample()) {
      statusEl.textContent = `Sample photos are in place for all ${pointMode} spots. You can try the 3D map now, or replace them with photos from the lawn.`;
      return;
    }
    statusEl.textContent = `All ${pointMode} spots are ready. Open the 3D map to see the pattern across the lawn.`;
  }

  function metricsHtml(indices) {
    if (!indices) return "<p>No reading yet.</p>";
    return `<dl>${METRIC_IDS.map((id) => {
      const suffix = id === "gcp" ? "%" : "";
      return `<div><dt>${METRIC_LABELS[id]}</dt><dd>${formatMetricValue(id, indices[id])}${suffix}</dd></div>`;
    }).join("")}</dl>`;
  }

  function fillPreview(preview, slot) {
    preview.innerHTML = "";
    if (slot.previewUrl) {
      const img = document.createElement("img");
      img.src = slot.previewUrl;
      img.alt = `${slot.label} photo`;
      preview.appendChild(img);
    }
    if (slot.busy) {
      const busy = document.createElement("span");
      busy.className = "turfpool-busy";
      busy.textContent = "Reading…";
      preview.appendChild(busy);
    } else if (slot.previewUrl && !slot.isSample) {
      const check = document.createElement("span");
      check.className = "turfpool-check";
      check.setAttribute("aria-hidden", "true");
      check.textContent = "✓";
      preview.appendChild(check);
    }
  }

  function renderLawn() {
    lawnEl.innerHTML = "";
    spotsEl.innerHTML = "";
    activeOrder().forEach((id) => {
      const slot = slots[id];
      if (!slot) return;
      const pos = markerPos(id);
      const marker = document.createElement("div");
      marker.className = "turfpool-marker";
      marker.style.left = pos.left;
      marker.style.top = pos.top;

      const label = document.createElement("span");
      label.className = "turfpool-marker-label";
      label.textContent = MAP_LABELS[id];
      if (slot.isSample) {
        const badge = document.createElement("span");
        badge.className = "turfpool-sample-badge";
        badge.textContent = "Sample";
        label.appendChild(badge);
      }

      const preview = document.createElement("div");
      preview.className = "turfpool-preview";
      fillPreview(preview, slot);
      marker.append(label, preview);
      lawnEl.appendChild(marker);

      const row = document.createElement("div");
      row.className = "turfpool-spot";

      const rowPreview = document.createElement("div");
      rowPreview.className = "turfpool-preview";
      fillPreview(rowPreview, slot);

      const meta = document.createElement("div");
      meta.className = "turfpool-spot-meta";
      const name = document.createElement("p");
      name.className = "turfpool-spot-name";
      name.textContent = slot.label;
      if (slot.isSample) {
        const badge = document.createElement("span");
        badge.className = "turfpool-sample-badge";
        badge.textContent = "Sample";
        name.appendChild(badge);
      }
      meta.appendChild(name);

      const details = document.createElement("details");
      details.className = "turfpool-metrics";
      const summary = document.createElement("summary");
      summary.textContent = "Readings";
      const body = document.createElement("div");
      body.innerHTML = metricsHtml(slot.indices);
      details.append(summary, body);
      meta.appendChild(details);

      if (slot.error) {
        const err = document.createElement("p");
        err.className = "turfpool-error";
        err.textContent = slot.error;
        meta.appendChild(err);
      }

      const actions = document.createElement("div");
      actions.className = "turfpool-marker-actions";

      const takeBtn = document.createElement("button");
      takeBtn.type = "button";
      takeBtn.className = "turfpool-take";
      takeBtn.textContent = slot.isSample ? "Take photo" : "Retake";
      takeBtn.disabled = slot.busy || processing;
      takeBtn.addEventListener("click", () => openCamera(id));

      const fileLabel = document.createElement("label");
      fileLabel.className = "turfpool-file";
      fileLabel.textContent = "Choose file";
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "image/jpeg,image/png,image/webp";
      fileInput.disabled = slot.busy || processing;
      fileInput.setAttribute("aria-label", `Choose a photo file for ${slot.label}`);
      fileInput.addEventListener("change", () => {
        const file = fileInput.files?.[0];
        fileInput.value = "";
        void handleFile(id, file);
      });
      fileLabel.appendChild(fileInput);
      actions.append(takeBtn, fileLabel);

      row.append(rowPreview, meta, actions);
      spotsEl.appendChild(row);
    });
    updateStatus();
  }

  function setSlot(id, patch) {
    slots[id] = { ...slots[id], ...patch };
  }

  function failSlot(id, error) {
    let msg = error instanceof Error ? error.message : String(error);
    if (/memory|allocation|ImageBitmap|OutOfMemory|canvas/i.test(msg)) {
      msg =
        "This device is short on memory. Close other apps and tabs, then photograph one spot at a time.";
    }
    setSlot(id, {
      busy: false,
      indices: null,
      previewUrl: null,
      error: msg,
      isSample: false,
    });
    if (showPool) closePool();
    renderLawn();
  }

  function applyCanvas(id, canvas) {
    const indices = analyzeTurfImage(canvas);
    const previewUrl = canvasToPreviewDataUrl(canvas);
    setSlot(id, {
      busy: false,
      indices,
      previewUrl,
      error: null,
      isSample: false,
    });
    renderLawn();
    if (showPool) {
      const payload = indicesFromSlots(slots, pointMode);
      if (payload && poolView) poolView.setData(payload, poolMetric, pointMode);
      else closePool();
    }
  }

  async function handleFile(id, file) {
    if (!file || processing) return;
    processing = true;
    setSlot(id, { busy: true, error: null });
    renderLawn();
    try {
      const canvas = await fileToAnalysisCanvas(file);
      applyCanvas(id, canvas);
    } catch (error) {
      failSlot(id, error);
    } finally {
      processing = false;
      renderLawn();
    }
  }

  function stopCamera() {
    cameraStream?.getTracks().forEach((track) => track.stop());
    cameraStream = null;
    cameraVideo.srcObject = null;
  }

  async function openCamera(id) {
    cameraSlot = id;
    cameraTitle.textContent = `Photograph ${POINT_LABELS[id]}`;
    cameraStatus.textContent = "Starting the camera…";
    cameraShot.disabled = true;
    cameraDialog.hidden = false;
    document.body.classList.add("turfpool-camera-open");

    if (!navigator.mediaDevices?.getUserMedia) {
      cameraStatus.textContent =
        "This browser cannot open the in-page camera. Use the camera or file prompt if it appears, or Choose file.";
      openCaptureFallback(id);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 640, max: 960 },
          height: { ideal: 480, max: 720 },
        },
        audio: false,
      });
      cameraStream = stream;
      cameraVideo.srcObject = stream;
      await cameraVideo.play();
      cameraStatus.textContent =
        "The photo stays in this browser. Hold the camera over the turf and take the shot.";
      cameraShot.disabled = false;
    } catch (error) {
      const msg = error instanceof Error ? error.message : "";
      cameraStatus.textContent = /NotAllowed|Permission/i.test(msg)
        ? "Camera use was not allowed. Close this panel and use Choose file."
        : "The camera could not start. Close this panel and use Choose file.";
    }
  }

  function openCaptureFallback(id) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.setAttribute("capture", "environment");
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      closeCamera();
      void handleFile(id, file);
    });
    input.click();
  }

  function closeCamera() {
    stopCamera();
    cameraDialog.hidden = true;
    cameraSlot = null;
    document.body.classList.remove("turfpool-camera-open");
  }

  cameraCancel.addEventListener("click", closeCamera);
  cameraShot.addEventListener("click", () => {
    if (!cameraSlot || cameraShot.disabled) return;
    try {
      const canvas = captureVideoFrameToCanvas(cameraVideo, ANALYSIS_MAX_EDGE_PX);
      const id = cameraSlot;
      closeCamera();
      processing = true;
      setSlot(id, { busy: true, error: null });
      renderLawn();
      try {
        applyCanvas(id, canvas);
      } catch (error) {
        failSlot(id, error);
      } finally {
        processing = false;
        renderLawn();
      }
    } catch (error) {
      cameraStatus.textContent =
        error instanceof Error ? error.message : "The photo could not be taken.";
    }
  });

  async function openPool() {
    const payload = indicesFromSlots(slots, pointMode);
    if (!payload) return;
    showPool = true;
    poolWrap.hidden = false;
    poolBtn.textContent = "3D map is open";
    if (!poolView) {
      stageEl.textContent = "Loading the 3D map…";
      try {
        const { createPoolView } = await import("./pool3d.js");
        stageEl.textContent = "";
        poolView = createPoolView(stageEl, legendEl);
      } catch (error) {
        stageEl.textContent =
          "The 3D map could not start in this browser. The photo readings above are still available.";
        return;
      }
    }
    poolView.setData(payload, poolMetric, pointMode);
    poolWrap.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function closePool() {
    showPool = false;
    poolWrap.hidden = true;
    poolBtn.textContent = "Open 3D map";
  }

  poolBtn.addEventListener("click", () => {
    void openPool();
  });

  metricSelect.addEventListener("change", () => {
    poolMetric = metricSelect.value;
    const payload = indicesFromSlots(slots, pointMode);
    if (payload && poolView) poolView.setData(payload, poolMetric, pointMode);
  });

  async function applyModeChange(nextMode) {
    if (nextMode === pointMode || processing) return;
    if (cameraSlot) closeCamera();
    pointMode = nextMode;
    if (nextMode === 9) {
      processing = true;
      for (const id of PITCH_POINT_EXTRA_9) {
        if (!slots[id]) {
          slots[id] = {
            pointId: id,
            label: POINT_LABELS[id],
            previewUrl: null,
            indices: null,
            error: null,
            busy: true,
            isSample: true,
          };
        }
      }
      renderLawn();
      statusEl.textContent = "Loading sample photos…";
      try {
        for (const id of PITCH_POINT_EXTRA_9) {
          if (slots[id]?.busy) slots[id] = await createSampleSlot(id);
        }
      } catch (error) {
        statusEl.textContent =
          error instanceof Error
            ? error.message
            : "The sample photos could not be loaded.";
        processing = false;
        renderLawn();
        return;
      }
      processing = false;
    } else {
      for (const id of PITCH_POINT_EXTRA_9) {
        delete slots[id];
      }
    }
    renderLawn();
    if (showPool) {
      const payload = indicesFromSlots(slots, pointMode);
      if (payload && poolView) poolView.setData(payload, poolMetric, pointMode);
      else closePool();
    }
  }

  modeInputs.forEach((input) => {
    input.addEventListener("change", () => {
      if (!input.checked) return;
      void applyModeChange(Number(input.value));
    });
  });

  poolBtn.disabled = true;
  statusEl.textContent = "Loading sample photos…";
  try {
    Object.assign(slots, await buildInitialSampleSlots());
  } catch (error) {
    statusEl.textContent =
      error instanceof Error
        ? error.message
        : "The sample photos could not be loaded.";
    return;
  }
  renderLawn();
}
