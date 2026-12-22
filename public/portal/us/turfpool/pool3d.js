import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import {
  formatMetricValue,
  formatMetricValueShort,
  interpolateMetricAt,
  METRIC_LABELS,
  minMaxNormalize,
  pitchPointOrder,
  poolMetricMinMax,
} from "./analysis.js";

const POOL_PLANE_SEGMENTS_X = 40;
const POOL_PLANE_SEGMENTS_Y = 28;
const POOL_PLANE_W = 3.2;
const POOL_PLANE_H = 2;
const POOL_METRIC_DEPTH_AMPLITUDE = 0.4;
const POOL_FLOOR_LINE_Z = 0.004;
const POOL_WATER_SURFACE_BASE = 0.068;
const POOL_TEXTURE_ROUGH_DISPLACE = 0.06;
const POOL_HEAT_LOW = "#dc2626";
const POOL_HEAT_MID = "#facc15";
const POOL_HEAT_HIGH = "#06b6d4";

function poolHeatColor(t) {
  const clamped = Math.min(1, Math.max(0, t));
  const low = new THREE.Color(POOL_HEAT_LOW);
  const mid = new THREE.Color(POOL_HEAT_MID);
  const high = new THREE.Color(POOL_HEAT_HIGH);
  const c = new THREE.Color();
  if (clamped < 0.5) {
    c.lerpColors(low, mid, clamped * 2);
  } else {
    c.lerpColors(mid, high, (clamped - 0.5) * 2);
  }
  return c;
}

function metricByPoint(indicesByPoint, metric, mode) {
  return pitchPointOrder(mode).reduce((acc, id) => {
    const idx = indicesByPoint[id];
    if (idx) acc[id] = idx[metric];
    return acc;
  }, {});
}

function buildWaterGeometry(indicesByPoint, metric, mode) {
  const geo = new THREE.PlaneGeometry(
    POOL_PLANE_W,
    POOL_PLANE_H,
    POOL_PLANE_SEGMENTS_X,
    POOL_PLANE_SEGMENTS_Y,
  );
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const order = pitchPointOrder(mode);
  const byPoint = metricByPoint(indicesByPoint, metric, mode);
  const vals = order.map((id) => byPoint[id]).filter(
    (x) => typeof x === "number",
  );
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const isTexture = metric === "textureQuality";

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const ly = pos.getY(i);
    const u = lx / POOL_PLANE_W + 0.5;
    const v = 1 - (ly / POOL_PLANE_H + 0.5);
    const raw = interpolateMetricAt(u, v, byPoint, mode);
    const norm = minMaxNormalize(raw, minV, maxV);
    const c = poolHeatColor(norm);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;

    let z = POOL_WATER_SURFACE_BASE + norm * POOL_METRIC_DEPTH_AMPLITUDE;
    if (isTexture) {
      const rough = 1 - norm;
      z +=
        Math.sin(lx * 38) *
        Math.cos(ly * 38) *
        rough *
        POOL_TEXTURE_ROUGH_DISPLACE;
    }
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function lineFromPoints(points, color, opacity) {
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.Line(geo, mat);
}

/** IFAB 105×68 m pitch mapped onto the pool rectangle. Goals sit on the short ends. */
function pitchPoint(sx, sy, z) {
  return new THREE.Vector3(
    (sx / 105 - 0.5) * POOL_PLANE_W,
    (sy / 68 - 0.5) * POOL_PLANE_H,
    z,
  );
}

function rectLoop(sx0, sy0, w, h, z) {
  return [
    pitchPoint(sx0, sy0, z),
    pitchPoint(sx0 + w, sy0, z),
    pitchPoint(sx0 + w, sy0 + h, z),
    pitchPoint(sx0, sy0 + h, z),
    pitchPoint(sx0, sy0, z),
  ];
}

function circlePoints(cx, cy, radius, z, segs = 72) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    pts.push(pitchPoint(cx + radius * Math.cos(t), cy + radius * Math.sin(t), z));
  }
  return pts;
}

function arcPoints(cx, cy, radius, start, end, z, segs = 28) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = start + ((end - start) * i) / segs;
    pts.push(pitchPoint(cx + radius * Math.cos(t), cy + radius * Math.sin(t), z));
  }
  return pts;
}

function addSpot(group, sx, sy, z) {
  const r = 0.28;
  group.add(lineFromPoints(circlePoints(sx, sy, r, z, 20), 0xffffff, 0.62));
}

function addPitchMarkings(group) {
  const z = POOL_FLOOR_LINE_Z;
  const paDepth = 16.5;
  const paWidth = 40.32;
  const gaDepth = 5.5;
  const gaWidth = 18.32;
  const paY = (68 - paWidth) / 2;
  const gaY = (68 - gaWidth) / 2;
  const penaltySpot = 11;
  const arcR = 9.15;
  const line = 0.58;

  group.add(lineFromPoints(rectLoop(0, 0, 105, 68, z), 0xffffff, 0.7));
  group.add(lineFromPoints([pitchPoint(52.5, 0, z), pitchPoint(52.5, 68, z)], 0xffffff, line));
  group.add(lineFromPoints(circlePoints(52.5, 34, 9.15, z), 0xffffff, line));
  addSpot(group, 52.5, 34, z);

  group.add(lineFromPoints(rectLoop(0, paY, paDepth, paWidth, z), 0xffffff, line));
  group.add(lineFromPoints(rectLoop(105 - paDepth, paY, paDepth, paWidth, z), 0xffffff, line));
  group.add(lineFromPoints(rectLoop(0, gaY, gaDepth, gaWidth, z), 0xffffff, line));
  group.add(lineFromPoints(rectLoop(105 - gaDepth, gaY, gaDepth, gaWidth, z), 0xffffff, line));

  addSpot(group, penaltySpot, 34, z);
  addSpot(group, 105 - penaltySpot, 34, z);

  const leftJoin = Math.acos((paDepth - penaltySpot) / arcR);
  group.add(
    lineFromPoints(arcPoints(penaltySpot, 34, arcR, -leftJoin, leftJoin, z), 0xffffff, line),
  );
  group.add(
    lineFromPoints(
      arcPoints(105 - penaltySpot, 34, arcR, Math.PI - leftJoin, Math.PI + leftJoin, z),
      0xffffff,
      line,
    ),
  );
}

