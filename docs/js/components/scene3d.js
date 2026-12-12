/**
 * FoodWise 3D — Hardware-Friendly Pure-JS 3D Projection & Scene Engine
 * Zero external CDN dependencies (runs 100% offline & on GitHub Pages).
 */

import { is3DEnabled, get3DFxMode } from "./tilt3d.js";

const activeCleanupFns = new Map();

export function destroyScene(canvasId) {
  const fn = activeCleanupFns.get(canvasId);
  if (fn) {
    fn();
    activeCleanupFns.delete(canvasId);
  }
}

export function destroyAllScenes() {
  for (const fn of activeCleanupFns.values()) {
    try {
      fn();
    } catch {
      // ignore cleanup errors
    }
  }
  activeCleanupFns.clear();
}

function setupHiDPICanvas(canvas) {
  const host = canvas.parentElement || canvas;
  const rect = host.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.min(4096, Math.round(rect.width || host.clientWidth || 300)));
  const height = Math.max(1, Math.min(4096, Math.round(rect.height || host.clientHeight || 200)));
  const targetW = Math.round(width * dpr);
  const targetH = Math.round(height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height };
}

function rotatePoint3D(p, pitch, yaw, roll = 0) {
  let { x, y, z } = p;

  // Yaw around Y
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy - z * sy;
  const z1 = x * sy + z * cy;
  x = x1;
  z = z1;

  // Pitch around X
  const cx = Math.cos(pitch);
  const sx = Math.sin(pitch);
  const y2 = y * cx - z * sx;
  const z2 = y * sx + z * cx;
  y = y2;
  z = z2;

  if (roll) {
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const x3 = x * cr - y * sr;
    const y3 = x * sr + y * cr;
    x = x3;
    y = y3;
  }

  return { x, y, z };
}

function project3D(p, cx, cy, fov = 420, dist = 340) {
  const denom = Math.max(40, dist + p.z);
  const scale = fov / denom;
  return {
    x: cx + p.x * scale,
    y: cy + p.y * scale,
    scale,
    z: p.z,
  };
}

function isDarkTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark";
}

/* ==========================================================================
   1. Dashboard 3D Eco-Globe
   ========================================================================== */

