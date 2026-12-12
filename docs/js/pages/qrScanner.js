/**
 * FoodWise 3D — Interactive 3D QR Label Studio & Scanner
 * Supports scanning sample demo labels OR generating & previewing QR labels for any live inventory batch.
 */

import { apiClient } from "../api/apiClient.js";
import { mountQrCube3D } from "../components/scene3d.js";
import { offsetDateISO, formatDateDisplay, formatRelativeDays } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

function buildDeterministicQrSvg(seedText) {
  let hash = 2166136261;
  const s = String(seedText || "FOODWISE");
  for (let i = 0; i < s.length; i++) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const cells = [];
  const isFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= 14) || (r >= 14 && c < 7);

  for (let r = 1; r < 20; r++) {
    for (let c = 1; c < 20; c++) {
      if (isFinder(r, c)) continue;
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      if ((hash >>> 0) % 5 < 2) {
        cells.push(`<rect x="${c}" y="${r}" width="1" height="1"/>`);
      }
    }
  }

  return `
    <svg width="164" height="164" viewBox="0 0 21 21" fill="#0f172a" aria-label="Batch QR Code">
      <rect width="21" height="21" fill="#ffffff" rx="1"/>
      <path d="M1,1 h7 v7 h-7 z M2,2 v5 h5 v-5 z M3,3 h3 v3 h-3 z"/>
      <path d="M13,1 h7 v7 h-7 z M14,2 v5 h5 v-5 z M15,3 h3 v3 h-3 z"/>
      <path d="M1,13 h7 v7 h-7 z M2,14 v5 h5 v-5 z M3,15 h3 v3 h-3 z"/>
      ${cells.join("")}
    </svg>
  `;
}