function waterSurfaceZForNorm(norm) {
  return POOL_WATER_SURFACE_BASE + norm * POOL_METRIC_DEPTH_AMPLITUDE;
}

function addCornerRuler(group, u, v, marks, spineTopZ) {
  const x = (u - 0.5) * POOL_PLANE_W;
  const y = (0.5 - v) * POOL_PLANE_H;
  const zFloor = POOL_FLOOR_LINE_Z;
  const tick = 0.078;
  group.add(
    lineFromPoints(
      [new THREE.Vector3(x, y, zFloor), new THREE.Vector3(x, y, spineTopZ)],
      0xe2ecf5,
      0.88,
    ),
  );
  for (const mark of marks) {
    group.add(
      lineFromPoints(
        [
          new THREE.Vector3(x - tick, y, mark.z),
          new THREE.Vector3(x + tick, y, mark.z),
        ],
        0xe2ecf5,
        0.88,
      ),
    );
    group.add(
      lineFromPoints(
        [
          new THREE.Vector3(x, y - tick, mark.z),
          new THREE.Vector3(x, y + tick, mark.z),
        ],
        0xe2ecf5,
        0.88,
      ),
    );
  }
}

function addDepthRulers(group, indicesByPoint, metric, mode) {
  const { min, max } = poolMetricMinMax(indicesByPoint, metric, mode);
  const mid = (min + max) / 2;
  const suffix = metric === "gcp" ? "%" : "";
  const marks = [
    { z: waterSurfaceZForNorm(0), text: `${formatMetricValueShort(metric, min)}${suffix}` },
    { z: waterSurfaceZForNorm(0.5), text: `${formatMetricValueShort(metric, mid)}${suffix}` },
    { z: waterSurfaceZForNorm(1), text: `${formatMetricValueShort(metric, max)}${suffix}` },
  ];
  const spineTopZ =
    marks[marks.length - 1].z + Math.max(0.02, POOL_METRIC_DEPTH_AMPLITUDE * 0.06);
  addCornerRuler(group, 0, 0, marks, spineTopZ);
  addCornerRuler(group, 1, 0, marks, spineTopZ);
  addCornerRuler(group, 1, 1, marks, spineTopZ);
  addCornerRuler(group, 0, 1, marks, spineTopZ);
  return marks;
}

function disposeObject(obj) {
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}

export function createPoolView(container, legendEl) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x163d2a);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 2.2, 2.4);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.className = "turfpool-canvas";
  container.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.1);
  key.position.set(4, 6, 2);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.35);
  fill.position.set(-3, 2, -2);
  scene.add(fill);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(POOL_PLANE_W, POOL_PLANE_H),
    new THREE.MeshStandardMaterial({
      color: 0x0c1f14,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const markings = new THREE.Group();
  markings.rotation.x = -Math.PI / 2;
  addPitchMarkings(markings);
  scene.add(markings);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 1.4;
  controls.maxDistance = 6;
  controls.maxPolarAngle = Math.PI / 2.05;

  let water = null;
  let rulers = null;
  let frame = 0;
  let running = true;

  function resize() {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function updateLegend(indicesByPoint, metric, mode) {
    if (!legendEl) return;
    const { min, max } = poolMetricMinMax(indicesByPoint, metric, mode);
    const suffix = metric === "gcp" ? "%" : "";
    const photoWord = mode === 9 ? "nine" : "five";
    legendEl.innerHTML = `
      <span class="turfpool-legend-name">${METRIC_LABELS[metric]}</span>
      <span class="turfpool-legend-high">${formatMetricValue(metric, max)}${suffix}</span>
      <span class="turfpool-legend-bar" aria-hidden="true"></span>
      <span class="turfpool-legend-low">${formatMetricValue(metric, min)}${suffix}</span>
      <span class="turfpool-legend-note">Low to high, scaled to these ${photoWord} photos</span>
    `;
  }

  function setData(indicesByPoint, metric, mode = 5) {
    if (water) {
      scene.remove(water);
      water.geometry.dispose();
      water.material.dispose();
      water = null;
    }
    if (rulers) {
      scene.remove(rulers);
      disposeObject(rulers);
      rulers = null;
    }

    const geometry = buildWaterGeometry(indicesByPoint, metric, mode);
    water = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.48,
        roughness: 0.26,
        metalness: 0.1,
        depthWrite: false,
      }),
    );
    water.rotation.x = -Math.PI / 2;
    water.renderOrder = 8;
    scene.add(water);

    rulers = new THREE.Group();
    rulers.rotation.x = -Math.PI / 2;
    addDepthRulers(rulers, indicesByPoint, metric, mode);
    scene.add(rulers);
    updateLegend(indicesByPoint, metric, mode);
  }

  function tick() {
    if (!running) return;
    frame = requestAnimationFrame(tick);
    controls.update();
    renderer.render(scene, camera);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  tick();

  return {
    setData,
    destroy() {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      if (water) {
        water.geometry.dispose();
        water.material.dispose();
      }
      if (rulers) disposeObject(rulers);
      floor.geometry.dispose();
      floor.material.dispose();
      disposeObject(markings);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