export function mountEcoGlobe3D(canvas, { score = 88, label = "Eco Score" } = {}) {
  if (!canvas) return null;
  const id = canvas.id || `eco-${Math.random()}`;
  destroyScene(id);

  // Build sphere Fibonacci points + orbital ring points
  const points = [];
  const count = 72;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    points.push({
      x: Math.cos(theta) * radiusAtY * 44,
      y: y * 44,
      z: Math.sin(theta) * radiusAtY * 44,
      type: i % 9 === 0 ? "accent" : "node",
    });
  }

  const ringPoints = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ringPoints.push({
      x: Math.cos(a) * 62,
      y: Math.sin(a) * 14,
      z: Math.sin(a) * 62,
    });
  }

  let yaw = 0.4;
  let pitch = 0.25;
  let velYaw = 0.009;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let rafId = null;
  let destroyed = false;

  const onDown = (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    yaw += dx * 0.012;
    pitch = Math.max(-1.1, Math.min(1.1, pitch + dy * 0.01));
    velYaw = dx * 0.002;
  };
  const onUp = () => {
    dragging = false;
  };

  canvas.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);

  const renderFrame = (time) => {
    if (destroyed) return;
    if (document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
      return;
    }

    const { ctx, width, height } = setupHiDPICanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2 - 4;
    const fxEnabled = is3DEnabled();
    const dark = isDarkTheme();

    if (fxEnabled && !dragging) {
      yaw += velYaw * 0.15 + (get3DFxMode() === "subtle" ? 0.004 : 0.0085);
      velYaw *= 0.94;
    }

    // Ambient core glow
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 56);
    grad.addColorStop(0, dark ? "rgba(16, 185, 129, 0.35)" : "rgba(5, 150, 105, 0.24)");
    grad.addColorStop(1, "rgba(16, 185, 129, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.fill();

    // Project orbital ring
    const ringProj = ringPoints.map((p, idx) => {
      const rp = rotatePoint3D(p, pitch + 0.3, yaw * 1.4, 0.22);
      const pr = project3D(rp, cx, cy, 260, 220);
      return { ...pr, idx };
    });

    ctx.lineWidth = 1.25;
    for (let i = 0; i < ringProj.length; i++) {
      const a = ringProj[i];
      const b = ringProj[(i + 1) % ringProj.length];
      const alpha = a.z < 0 ? 0.52 : 0.16;
      ctx.strokeStyle = dark
        ? `rgba(110, 231, 183, ${alpha})`
        : `rgba(5, 150, 105, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Project globe nodes and draw nearest mesh connections
    const projected = points.map((p) => {
      const r = rotatePoint3D(p, pitch, yaw);
      const pr = project3D(r, cx, cy, 260, 220);
      return { ...pr, type: p.type };
    });

    projected.sort((a, b) => b.z - a.z);

    // Subtle latitude/longitude connections for front-facing nodes
    ctx.lineWidth = 0.8;
    for (let i = 0; i < projected.length; i++) {
      const a = projected[i];
      if (a.z > 22) continue;
      for (let j = i + 1; j < projected.length; j++) {
        const b = projected[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 360) {
          const depthAlpha = Math.max(0.05, 0.26 - (a.z + 44) / 260);
          ctx.strokeStyle = dark
            ? `rgba(52, 211, 153, ${depthAlpha})`
            : `rgba(4, 120, 87, ${depthAlpha})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    // Draw sphere nodes
    const pulse = 1 + Math.sin(time * 0.004) * 0.16;
    for (const pt of projected) {
      const depthNorm = Math.max(0.18, Math.min(1, (60 - pt.z) / 100));
      const r = (pt.type === "accent" ? 3.2 * pulse : 1.9) * pt.scale * 0.82;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(1, r), 0, Math.PI * 2);
      if (pt.type === "accent") {
        ctx.fillStyle = `rgba(245, 158, 11, ${Math.min(1, depthNorm + 0.15)})`;
      } else {
        ctx.fillStyle = dark
          ? `rgba(52, 211, 153, ${depthNorm})`
          : `rgba(5, 150, 105, ${depthNorm})`;
      }
      ctx.fill();
    }

    // Center score pill inside 3D globe
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 18px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillStyle = dark ? "#ecfdf5" : "#064e3b";
    ctx.fillText(`${score}%`, cx, cy - 3);
    ctx.font = "600 9.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillStyle = dark ? "#6ee7b7" : "#047857";
    ctx.fillText(label.toUpperCase(), cx, cy + 12);

    if (fxEnabled) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  rafId = requestAnimationFrame(renderFrame);

  const cleanup = () => {
    destroyed = true;
    if (rafId) cancelAnimationFrame(rafId);
    canvas.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  };
  activeCleanupFns.set(id, cleanup);
  return cleanup;
}

/* ==========================================================================
   2. Auth Screen 3D Floating Eco-Polyhedra Backdrop
   ========================================================================== */

