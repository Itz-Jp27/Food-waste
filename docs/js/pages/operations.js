/**
 * FoodWise — Dedicated Operations Page
 * Record Consumption & Discard (with standardized reasons), Consumption History, Waste History,
 * and Undo / Correction Audit Trail.
 */

import { apiClient } from "../api/apiClient.js";
import { WASTE_REASONS } from "../utils/domainUtils.js";
import { getTodayISO, formatDateDisplay } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

let activeTab = "all"; // 'all' | 'Consumed' | 'Discarded'

export async function renderOperationsPage(container, { modals, showToast, onDataChanged, refreshIcons }) {
  const [items, usageHistory] = await Promise.all([
    apiClient.getItems(),
    apiClient.getUsageHistory(),
  ]);

  const itemsWithStock = items.filter((i) => i.activeBatches.length > 0);
  const todayIso = getTodayISO();

  const consumedCount = usageHistory.filter((u) => !u.undone && u.type === "Consumed").length;
  const discardedCount = usageHistory.filter((u) => !u.undone && u.type === "Discarded").length;
  const undoneCount = usageHistory.filter((u) => u.undone).length;

  const filteredHistory = usageHistory.filter((u) => activeTab === "all" || u.type === activeTab);

  container.innerHTML = `
    <div class="page-enter">
      <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(190px, 1fr));">
        <div class="stat-card stagger-1">
          <div class="stat-top"><span class="stat-label">Consumption Entries</span><span class="stat-icon green"><i data-lucide="utensils"></i></span></div>
          <div class="stat-value">${consumedCount}</div>
          <div class="stat-meta">Active consumed records</div>
        </div>
        <div class="stat-card stagger-2">
          <div class="stat-top"><span class="stat-label">Discard Entries</span><span class="stat-icon red"><i data-lucide="trash-2"></i></span></div>
          <div class="stat-value">${discardedCount}</div>
          <div class="stat-meta">Active waste records</div>
        </div>
        <div class="stat-card stagger-3">
          <div class="stat-top"><span class="stat-label">Audit Corrections</span><span class="stat-icon"><i data-lucide="rotate-ccw"></i></span></div>
          <div class="stat-value">${undoneCount}</div>
          <div class="stat-meta">Undone &amp; restored entries</div>
        </div>
      </div>

      <div class="grid-2">
        <!-- Record Operation Form -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="clipboard-check"></i> Record Consumption or Discard</h2>
              <p class="card-subtitle">Select an active FEFO batch; prevents negative inventory</p>
            </div>
          </div>
          <div class="card-body">
            ${
              itemsWithStock.length === 0
                ? `<div class="empty-state"><p>No active batches with remaining stock available.</p></div>`
                : `
                  <form id="op-form" novalidate>
                    <div class="form-grid">
                      <div class="form-group full">
                        <label class="form-label" for="op-item">Food Item <span class="required">*</span></label>
                        <select class="form-control" id="op-item">
                          ${itemsWithStock
                            .map((i) => `<option value="${escapeHtml(i.id)}">${escapeHtml(i.name)} (${formatQty(i.totalAvailable)} ${escapeHtml(i.unit)} available)</option>`)
                            .join("")}
                        </select>
                      </div>

                      <div class="form-group full">
                        <label class="form-label" for="op-batch">Specific Batch (FEFO) <span class="required">*</span></label>
                        <select class="form-control" id="op-batch"></select>
                        <span class="form-hint" id="op-batch-hint"></span>
                      </div>

                      <div class="form-group">
                        <label class="form-label" for="op-type">Operation Type <span class="required">*</span></label>
                        <select class="form-control" id="op-type">
                          <option value="Consumed">Consumed</option>
                          <option value="Discarded">Discarded</option>
                        </select>
                      </div>

                      <div class="form-group">
                        <label class="form-label" for="op-qty">Quantity <span class="required">*</span></label>
                        <input class="form-control" id="op-qty" type="number" min="0.01" step="any" required placeholder="e.g., 1.5" />
                      </div>

                      <div class="form-group">
                        <label class="form-label" for="op-date">Date <span class="required">*</span></label>
                        <input class="form-control" id="op-date" type="date" required value="${todayIso}" />
                      </div>

                      <div class="form-group">
                        <label class="form-label" for="op-reason">Reason</label>
                        <select class="form-control" id="op-reason">
                          <option value="Kitchen Prep">Kitchen Prep</option>
                          <option value="Breakfast Service">Breakfast Service</option>
                          <option value="Counter / Sales">Counter / Sales</option>
                          ${WASTE_REASONS.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join("")}
                        </select>
                      </div>

                      <div class="form-group full">
                        <label class="form-label" for="op-notes">Optional Notes</label>
                        <input class="form-control" id="op-notes" type="text" placeholder="e.g., Canteen meal prep or storage note" />
                      </div>
                    </div>
                    <div class="form-error" id="op-error" style="margin-top:8px;"></div>
                    <div class="form-actions">
                      <button type="submit" class="btn btn-primary">Record &amp; Update Inventory</button>
                    </div>
                  </form>
                `
            }
          </div>
        </section>

        <!-- Consumption & Waste History + Undo -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="history"></i> Operations History (${filteredHistory.length})</h2>
              <p class="card-subtitle">Undo mistakes to restore batch stock cleanly</p>
            </div>
            <div class="tab-group">
              <button type="button" class="tab-btn ${activeTab === "all" ? "active" : ""}" data-op-tab="all">All</button>
              <button type="button" class="tab-btn ${activeTab === "Consumed" ? "active" : ""}" data-op-tab="Consumed">Consumed</button>
              <button type="button" class="tab-btn ${activeTab === "Discarded" ? "active" : ""}" data-op-tab="Discarded">Waste</button>
            </div>
          </div>
          <div class="card-body" style="padding:0;">
            ${
              filteredHistory.length === 0
                ? `<div class="empty-state"><p>No operation records found.</p></div>`
                : `
                  <div class="table-responsive" style="border:none;border-radius:0;max-height:460px;overflow-y:auto;">
                    <table>
                      <thead>
                        <tr><th>Date</th><th>Item &amp; Batch</th><th>Type</th><th>Qty</th><th>Reason</th><th>Audit</th></tr>
                      </thead>
                      <tbody>
                        ${filteredHistory
                          .slice(0, 30)
                          .map(
                            (u) => `
                            <tr style="${u.undone ? "opacity:0.55;" : ""}">
                              <td>${formatDateDisplay(u.date)}</td>
                              <td><div class="cell-strong">${escapeHtml(u.itemName)}</div><div class="cell-muted">${escapeHtml(u.batchId)}</div></td>
                              <td><span class="badge ${u.type === "Discarded" ? "badge-expired" : "badge-normal"}">${escapeHtml(u.type)}</span></td>
                              <td class="cell-strong" style="${u.undone ? "text-decoration:line-through;" : ""}">${formatQty(u.quantity)} ${escapeHtml(u.unit)}</td>
                              <td class="cell-muted">${escapeHtml(u.reason || "—")}</td>
                              <td>${u.undone ? `<span class="badge badge-neutral">Undone</span>` : `<button type="button" class="btn btn-secondary btn-sm op-undo-btn" data-id="${escapeHtml(u.id)}">Undo</button>`}</td>
                            </tr>
                          `
                          )
                          .join("")}
                      </tbody>
                    </table>
                  </div>
                `
            }
          </div>
        </section>
      </div>
    </div>
  `;

  const itemSel = document.getElementById("op-item");
  const batchSel = document.getElementById("op-batch");
  const batchHint = document.getElementById("op-batch-hint");
  const typeSel = document.getElementById("op-type");
  const reasonSel = document.getElementById("op-reason");

  if (itemSel && batchSel) {
    const syncBatches = () => {
      const item = itemsWithStock.find((i) => i.id === itemSel.value);
      if (!item) return;
      batchSel.innerHTML = item.activeBatches
        .map(
          (b) =>
            `<option value="${escapeHtml(b.id)}">${escapeHtml(b.id)} — ${formatQty(b.remainingQuantity)} ${escapeHtml(item.unit)} left (Exp: ${formatDateDisplay(b.expiryDate)})</option>`
        )
        .join("");
      updateHint();
    };
    const updateHint = () => {
      const item = itemsWithStock.find((i) => i.id === itemSel.value);
      const batch = item?.activeBatches.find((b) => b.id === batchSel.value);
      batchHint.textContent = batch ? `Max allowed: ${formatQty(batch.remainingQuantity)} ${item.unit} • ${batch.expiryStatus.label}` : "";
    };
    syncBatches();
    itemSel.addEventListener("change", syncBatches);
    batchSel.addEventListener("change", updateHint);
    typeSel.addEventListener("change", () => {
      reasonSel.value = typeSel.value === "Discarded" ? "Expired" : "Kitchen Prep";
    });

    document.getElementById("op-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("op-error");
      errEl.textContent = "";

      const itemId = itemSel.value;
      const batchId = batchSel.value;
      const type = typeSel.value;
      const quantity = Number(document.getElementById("op-qty").value);
      const date = document.getElementById("op-date").value;
      const reason = reasonSel.value;
      const notes = document.getElementById("op-notes").value;

      const item = itemsWithStock.find((i) => i.id === itemId);
      const batch = item?.activeBatches.find((b) => b.id === batchId);

      if (Number.isNaN(quantity) || quantity <= 0) {
        errEl.textContent = "Quantity must be greater than zero.";
        return;
      }
      if (!batch || quantity > Number(batch.remainingQuantity)) {
        errEl.textContent = `Quantity cannot exceed batch remaining stock (${batch ? formatQty(batch.remainingQuantity) : 0}).`;
        return;
      }

      try {
        await apiClient.recordUsage({ itemId, batchId, type, quantity, date, reason, notes });
        showToast(`Recorded ${formatQty(quantity)} ${item.unit} (${type}) from ${batchId}.`);
        await onDataChanged();
      } catch (err) {
        errEl.textContent = err.message;
      }
    });
  }

  container.querySelectorAll("[data-op-tab]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      activeTab = btn.dataset.opTab;
      await renderOperationsPage(container, { modals, showToast, onDataChanged, refreshIcons });
      refreshIcons();
    });
  });

  container.querySelectorAll(".op-undo-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      modals.openConfirm({
        title: "Undo Operation",
        message: "Restore this quantity back to the original batch and mark this record as Undone?",
        confirmLabel: "Undo & Restore",
        danger: false,
        onConfirm: async () => {
          await apiClient.undoUsage(btn.dataset.id);
          showToast("Operation undone and batch stock restored.");
          await onDataChanged();
        },
      });
    });
  });
}
