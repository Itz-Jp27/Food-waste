/**
 * FoodWise Dashboard Page
 */

import { apiClient } from "../api/apiClient.js";
import { getActiveMode, getModePreference } from "../api/modeManager.js";
import { renderCategoryProgressList } from "../components/charts.js";
import { formatDateDisplay, formatRelativeDays } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

export async function renderDashboardPage(container, { modals, navigate }) {
  const data = await apiClient.getDashboard();
  const { summary, expiryBreakdown, categoryStats, recentActivity, attentionBatches } = data;
  const totalBatches = Math.max(expiryBreakdown.totalActiveBatches, 1);
  const pct = (count) => Math.round((count / totalBatches) * 100);

  const activeMode = getActiveMode();
  const modePref = getModePreference();
  const modeLabel =
    activeMode === "backend"
      ? "Backend Mode (Flask + SQLite)"
      : "Demo Mode (Local Storage)";

  container.innerHTML = `
    <!-- Active Mode & Quick Actions -->
    <div class="quick-actions-bar">
      <div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong style="font-size:14px;color:#111827;">Quick Actions</strong>
          <span class="badge ${activeMode === "backend" ? "badge-normal" : "badge-neutral"}">
            ${escapeHtml(modeLabel)}${modePref === "auto" ? " • Auto" : ""}
          </span>
        </div>
        <div class="cell-muted">Manage stock, log new deliveries, or record daily kitchen usage</div>
      </div>
      <div class="quick-actions-buttons">
        <button type="button" class="btn btn-primary btn-sm" id="qa-add-item">
          <i data-lucide="plus"></i>
          <span>Add Food Item</span>
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="qa-add-batch">
          <i data-lucide="layers-plus"></i>
          <span>Add New Batch</span>
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="qa-record-usage">
          <i data-lucide="clipboard-minus"></i>
          <span>Record Usage</span>
        </button>
      </div>
    </div>

    <!-- Summary Cards -->
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Total Food Items</span>
          <span class="stat-icon green"><i data-lucide="package"></i></span>
        </div>
        <div class="stat-value">${summary.totalItems}</div>
        <div class="stat-meta">Tracked product types</div>
      </div>

      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Total Available Qty</span>
          <span class="stat-icon green"><i data-lucide="boxes"></i></span>
        </div>
        <div class="stat-value">${formatQty(summary.totalAvailableQty)}</div>
        <div class="stat-meta">Across ${expiryBreakdown.totalActiveBatches} active batches</div>
      </div>

      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Expiring Soon</span>
          <span class="stat-icon amber"><i data-lucide="clock-alert"></i></span>
        </div>
        <div class="stat-value">${summary.expiringSoonCount}</div>
        <div class="stat-meta">Batches nearing or at expiry</div>
      </div>

      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Expired Batches</span>
          <span class="stat-icon red"><i data-lucide="alert-octagon"></i></span>
        </div>
        <div class="stat-value">${summary.expiredBatchesCount}</div>
        <div class="stat-meta">Past recorded expiry date</div>
      </div>

      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Low-Stock Items</span>
          <span class="stat-icon amber"><i data-lucide="trending-down"></i></span>
        </div>
        <div class="stat-value">${summary.lowStockCount}</div>
        <div class="stat-meta">At or below minimum stock</div>
      </div>

      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Total Discarded Qty</span>
          <span class="stat-icon red"><i data-lucide="trash-2"></i></span>
        </div>
        <div class="stat-value">${formatQty(summary.totalDiscardedQty)}</div>
        <div class="stat-meta">Recorded food waste</div>
      </div>
    </div>

    <!-- Middle Row -->
    <div class="grid-2">
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="calendar-clock"></i> Expiry Overview</h2>
            <p class="card-subtitle">Active batches grouped by recorded expiry status</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="dash-view-expiry">View Alerts</button>
        </div>
        <div class="card-body">
          <div class="expiry-overview-list">
            <div class="expiry-row">
              <div class="expiry-row-head">
                <span class="cell-strong">Normal</span>
                <span>${expiryBreakdown.normal} batches (${pct(expiryBreakdown.normal)}%)</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill green" style="width:${pct(expiryBreakdown.normal)}%;"></div>
              </div>
            </div>

            <div class="expiry-row">
              <div class="expiry-row-head">
                <span class="cell-strong">Expiring Soon</span>
                <span>${expiryBreakdown.soon} batches (${pct(expiryBreakdown.soon)}%)</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill amber" style="width:${pct(expiryBreakdown.soon)}%;"></div>
              </div>
            </div>

            <div class="expiry-row">
              <div class="expiry-row-head">
                <span class="cell-strong">Expires Today</span>
                <span>${expiryBreakdown.today} batches (${pct(expiryBreakdown.today)}%)</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill orange" style="width:${pct(expiryBreakdown.today)}%;"></div>
              </div>
            </div>

            <div class="expiry-row">
              <div class="expiry-row-head">
                <span class="cell-strong">Past Recorded Expiry Date</span>
                <span>${expiryBreakdown.expired} batches (${pct(expiryBreakdown.expired)}%)</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill red" style="width:${pct(expiryBreakdown.expired)}%;"></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="bar-chart-2"></i> Inventory by Category</h2>
            <p class="card-subtitle">Total available quantity across food categories</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="dash-view-inventory">Open Inventory</button>
        </div>
        <div class="card-body">
          ${renderCategoryProgressList(categoryStats, {
            labelKey: "category",
            valueKey: "totalQty",
            subLabelFn: (row) => `${formatQty(row.totalQty)} units (${row.itemCount} items)`,
            barColor: "#15803d",
            emptyText: "No inventory categories yet.",
          })}
        </div>
      </section>
    </div>

    <!-- Bottom Row -->
    <div class="grid-2">
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="alert-triangle"></i> Items Needing Attention</h2>
            <p class="card-subtitle">Batches past recorded expiry date or expiring soon (FEFO)</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="dash-view-recipes">Recipe Ideas</button>
        </div>
        <div class="card-body" style="padding:0;">
          ${
            attentionBatches.length === 0
              ? `<div class="empty-state"><p>All active batches are within normal expiry range.</p></div>`
              : `
                <div class="table-responsive" style="border:none;border-radius:0;">
                  <table>
                    <thead>
                      <tr>
                        <th>Item &amp; Batch</th>
                        <th>Remaining</th>
                        <th>Recorded Expiry</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${attentionBatches
                        .map(
                          (b) => `
                          <tr>
                            <td>
                              <div class="cell-strong">${escapeHtml(b.itemName)}</div>
                              <div class="cell-muted">${escapeHtml(b.id)}</div>
                            </td>
                            <td>${formatQty(b.remainingQuantity)} ${escapeHtml(b.unit)}</td>
                            <td>
                              <div>${formatDateDisplay(b.expiryDate)}</div>
                              <div class="cell-muted">${formatRelativeDays(b.expiryStatus.daysLeft)}</div>
                            </td>
                            <td><span class="badge ${b.expiryStatus.badgeClass}">${escapeHtml(b.expiryStatus.label)}</span></td>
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

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="history"></i> Recent Inventory Activity</h2>
            <p class="card-subtitle">Latest consumed and discarded stock entries</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="dash-view-reports">Full Reports</button>
        </div>
        <div class="card-body">
          ${
            recentActivity.length === 0
              ? `<div class="empty-state"><p>No usage or waste recorded yet.</p></div>`
              : `
                <div class="activity-list">
                  ${recentActivity
                    .map(
                      (a) => `
                      <div class="activity-item">
                        <div class="activity-main">
                          <div class="activity-title">
                            ${escapeHtml(a.itemName)} — ${formatQty(a.quantity)} ${escapeHtml(a.unit)}
                          </div>
                          <div class="activity-meta">
                            Batch ${escapeHtml(a.batchId)} • ${formatDateDisplay(a.date)}${a.notes ? ` • ${escapeHtml(a.notes)}` : ""}
                          </div>
                        </div>
                        <span class="badge ${a.type === "Discarded" ? "badge-expired" : "badge-normal"}">
                          ${escapeHtml(a.type)}
                        </span>
                      </div>
                    `
                    )
                    .join("")}
                </div>
              `
          }
        </div>
      </section>
    </div>
  `;

  document.getElementById("qa-add-item").addEventListener("click", () => modals.openItemForm());
  document.getElementById("qa-add-batch").addEventListener("click", () => modals.openAddBatchForm());
  document.getElementById("qa-record-usage").addEventListener("click", () => modals.openRecordUsageForm());

  document.getElementById("dash-view-expiry").addEventListener("click", () => navigate("expiry"));
  document.getElementById("dash-view-inventory").addEventListener("click", () => navigate("inventory"));
  document.getElementById("dash-view-recipes").addEventListener("click", () => navigate("recipes"));
  document.getElementById("dash-view-reports").addEventListener("click", () => navigate("reports"));
}