export function mountAuthBackdrop3D(canvas) {
  if (!canvas) return null;
  const id = canvas.id || "auth-3d-bg";
  destroyScene(id);

  // Octahedron wireframe vertices & edges
  const octVerts = [
    { x: 0, y: -1, z: 0 },
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 0, z: 1 },
    { x: -1, y: 0, z: 0 },
    { x: 0, y: 0, z: -1 },
    { x: 0, y: 1, z: 0 },
  ];
  const octEdges = [
    [0, 1], [0, 2], [0, 3], [0, 4],
    [5, 1], [5, 2], [5, 3], [5, 4],
    [1, 2], [2, 3], [3, 4], [4, 1],
  ];

  const shapes = Array.from({ length: 11 }, (_, i) => ({
    xPct: (i * 0.17 + 0.08) % 0.92 + 0.04,
    yPct: ((i * 0.29 + 0.11) % 0.82) + 0.09,
    size: 22 + (i % 4) * 14,
    speed: 0.004 + (i % 3) * 0.0025,
    yaw: i * 0.7,
    pitch: i * 0.5,
    phase: i * 1.1,
    color: i % 3 === 0 ? "amber" : "green",
  }));

  let pointerX = 0;
  let pointerY = 0;
  let rafId = null;
  let destroyed = false;

  const onMove = (e) => {
    pointerX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 28;
    pointerY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 28;
  };
  window.addEventListener("pointermove", onMove);

  const renderFrame = (time) => {
    if (destroyed) return;
    if (document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
      return;
    }

    const { ctx, width, height } = setupHiDPICanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    const dark = isDarkTheme();
    const fxEnabled = is3DEnabled();

    for (const s of shapes) {
      if (fxEnabled) {
        s.yaw += s.speed;
        s.pitch += s.speed * 0.7;
      }
      const driftY = fxEnabled ? Math.sin(time * 0.0012 + s.phase) * 12 : 0;
      const cx = s.xPct * width + pointerX * (s.size / 42);
      const cy = s.yPct * height + driftY + pointerY * (s.size / 42);

      const projected = octVerts.map((v) => {
        const scaled = { x: v.x * s.size, y: v.y * s.size, z: v.z * s.size };
        const rot = rotatePoint3D(scaled, s.pitch, s.yaw);
        return project3D(rot, cx, cy, 280, 260);
      });

      ctx.lineWidth = 1.3;
      ctx.strokeStyle =
        s.color === "amber"
          ? dark
            ? "rgba(251, 191, 36, 0.22)"
            : "rgba(217, 119, 6, 0.18)"
          : dark
          ? "rgba(16, 185, 129, 0.25)"
          : "rgba(5, 150, 105, 0.2)";

      ctx.beginPath();
      for (const [a, b] of octEdges) {
        ctx.moveTo(projected[a].x, projected[a].y);
        ctx.lineTo(projected[b].x, projected[b].y);
      }
      ctx.stroke();

      for (const p of projected) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill();
      }
    }

    if (fxEnabled) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  rafId = requestAnimationFrame(renderFrame);

  const cleanup = () => {
    destroyed = true;
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener("pointermove", onMove);
  };
  activeCleanupFns.set(id, cleanup);
  return cleanup;
}

/* ==========================================================================
   3. Interactive 3D Storage Rack Twin (Pantry & Cold Storage Visualizer)
   ========================================================================== */

