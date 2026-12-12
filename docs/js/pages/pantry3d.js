/**
 * FoodWise 3D — Interactive 3D Pantry & Storage Twin
 * Visualizes all storage zones as rotatable 3D racks with color-coded FEFO batch crates.
 */

import { apiClient } from "../api/apiClient.js";
import { STORAGE_LOCATIONS } from "../utils/domainUtils.js";
import { getTodayISO, formatDateDisplay, formatRelativeDays } from "../utils/dateUtils.js";
import { mountStorageRack3D } from "../components/scene3d.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

let selectedZone = STORAGE_LOCATIONS[0];
let urgencyFilter = "all"; // 'all' | 'urgent' | 'expired'

export async function renderPantry3DPage(container, { modals, showToast, onDataChanged, navigate, refreshIcons }) {
  const [items, batches] = await Promise.all([
    apiClient.getItems(),
    apiClient.getBatches(),
  ]);

  const itemMap = new Map(items.map((i) => [i.id, i]));
  const activeBatches = batches.filter((b) => Number(b.remainingQuantity) > 0);

  // Build zones list preserving STORAGE_LOCATIONS + any custom storageLocation
  const zoneNames = new Set(STORAGE_LOCATIONS);
  for (const i of items) {
    if (i.storageLocation) zoneNames.add(i.storageLocation);
  }

  const zones = Array.from(zoneNames).map((name) => {
    const zoneBatches = activeBatches
      .filter((b) => {
        const item = itemMap.get(b.itemId);
        const loc = item?.storageLocation || "Main Pantry";
        return loc === name;
      })
      .filter((b) => {
        const code = b.expiryStatus?.code;
        if (urgencyFilter === "urgent") return code === "today" || code === "soon";
        if (urgencyFilter === "expired") return code === "expired";
        return true;
      })
      .sort((a, b) => (a.expiryDate || "9999-12-31").localeCompare(b.expiryDate || "9999-12-31"));

    const crates = zoneBatches.map((b) => {
      const code = b.expiryStatus?.code;
      const status = code === "expired" ? "expired" : code === "today" || code === "soon" ? "soon" : "normal";
      return { id: b.id, status };
    });

    const urgentCount = zoneBatches.filter((b) => {
      const c = b.expiryStatus?.code;
      return c === "today" || c === "soon" || c === "expired";
    }).length;

    return {
      name,
      batches: zoneBatches,
      batchCount: zoneBatches.length,
      crates,
      urgentCount,
    };
  });

  if (!zones.some((z) => z.name === selectedZone)) {
    selectedZone = zones[0]?.name || "Main Pantry";
  }

  const activeZoneObj = zones.find((z) => z.name === selectedZone) || zones[0];
  const totalCrates = activeBatches.length;
  const totalUrgent = activeBatches.filter((b) => {
    const c = b.expiryStatus?.code;
    return c === "today" || c === "soon" || c === "expired";
  }).length;

  container.innerHTML = `
    <div class="page-enter">
      <!-- Top Summary KPIs -->
      <div class="stats-grid" style="margin-bottom:18px;">
        <div class="stat-card stagger-1">
          <div class="stat-top"><span class="stat-label">Storage Zones</span><span class="stat-icon green"><i data-lucide="warehouse"></i></span></div>
          <div class="stat-value">${zones.length}</div>
          <div class="stat-meta">Active pantry &amp; cold storage racks</div>
        </div>
        <div class="stat-card stagger-2">
          <div class="stat-top"><span class="stat-label">Active Batch Crates</span><span class="stat-icon"><i data-lucide="boxes"></i></span></div>
          <div class="stat-value">${totalCrates}</div>
          <div class="stat-meta">Sorted by FEFO priority</div>
        </div>
        <div class="stat-card stagger-3">
          <div class="stat-top"><span class="stat-label">Attention Crates</span><span class="stat-icon amber"><i data-lucide="alert-triangle"></i></span></div>
          <div class="stat-value">${totalUrgent}</div>
          <div class="stat-meta">Expiring soon or past expiry</div>
        </div>
        <div class="stat-card stagger-4">
          <div class="stat-top"><span class="stat-label">Selected Zone</span><span class="stat-icon green"><i data-lucide="map-pin"></i></span></div>
          <div class="stat-value" style="font-size:18px;">${escapeHtml(activeZoneObj?.name || "—")}</div>
          <div class="stat-meta">${activeZoneObj?.batchCount || 0} batches visible</div>
        </div>
      </div>

      <!-- Interactive 3D Stage + Zone Inspector -->
      <div class="pantry-3d-grid">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="box"></i> 3D Storage Rack Twin</h2>
              <p class="card-subtitle">Drag to rotate in 3D, scroll to zoom, and click any rack to inspect its batches</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <select class="form-control" id="p3d-filter" style="width:auto;padding:5px 10px;font-size:12.5px;" aria-label="Filter crates by expiry urgency">
                <option value="all" ${urgencyFilter === "all" ? "selected" : ""}>All Active Crates</option>
                <option value="urgent" ${urgencyFilter === "urgent" ? "selected" : ""}>Expiring Soon / Today</option>
                <option value="expired" ${urgencyFilter === "expired" ? "selected" : ""}>Past Recorded Expiry</option>
              </select>
            </div>
          </div>
          <div class="card-body" style="padding:14px;">
            <div class="pantry-canvas-wrap" id="pantry-canvas-wrap">
              <canvas id="pantry-3d-canvas" aria-label="Interactive 3D Storage Racks"></canvas>
              <div class="pantry-hud-top">
                <span class="badge badge-normal"><i data-lucide="move-3d" style="width:12px;height:12px;"></i> Interactive 3D</span>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-secondary btn-sm" id="p3d-spin-btn" title="Toggle Auto-Rotate">Auto-Spin: On</button>
                  <button type="button" class="icon-btn" id="p3d-zoom-in" title="Zoom In"><i data-lucide="zoom-in"></i></button>
                  <button type="button" class="icon-btn" id="p3d-zoom-out" title="Zoom Out"><i data-lucide="zoom-out"></i></button>
                  <button type="button" class="icon-btn" id="p3d-reset-btn" title="Reset Camera"><i data-lucide="rotate-ccw"></i></button>
                </div>
              </div>
              <div class="pantry-legend">
                <div style="display:flex;gap:12px;flex-wrap:wrap;">
                  <span><span class="legend-dot" style="background:#10b981;"></span>Fresh</span>
                  <span><span class="legend-dot" style="background:#f59e0b;"></span>Expiring Soon</span>
                  <span><span class="legend-dot" style="background:#ef4444;"></span>Past Expiry</span>
                  <span><span class="legend-dot" style="background:#94a3b8;"></span>Empty Rack</span>
                </div>
                <span class="cell-muted">Click a rack label or pedestal to inspect</span>
              </div>
            </div>

            <!-- Zone Quick Chips -->
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
              ${zones
                .map(
                  (z) => `
                  <button
                    type="button"
                    class="btn btn-sm ${z.name === selectedZone ? "btn-primary" : "btn-secondary"}"
                    data-zone-pick="${escapeHtml(z.name)}"
                  >
                    <span>${escapeHtml(z.name)}</span>
                    <span style="opacity:0.85;">(${z.batchCount})</span>
                  </button>
                `
                )
                .join("")}
            </div>
          </div>
        </section>

        <!-- Zone Inspector -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="layers"></i> ${escapeHtml(activeZoneObj?.name || "Zone")}</h2>
              <p class="card-subtitle">FEFO-ordered batches stored here</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="p3d-add-item-btn">
              <i data-lucide="plus"></i><span>Add Item</span>
            </button>
          </div>
          <div class="card-body" style="max-height:515px;overflow-y:auto;">
            ${
              !activeZoneObj || activeZoneObj.batches.length === 0
                ? `
                  <div class="empty-state" style="padding:36px 16px;">
                    <i data-lucide="package-open"></i>
                    <h3>No Matching Batches</h3>
                    <p>No active crates match your current filter in ${escapeHtml(selectedZone)}.</p>
                  </div>
                `
                : `
                  <div class="activity-list">
                    ${activeZoneObj.batches
                      .map((b) => {
                        const item = itemMap.get(b.itemId);
                        const stepQty = Number(b.remainingQuantity) >= 1 ? 1 : Number(b.remainingQuantity);
                        return `
                          <div class="activity-item" style="flex-direction:column;align-items:stretch;gap:8px;">
                            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                              <div style="min-width:0;">
                                <div class="activity-title">${escapeHtml(b.itemName || item?.name || "Item")} <span class="cell-muted">(${escapeHtml(b.id)})</span></div>
                                <div class="activity-meta">
                                  ${formatQty(b.remainingQuantity)} ${escapeHtml(b.unit || item?.unit || "")} • Exp: ${formatDateDisplay(b.expiryDate)} (${escapeHtml(formatRelativeDays(b.expiryStatus?.daysLeft))})
                                </div>
                              </div>
                              <span class="badge ${b.expiryStatus?.badgeClass || "badge-neutral"}">${escapeHtml(b.expiryStatus?.label || "Normal")}</span>
                            </div>
                            <div style="display:flex;gap:6px;flex-wrap:wrap;">
                              <button type="button" class="mini-action-btn p3d-consume-btn" data-item-id="${escapeHtml(b.itemId)}" data-batch-id="${escapeHtml(b.id)}" data-qty="${stepQty}">
                                Consume ${formatQty(stepQty)} ${escapeHtml(b.unit || item?.unit || "")}
                              </button>
                              <button type="button" class="mini-action-btn p3d-inspect-btn" data-item-id="${escapeHtml(b.itemId)}">
                                Inspect FEFO
                              </button>
                              <button type="button" class="mini-action-btn p3d-donate-btn" data-batch-id="${escapeHtml(b.id)}">
                                Rescue
                              </button>
                            </div>
                          </div>
                        `;
                      })
                      .join("")}
                  </div>
                `
            }
          </div>
        </section>
      </div>
    </div>
  `;

  const canvas = document.getElementById("pantry-3d-canvas");
  const controller = mountStorageRack3D(canvas, zones, {
    selectedZone,
    onSelectZone: (zoneName) => {
      selectedZone = zoneName;
      renderPantry3DPage(container, { modals, showToast, onDataChanged, navigate, refreshIcons });
      refreshIcons();
    },
  });

  document.getElementById("p3d-filter")?.addEventListener("change", (e) => {
    urgencyFilter = e.target.value;
    renderPantry3DPage(container, { modals, showToast, onDataChanged, navigate, refreshIcons });
    refreshIcons();
  });

  document.getElementById("p3d-spin-btn")?.addEventListener("click", (e) => {
    const on = controller?.toggleAutoSpin();
    e.currentTarget.textContent = `Auto-Spin: ${on ? "On" : "Off"}`;
  });
  document.getElementById("p3d-zoom-in")?.addEventListener("click", () => controller?.zoomIn());
  document.getElementById("p3d-zoom-out")?.addEventListener("click", () => controller?.zoomOut());
  document.getElementById("p3d-reset-btn")?.addEventListener("click", () => controller?.resetView());
  document.getElementById("p3d-add-item-btn")?.addEventListener("click", () => modals.openItemForm());

  container.querySelectorAll("[data-zone-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedZone = btn.dataset.zonePick;
      controller?.setSelectedZone(selectedZone);
      renderPantry3DPage(container, { modals, showToast, onDataChanged, navigate, refreshIcons });
      refreshIcons();
    });
  });

  container.querySelectorAll(".p3d-inspect-btn").forEach((btn) => {
    btn.addEventListener("click", () => modals.openItemDetails(btn.dataset.itemId));
  });

  container.querySelectorAll(".p3d-donate-btn").forEach((btn) => {
    btn.addEventListener("click", () => navigate("donations"));
  });

  container.querySelectorAll(".p3d-consume-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await apiClient.recordUsage({
          itemId: btn.dataset.itemId,
          batchId: btn.dataset.batchId,
          type: "Consumed",
          quantity: Number(btn.dataset.qty),
          date: getTodayISO(),
        });
        showToast(`Consumed ${btn.dataset.qty} from batch ${btn.dataset.batchId}.`);
        await onDataChanged();
      } catch (err) {
        showToast(err.message || "Could not record consumption.", "error");
      }
    });
  });
}
