/**
 * FoodWise 3D — Interactive Perspective Tilt, Specular Glare & Flip-Card Controller
 */

const FX_KEY = "foodwise_3d_fx_v1";

export function get3DFxMode() {
  try {
    const val = localStorage.getItem(FX_KEY);
    if (val === "full" || val === "subtle" || val === "off") return val;
  } catch {
    // ignore storage errors
  }
  return "full";
}

export function set3DFxMode(mode) {
  const safe = mode === "subtle" || mode === "off" ? mode : "full";
  try {
    localStorage.setItem(FX_KEY, safe);
  } catch {
    // ignore
  }
  apply3DFxAttribute(safe);
  return safe;
}

export function apply3DFxAttribute(mode = get3DFxMode()) {
  const prefersReduced =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const effective = prefersReduced ? "off" : mode;
  document.documentElement.setAttribute("data-3d-fx", effective);
  if (document.body) {
    document.body.setAttribute("data-3d-fx", effective);
  }
  return effective;
}

export function is3DEnabled() {
  const mode = document.documentElement.getAttribute("data-3d-fx") || get3DFxMode();
  return mode !== "off";
}

/**
 * Attaches smooth pointer-driven 3D perspective tilt + specular glare to matching elements.
 */
export function init3DTilt(root = document, selector = ".kpi-card, .stat-card, .qa-tile, .tilt-target") {
  apply3DFxAttribute();
  if (!is3DEnabled()) return;

  const isTouch = window.matchMedia && window.matchMedia("(hover: none)").matches;
  if (isTouch) return;

  const elements = root.querySelectorAll(selector);
  elements.forEach((el) => {
    if (el.dataset.tiltWired === "1") return;
    el.dataset.tiltWired = "1";
    el.classList.add("tilt-3d");

    if (!el.querySelector(".tilt-glare")) {
      const glare = document.createElement("span");
      glare.className = "tilt-glare";
      glare.setAttribute("aria-hidden", "true");
      el.appendChild(glare);
    }

    let rafId = null;

    const handleMove = (e) => {
      if (!is3DEnabled()) return;
      const mode = get3DFxMode();
      const maxDeg = mode === "subtle" ? 4 : 8;

      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

      const rotateY = (x - 0.5) * 2 * maxDeg;
      const rotateX = (0.5 - y) * 2 * maxDeg;

      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        el.classList.add("is-tilting");
        el.style.setProperty("--glare-x", `${Math.round(x * 100)}%`);
        el.style.setProperty("--glare-y", `${Math.round(y * 100)}%`);
        el.style.transform = `perspective(920px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-3px) scale(1.012)`;
      });
    };

    const handleLeave = () => {
      if (rafId) cancelAnimationFrame(rafId);
      el.classList.remove("is-tilting");
      el.style.transform = "";
    };

    el.addEventListener("pointermove", handleMove);
    el.addEventListener("pointerleave", handleLeave);
  });
}

/**
 * Wires 3D flip-card toggles inside a container.
 */
export function wire3DFlipCards(root = document) {
  root.querySelectorAll("[data-flip-trigger]").forEach((btn) => {
    if (btn.dataset.flipWired === "1") return;
    btn.dataset.flipWired = "1";
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const card = btn.closest(".flip-card-3d");
      if (card) {
        card.classList.toggle("is-flipped");
      }
    });
  });
}