export async function renderQrScannerPage(container, { modals, showToast, navigate, refreshIcons }) {
  let activeBatches = [];
  let itemMap = new Map();
  try {
    const [batches, items] = await Promise.all([apiClient.getBatches(), apiClient.getItems()]);
    activeBatches = batches.filter((b) => Number(b.remainingQuantity) > 0);
    itemMap = new Map(items.map((i) => [i.id, i]));
  } catch {
    activeBatches = [];
  }

  const demoRecord = {
    id: "DEMO-RICE-001",
    itemId: null,
    itemName: "Rice (Sample Demo)",
    remainingQuantity: 20,
    unit: "kg",
    expiryDate: offsetDateISO(45),
    storageLocation: "Dry Pantry",
    expiryStatus: { code: "normal", label: "Normal (Sample Data)", badgeClass: "badge-normal", daysLeft: 45 },
    isDemo: true,
  };

  const options = [demoRecord, ...activeBatches.map((b) => {
    const item = itemMap.get(b.itemId);
    return {
      ...b,
      itemName: b.itemName || item?.name || "Food Item",
      unit: b.unit || item?.unit || "units",
      storageLocation: item?.storageLocation || "Main Pantry",
      isDemo: false,
    };
  })];

  let selectedIdx = 0;

  const renderLabelCard = (rec) => {
    const qrSvg = buildDeterministicQrSvg(`${rec.id}:${rec.itemName}`);
    return `
      <div class="qr-holo-card tilt-target" id="qr-frame">
        <div class="qr-laser" aria-hidden="true"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span style="font-size:11px;font-weight:700;color:var(--green-primary);letter-spacing:0.04em;">FOODWISE QR</span>
          <span class="badge ${rec.expiryStatus?.badgeClass || "badge-neutral"}" style="font-size:10px;">${escapeHtml(rec.id)}</span>
        </div>
        <div style="display:flex;justify-content:center;background:#fff;padding:8px;border-radius:10px;border:1px solid var(--border-color);">
          ${qrSvg}
        </div>
        <div style="margin-top:8px;text-align:center;">
          <div class="cell-strong" style="font-size:13px;">${escapeHtml(rec.itemName)}</div>
          <div class="cell-muted">${formatQty(rec.remainingQuantity)} ${escapeHtml(rec.unit)} • ${escapeHtml(rec.storageLocation)}</div>
        </div>
      </div>
    `;
  };

  container.innerHTML = `
    <div class="page-enter">
      <div class="notice-banner info" role="note">
        <i data-lucide="info"></i>
        <div>
          <strong>3D QR Label Studio &amp; Scanner Preview:</strong> Select the demo sample or any active inventory batch below to generate a 3D hologram QR label, simulate a laser scan, and jump directly to FEFO inspection or usage logging.
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="qr-code"></i> 3D Batch QR Label</h2>
              <p class="card-subtitle">Choose a batch and click &ldquo;Scan QR Label&rdquo;</p>
            </div>
            <span class="badge badge-normal">3D Studio</span>
          </div>
          <div class="card-body">
            <div class="form-group" style="margin-bottom:16px;">
              <label class="form-label" for="qr-batch-select">Select Batch Label</label>
              <select class="form-control" id="qr-batch-select">
                ${options
                  .map(
                    (o, idx) =>
                      `<option value="${idx}">${escapeHtml(o.itemName)} (${escapeHtml(o.id)}) — ${formatQty(o.remainingQuantity)} ${escapeHtml(o.unit)}</option>`
                  )
                  .join("")}
              </select>
            </div>

            <div class="qr-3d-stage">
              <div id="qr-holo-mount">${renderLabelCard(options[0])}</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
                <button type="button" class="btn btn-primary" id="scan-demo-qr-btn">
                  <i data-lucide="scan-line"></i>
                  <span>Scan QR Label</span>
                </button>
                <button type="button" class="btn btn-secondary" id="print-qr-btn">
                  <i data-lucide="printer"></i>
                  <span>Print Label</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="box"></i> 3D Batch Crate &amp; Decoded Data</h2>
              <p class="card-subtitle">Live 3D status crate + decoded batch metadata</p>
            </div>
          </div>
          <div class="card-body">
            <div class="qr-cube-wrap">
              <canvas id="qr-cube-3d" aria-label="3D Batch Status Cube"></canvas>
            </div>
            <div id="qr-result-body">
              <div class="empty-state" style="padding:18px;">
                <i data-lucide="scan"></i>
                <h3>Ready to Scan</h3>
                <p>Click <strong>Scan QR Label</strong> to decode the selected batch and view FEFO actions.</p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  `;

  const cubeCtrl = mountQrCube3D(document.getElementById("qr-cube-3d"), {
    status: options[0].expiryStatus?.code || "normal",
  });

  const selectEl = document.getElementById("qr-batch-select");
  const holoMount = document.getElementById("qr-holo-mount");
  const btn = document.getElementById("scan-demo-qr-btn");
  const resultBody = document.getElementById("qr-result-body");

  selectEl.addEventListener("change", () => {
    selectedIdx = Number(selectEl.value) || 0;
    const rec = options[selectedIdx];
    holoMount.innerHTML = renderLabelCard(rec);
    cubeCtrl?.setStatus(rec.expiryStatus?.code || "normal");
    resultBody.innerHTML = `
      <div class="empty-state" style="padding:18px;">
        <i data-lucide="scan"></i>
        <h3>Label Ready: ${escapeHtml(rec.id)}</h3>
        <p>Click <strong>Scan QR Label</strong> to decode ${escapeHtml(rec.itemName)}.</p>
      </div>
    `;
    refreshIcons();
  });

  document.getElementById("print-qr-btn")?.addEventListener("click", () => window.print());

  btn.addEventListener("click", () => {
    const rec = options[selectedIdx];
    const frame = document.getElementById("qr-frame");
    btn.disabled = true;
    btn.innerHTML = `<span>Scanning 3D Label...</span>`;
    frame?.classList.add("scanning");
    cubeCtrl?.setScanning(true);

    setTimeout(() => {
      frame?.classList.remove("scanning");
      cubeCtrl?.setScanning(false);
      btn.disabled = false;
      btn.innerHTML = `<i data-lucide="scan-line"></i><span>Scan Again</span>`;

      resultBody.innerHTML = `
        <div class="page-enter">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap;">
            <div>
              <div class="cell-muted">${rec.isDemo ? "Sample Batch Identified" : "Live Batch Identified"}</div>
              <h3 style="margin:2px 0 0;font-size:18px;">${escapeHtml(rec.itemName)}</h3>
            </div>
            <span class="badge ${rec.expiryStatus?.badgeClass || "badge-normal"}">${escapeHtml(rec.expiryStatus?.label || "Normal")}</span>
          </div>

          <div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:12px;padding:14px;background:var(--bg-subtle);border:1px solid var(--border-color);border-radius:8px;margin-bottom:14px;">
            <div><div class="cell-muted">Batch ID</div><div class="cell-strong">${escapeHtml(rec.id)}</div></div>
            <div><div class="cell-muted">Remaining Qty</div><div class="cell-strong">${formatQty(rec.remainingQuantity)} ${escapeHtml(rec.unit)}</div></div>
            <div><div class="cell-muted">Recorded Expiry</div><div class="cell-strong">${formatDateDisplay(rec.expiryDate)} (${escapeHtml(formatRelativeDays(rec.expiryStatus?.daysLeft))})</div></div>
            <div><div class="cell-muted">Storage Zone</div><div class="cell-strong">${escapeHtml(rec.storageLocation)}</div></div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${
              rec.isDemo
                ? `<button type="button" class="btn btn-secondary btn-sm" id="qr-goto-inv">Open Real Inventory</button>`
                : `
                  <button type="button" class="btn btn-primary btn-sm" id="qr-use-btn">Record Usage</button>
                  <button type="button" class="btn btn-secondary btn-sm" id="qr-inspect-btn">Inspect Item FEFO</button>
                `
            }
            <button type="button" class="btn btn-ghost btn-sm" id="qr-goto-3d">View in 3D Pantry</button>
          </div>
        </div>
      `;

      document.getElementById("qr-goto-inv")?.addEventListener("click", () => navigate("inventory"));
      document.getElementById("qr-goto-3d")?.addEventListener("click", () => navigate("pantry3d"));
      document.getElementById("qr-inspect-btn")?.addEventListener("click", () => modals.openItemDetails(rec.itemId));
      document.getElementById("qr-use-btn")?.addEventListener("click", () => modals.openRecordUsageForm({ itemId: rec.itemId, batchId: rec.id }));
      refreshIcons();
      showToast(`QR scanned: ${rec.itemName} (${rec.id}).`);
    }, 850);
  });
}