function draw3DBox(ctx, center, w, h, d, pitch, yaw, cx, cy, fov, dist, colors) {
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;

  const localVerts = [
    { x: -hw, y: -hh, z: -hd }, // 0 back-top-left
    { x: hw, y: -hh, z: -hd },  // 1 back-top-right
    { x: hw, y: hh, z: -hd },   // 2 back-bot-right
    { x: -hw, y: hh, z: -hd },  // 3 back-bot-left
    { x: -hw, y: -hh, z: hd },  // 4 front-top-left
    { x: hw, y: -hh, z: hd },   // 5 front-top-right
    { x: hw, y: hh, z: hd },    // 6 front-bot-right
    { x: -hw, y: hh, z: hd },   // 7 front-bot-left
  ];

  const worldVerts = localVerts.map((v) => {
    const wp = { x: center.x + v.x, y: center.y + v.y, z: center.z + v.z };
    return rotatePoint3D(wp, pitch, yaw);
  });

  const proj = worldVerts.map((wv) => project3D(wv, cx, cy, fov, dist));

  const faces = [
    { idx: [4, 5, 6, 7], color: colors.front }, // +Z
    { idx: [1, 0, 3, 2], color: colors.front }, // -Z
    { idx: [0, 1, 5, 4], color: colors.top },   // -Y (top)
    { idx: [5, 1, 2, 6], color: colors.side },  // +X
    { idx: [0, 4, 7, 3], color: colors.side },  // -X
  ];

  // Backface cull in screen space (2D signed area) + average Z depth
  const visibleFaces = [];
  for (const f of faces) {
    const p0 = proj[f.idx[0]];
    const p1 = proj[f.idx[1]];
    const p2 = proj[f.idx[2]];
    const cross = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
    if (cross < 0) continue;
    const avgZ =
      (worldVerts[f.idx[0]].z +
        worldVerts[f.idx[1]].z +
        worldVerts[f.idx[2]].z +
        worldVerts[f.idx[3]].z) /
      4;
    visibleFaces.push({ ...f, avgZ });
  }

  visibleFaces.sort((a, b) => b.avgZ - a.avgZ);

  for (const f of visibleFaces) {
    ctx.beginPath();
    ctx.moveTo(proj[f.idx[0]].x, proj[f.idx[0]].y);
    for (let k = 1; k < 4; k++) {
      ctx.lineTo(proj[f.idx[k]].x, proj[f.idx[k]].y);
    }
    ctx.closePath();
    ctx.fillStyle = f.color;
    ctx.fill();
    ctx.strokeStyle = colors.stroke || "rgba(15,23,42,0.16)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  const centerWorld = rotatePoint3D(center, pitch, yaw);
  const centerProj = project3D(centerWorld, cx, cy, fov, dist);
  return { centerProj, avgZ: centerWorld.z };
}

export function mountStorageRack3D(canvas, zonesData, { selectedZone = null, onSelectZone } = {}) {
  if (!canvas) return null;
  const id = canvas.id || "pantry-3d-canvas";
  destroyScene(id);

  let currentSelected = selectedZone;
  let hoveredZone = null;
  let yaw = -0.52;
  let pitch = 0.42;
  let zoom = 1;
  let autoSpin = true;
  let dragging = false;
  let movedDistance = 0;
  let lastX = 0;
  let lastY = 0;
  let rafId = null;
  let destroyed = false;
  let hitTargets = [];

  // Arrange up to 8 zones in a tidy 3D curved floor grid
  const cols = Math.min(4, Math.max(1, Math.ceil(zonesData.length / 2)));
  const spacingX = 118;
  const spacingZ = 128;

  const zoneLayout = zonesData.map((z, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const totalRows = Math.ceil(zonesData.length / cols);
    const x = (col - (cols - 1) / 2) * spacingX;
    const zPos = (row - (totalRows - 1) / 2) * spacingZ;
    return { ...z, x, zPos };
  });

  const onDown = (e) => {
    dragging = true;
    autoSpin = false;
    movedDistance = 0;
    lastX = e.clientX;
    lastY = e.clientY;
  };

  const onMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (dragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      movedDistance += Math.abs(dx) + Math.abs(dy);
      lastX = e.clientX;
      lastY = e.clientY;
      yaw += dx * 0.009;
      pitch = Math.max(0.14, Math.min(1.05, pitch + dy * 0.008));
      return;
    }

    // Hover hit test
    let found = null;
    let bestDist = 52;
    for (const t of hitTargets) {
      const d = Math.hypot(mx - t.x, my - t.y);
      if (d < bestDist) {
        bestDist = d;
        found = t.name;
      }
    }
    hoveredZone = found;
    canvas.style.cursor = found ? "pointer" : "grab";
  };

  const onUp = (e) => {
    if (dragging && movedDistance < 6) {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      let clicked = null;
      let bestDist = 56;
      for (const t of hitTargets) {
        const d = Math.hypot(mx - t.x, my - t.y);
        if (d < bestDist) {
          bestDist = d;
          clicked = t.name;
        }
      }
      if (clicked) {
        currentSelected = clicked;
        onSelectZone?.(clicked);
      }
    }
    dragging = false;
  };

  const onWheel = (e) => {
    e.preventDefault();
    zoom = Math.max(0.68, Math.min(1.55, zoom - e.deltaY * 0.0008));
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  const STATUS_PALETTE = {
    expired: {
      top: "#f87171",
      front: "#ef4444",
      side: "#b91c1c",
      stroke: "rgba(127, 29, 29, 0.35)",
    },
    soon: {
      top: "#fbbf24",
      front: "#f59e0b",
      side: "#b45309",
      stroke: "rgba(120, 53, 15, 0.35)",
    },
    normal: {
      top: "#34d399",
      front: "#10b981",
      side: "#047857",
      stroke: "rgba(6, 78, 59, 0.3)",
    },
    empty: {
      top: "#cbd5e1",
      front: "#94a3b8",
      side: "#64748b",
      stroke: "rgba(51, 65, 85, 0.25)",
    },
  };

  const renderFrame = (time) => {
    if (destroyed) return;
    if (document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
      return;
    }

    const { ctx, width, height } = setupHiDPICanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2 + 12;
    const fov = 470 * zoom;
    const dist = 480;
    const dark = isDarkTheme();
    const fxEnabled = is3DEnabled();

    if (fxEnabled && autoSpin && !dragging) {
      yaw += 0.0022;
    }

    // Draw subtle 3D floor grid
    ctx.lineWidth = 1;
    ctx.strokeStyle = dark ? "rgba(148, 163, 184, 0.1)" : "rgba(15, 23, 42, 0.07)";
    for (let g = -220; g <= 220; g += 55) {
      const a1 = project3D(rotatePoint3D({ x: g, y: 54, z: -190 }, pitch, yaw), cx, cy, fov, dist);
      const a2 = project3D(rotatePoint3D({ x: g, y: 54, z: 190 }, pitch, yaw), cx, cy, fov, dist);
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(a2.x, a2.y);
      ctx.stroke();

      const b1 = project3D(rotatePoint3D({ x: -220, y: 54, z: g }, pitch, yaw), cx, cy, fov, dist);
      const b2 = project3D(rotatePoint3D({ x: 220, y: 54, z: g }, pitch, yaw), cx, cy, fov, dist);
      ctx.beginPath();
      ctx.moveTo(b1.x, b1.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.stroke();
    }

    // Sort racks back-to-front (painter's algorithm)
    const sortedZones = zoneLayout
      .map((z) => {
        const w = rotatePoint3D({ x: z.x, y: 0, z: z.zPos }, pitch, yaw);
        return { ...z, worldZ: w.z };
      })
      .sort((a, b) => b.worldZ - a.worldZ);

    const nextTargets = [];

    for (const zone of sortedZones) {
      const isSelected = zone.name === currentSelected;
      const isHovered = zone.name === hoveredZone;
      const floatOffset =
        fxEnabled && (isSelected || isHovered) ? Math.sin(time * 0.005) * 3 : 0;

      // Pedestal base
      const pedestalColors = isSelected
        ? {
            top: "#10b981",
            front: "#059669",
            side: "#047857",
            stroke: "rgba(5, 150, 105, 0.6)",
          }
        : isHovered
        ? {
            top: dark ? "#334155" : "#e2e8f0",
            front: dark ? "#1e293b" : "#cbd5e1",
            side: dark ? "#0f172a" : "#94a3b8",
            stroke: "rgba(16, 185, 129, 0.45)",
          }
        : {
            top: dark ? "#1e293b" : "#f1f5f9",
            front: dark ? "#0f172a" : "#e2e8f0",
            side: dark ? "#020617" : "#cbd5e1",
            stroke: dark ? "rgba(148,163,184,0.18)" : "rgba(15,23,42,0.12)",
          };

      const pedInfo = draw3DBox(
        ctx,
        { x: zone.x, y: 46, z: zone.zPos },
        82,
        10,
        74,
        pitch,
        yaw,
        cx,
        cy,
        fov,
        dist,
        pedestalColors
      );

      // Draw stacked 3D food crates representing active batches in this zone (max 6 visible crates)
      const crates = zone.crates || [];
      const maxCrates = Math.min(6, crates.length);
      if (maxCrates === 0) {
        draw3DBox(
          ctx,
          { x: zone.x, y: 28 + floatOffset, z: zone.zPos },
          44,
          18,
          38,
          pitch,
          yaw,
          cx,
          cy,
          fov,
          dist,
          STATUS_PALETTE.empty
        );
      } else {
        for (let c = 0; c < maxCrates; c++) {
          const crate = crates[c];
          const shelfRow = Math.floor(c / 2);
          const slotCol = c % 2;
          const cxOff = (slotCol - 0.5) * 32;
          const cyOff = 27 - shelfRow * 24 + floatOffset;
          const palette = STATUS_PALETTE[crate.status] || STATUS_PALETTE.normal;
          draw3DBox(
            ctx,
            { x: zone.x + cxOff, y: cyOff, z: zone.zPos },
            24,
            19,
            24,
            pitch,
            yaw,
            cx,
            cy,
            fov,
            dist,
            palette
          );
        }
      }

      // Label above rack
      const labelAnchor = project3D(
        rotatePoint3D({ x: zone.x, y: -48 + floatOffset, z: zone.zPos }, pitch, yaw),
        cx,
        cy,
        fov,
        dist
      );

      nextTargets.push({ name: zone.name, x: pedInfo.centerProj.x, y: pedInfo.centerProj.y - 26 });

      const text = `${zone.name} (${zone.batchCount})`;
      ctx.font = `${isSelected ? "700" : "600"} 11px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
      const tw = ctx.measureText(text).width + 14;
      const lx = labelAnchor.x - tw / 2;
      const ly = labelAnchor.y - 11;

      ctx.fillStyle = isSelected
        ? "#059669"
        : dark
        ? "rgba(17, 24, 39, 0.88)"
        : "rgba(255, 255, 255, 0.92)";
      ctx.strokeStyle = isSelected
        ? "#10b981"
        : isHovered
        ? "#10b981"
        : dark
        ? "rgba(71, 85, 105, 0.6)"
        : "rgba(203, 213, 225, 0.9)";
      ctx.lineWidth = 1;

      ctx.beginPath();
      ctx.roundRect(lx, ly, tw, 22, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isSelected ? "#ffffff" : dark ? "#f8fafc" : "#0f172a";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, labelAnchor.x, ly + 11);
    }

    hitTargets = nextTargets;

    if (fxEnabled) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  rafId = requestAnimationFrame(renderFrame);

  const cleanup = () => {
    destroyed = true;
    if (rafId) cancelAnimationFrame(rafId);
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    canvas.removeEventListener("wheel", onWheel);
  };
  activeCleanupFns.set(id, cleanup);

  return {
    setSelectedZone(zName) {
      currentSelected = zName;
      if (!is3DEnabled()) renderFrame(performance.now());
    },
    resetView() {
      yaw = -0.52;
      pitch = 0.42;
      zoom = 1;
      autoSpin = true;
      if (!is3DEnabled()) renderFrame(performance.now());
    },
    toggleAutoSpin() {
      autoSpin = !autoSpin;
      return autoSpin;
    },
    zoomIn() {
      zoom = Math.min(1.55, zoom + 0.14);
      if (!is3DEnabled()) renderFrame(performance.now());
    },
    zoomOut() {
      zoom = Math.max(0.68, zoom - 0.14);
      if (!is3DEnabled()) renderFrame(performance.now());
    },
    destroy: cleanup,
  };
}

/* ==========================================================================
   4. 3D Rotating Batch Crate for QR Scanner Studio
   ========================================================================== */

export function mountQrCube3D(canvas, { status = "normal" } = {}) {
  if (!canvas) return null;
  const id = canvas.id || "qr-cube-3d";
  destroyScene(id);

  let yaw = 0.6;
  let pitch = 0.45;
  let scanning = false;
  let rafId = null;
  let destroyed = false;

  const paletteMap = {
    expired: { top: "#f87171", front: "#ef4444", side: "#b91c1c", stroke: "rgba(255,255,255,0.45)" },
    soon: { top: "#fbbf24", front: "#f59e0b", side: "#b45309", stroke: "rgba(255,255,255,0.45)" },
    today: { top: "#fb923c", front: "#ea580c", side: "#9a3412", stroke: "rgba(255,255,255,0.45)" },
    normal: { top: "#34d399", front: "#10b981", side: "#047857", stroke: "rgba(255,255,255,0.45)" },
  };
  let currentPalette = paletteMap[status] || paletteMap.normal;

  const renderFrame = (time) => {
    if (destroyed) return;
    if (document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
      return;
    }

    const { ctx, width, height } = setupHiDPICanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2 + 2;
    const fxEnabled = is3DEnabled();

    if (fxEnabled) {
      yaw += scanning ? 0.055 : 0.012;
      pitch = 0.42 + Math.sin(time * 0.002) * 0.12;
    }

    const bob = fxEnabled ? Math.sin(time * 0.004) * 3 : 0;
    draw3DBox(
      ctx,
      { x: 0, y: bob, z: 0 },
      44,
      44,
      44,
      pitch,
      yaw,
      cx,
      cy,
      240,
      190,
      currentPalette
    );

    if (fxEnabled) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  rafId = requestAnimationFrame(renderFrame);

  const cleanup = () => {
    destroyed = true;
    if (rafId) cancelAnimationFrame(rafId);
  };
  activeCleanupFns.set(id, cleanup);

  return {
    setScanning(next) {
      scanning = Boolean(next);
    },
    setStatus(nextStatus) {
      currentPalette = paletteMap[nextStatus] || paletteMap.normal;
    },
    destroy: cleanup,
  };
}
