/**
 * FoodWise Expiry & Alerts Page
 */

import { apiClient } from "../api/apiClient.js";
import { formatDateDisplay, formatRelativeDays } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

export async function renderExpiryPage(container, { modals, showToast, onDataChanged }) {
  const [settings, batches, items] = await Promise.all([
    apiClient.getSettings(),
    apiClient.getBatches(),
    apiClient.getItems(),
  ]);

  const alertDays = settings.expiryAlertDays ?? 3;
  // Exclude zero-quantity batches from expiry alerts
  const activeBatches = batches.filter((b) => Number(b.remainingQuantity) > 0);

  const expiredBatches = activeBatches.filter((b) => b.expiryStatus.code === "expired");
  const expiringBatches = activeBatches.filter(
    (b) => b.expiryStatus.code === "today" || b.expiryStatus.code === "soon"
  );
  const lowStockItems = items.filter(
    (i) => i.stockStatus.code === "low" || i.stockStatus.code === "out"
  );

  const renderBatchRows = (list) =>
    list
      .map(
        (b) => `
      <tr>
        <td class="cell-strong">${escapeHtml(b.id)}</td>
        <td>
          <div class="cell-strong">${escapeHtml(b.itemName)}</div>
          <div class="cell-muted">${escapeHtml(b.category)}</div>
        </td>
        <td class="cell-strong">${formatQty(b.remainingQuantity)} ${escapeHtml(b.unit)}</td>
        <td>${formatDateDisplay(b.receivedDate)}</td>
        <td>
          <div>${formatDateDisplay(b.expiryDate)}</div>
          <div class="cell-muted">${formatRelativeDays(b.expiryStatus.daysLeft)}</div>
        </td>
        <td><span class="badge ${b.expiryStatus.badgeClass}">${escapeHtml(b.expiryStatus.label)}</span></td>
        <td>
          <button
            type="button"
            class="btn btn-secondary btn-sm exp-record-btn"
            data-item-id="${escapeHtml(b.itemId)}"
            data-batch-id="${escapeHtml(b.id)}"
          >
            Record Usage
          </button>
        </td>
      </tr>
    `
      )
      .join("");

  container.innerHTML = `
    <div class="notice-banner" role="note">
      <i data-lucide="info"></i>
      <div>
        <strong>Date Tracking &amp; Food Safety Disclaimer:</strong> FoodWise only tracks user-entered dates and calculates status from those recorded dates. It does not inspect food quality or claim that any item is safe to consume.
      </div>
    </div>

    <div class="card" style="margin-bottom:20px;">
      <div class="card-body" style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
        <div>
          <strong style="font-size:14px;color:#111827;">Approaching-Expiry Alert Window</strong>
          <div class="cell-muted">Batches with remaining stock expiring within this many days are marked as <strong>Expiring Soon</strong>.</div>
        </div>
        <form id="alert-days-form" style="display:flex;align-items:center;gap:10px;">
          <label class="form-label" for="alert-days-input" style="margin:0;">Days ahead:</label>
          <input
            type="number"
            id="alert-days-input"
            class="form-control"
            min="1"
            max="60"
            value="${alertDays}"
            style="width:84px;"
          />
          <button type="submit" class="btn btn-primary btn-sm">Update</button>
        </form>
      </div>
    </div>

    <section class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div>
          <h2 class="card-title"><i data-lucide="alert-octagon"></i> Past Recorded Expiry Date (${expiredBatches.length})</h2>
          <p class="card-subtitle">Active batches whose recorded expiry date has passed — review and record disposal</p>
        </div>
      </div>
      <div class="card-body" style="padding:0;">
        ${
          expiredBatches.length === 0
            ? `<div class="empty-state"><p>No active batches are past their recorded expiry date.</p></div>`
            : `
              <div class="table-responsive" style="border:none;border-radius:0;">
                <table>
                  <thead>
                    <tr>
                      <th>Batch ID</th>
                      <th>Food Item</th>
                      <th>Remaining</th>
                      <th>Received</th>
                      <th>Recorded Expiry</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>${renderBatchRows(expiredBatches)}</tbody>
                </table>
              </div>
            `
        }
      </div>
    </section>

    <section class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div>
          <h2 class="card-title"><i data-lucide="clock-alert"></i> Expiring Batches (${expiringBatches.length})</h2>
          <p class="card-subtitle">Batches expiring today or within the next ${alertDays} day${alertDays === 1 ? "" : "s"} (sorted FEFO)</p>
        </div>
      </div>
      <div class="card-body" style="padding:0;">
        ${
          expiringBatches.length === 0
            ? `<div class="empty-state"><p>No batches are expiring within the next ${alertDays} day${alertDays === 1 ? "" : "s"}.</p></div>`
            : `
              <div class="table-responsive" style="border:none;border-radius:0;">
                <table>
                  <thead>
                    <tr>
                      <th>Batch ID</th>
                      <th>Food Item</th>
                      <th>Remaining</th>
                      <th>Received</th>
                      <th>Recorded Expiry</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>${renderBatchRows(expiringBatches)}</tbody>
                </table>
              </div>
            `
        }
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title"><i data-lucide="trending-down"></i> Low-Stock Items (${lowStockItems.length})</h2>
          <p class="card-subtitle">Calculated using total remaining quantities across all batches</p>
        </div>
      </div>
      <div class="card-body" style="padding:0;">
        ${
          lowStockItems.length === 0
            ? `<div class="empty-state"><p>All items are above their minimum stock levels.</p></div>`
            : `
              <div class="table-responsive" style="border:none;border-radius:0;">
                <table>
                  <thead>
                    <tr>
                      <th>Food Item</th>
                      <th>Category</th>
                      <th>Available Qty</th>
                      <th>Minimum Stock</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${lowStockItems
                      .map(
                        (item) => `
                        <tr>
                          <td class="cell-strong">${escapeHtml(item.name)}</td>
                          <td>${escapeHtml(item.category)}</td>
                          <td class="cell-strong">${formatQty(item.totalAvailable)} ${escapeHtml(item.unit)}</td>
                          <td>${formatQty(item.minStock)} ${escapeHtml(item.unit)}</td>
                          <td><span class="badge ${item.stockStatus.badgeClass}">${escapeHtml(item.stockStatus.label)}</span></td>
                          <td>
                            <button type="button" class="btn btn-secondary btn-sm exp-add-batch-btn" data-item-id="${escapeHtml(item.id)}">
                              Add Batch
                            </button>
                          </td>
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
  `;

  document.getElementById("alert-days-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const val = Number(document.getElementById("alert-days-input").value);
    if (Number.isNaN(val) || val < 1 || val > 60) {
      showToast("Alert days must be between 1 and 60.", "error");
      return;
    }
    try {
      await apiClient.updateSettings({ expiryAlertDays: val });
      showToast(`Approaching-expiry alert window set to ${val} day${val === 1 ? "" : "s"}.`);
      await onDataChanged();
    } catch (err) {
      showToast(err.message || "Could not update alert window.", "error");
    }
  });

  container.querySelectorAll(".exp-record-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      modals.openRecordUsageForm({
        itemId: btn.dataset.itemId,
        batchId: btn.dataset.batchId,
      });
    });
  });

  container.querySelectorAll(".exp-add-batch-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      modals.openAddBatchForm(btn.dataset.itemId);
    });
  });
}
