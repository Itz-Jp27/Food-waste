/**
 * FoodWise 2.0 Dashboard Page
 * Includes animated counters, live mode indicator, waste reduction stats, and Chart.js preview.
 */

import { apiClient } from "../api/apiClient.js";
import { getActiveMode, getModePreference } from "../api/modeManager.js";
import { renderCategoryProgressList, mountBarChart } from "../components/charts.js";
import { formatDateDisplay, formatRelativeDays } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

function animateCounters(root) {
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.querySelectorAll("[data-count-to]").forEach((el) => {
    const target = Number(el.dataset.countTo);
    const suffix = el.dataset.countSuffix || "";
    if (Number.isNaN(target) || prefersReduced) {
      el.textContent = `${formatQty(target)}${suffix}`;
      return;
    }
    const duration = 520;
    const start = performance.now();
    const isFloat = !Number.isInteger(target);

    const step = (now) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = target * eased;
      el.textContent = isFloat
        ? `${current.toFixed(1).replace(/\.0$/, "")}${suffix}`
        : `${Math.round(current)}${suffix}`;
      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        el.textContent = `${formatQty(target)}${suffix}`;
      }
    };
    requestAnimationFrame(step);
  });
}

export async function renderDashboardPage(container, { modals, navigate }) {
  // Brief skeleton loading state
  container.innerHTML = `
    <div class="stats-grid">
      ${Array(6)
        .fill(
          `<div class="stat-card"><div class="skeleton-line" style="width:60%;"></div><div class="skeleton-line" style="height:26px;width:45%;"></div></div>`
        )
        .join("")}
    </div>
  `;

  const [data, reports] = await Promise.all([
    apiClient.getDashboard(),
    apiClient.getReports(),
  ]);

  const { summary, expiryBreakdown, categoryStats, recentActivity, attentionBatches } = data;
  const totalBatches = Math.max(expiryBreakdown.totalActiveBatches, 1);
  const pct = (count) => Math.round((count / totalBatches) * 100);

  const activeMode = getActiveMode();
  const modePref = getModePreference();
  const modeLabel =
    activeMode === "backend"
      ? "Backend Mode (Flask + SQLite)"
      : "Demo Mode (Sample / Local Storage)";

  container.innerHTML = `
    <div class="page-enter">
      <!-- Active Mode & Quick Actions -->
      <div class="quick-actions-bar">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:14px;color:var(--text-primary);">Quick Actions</strong>
            <span class="badge ${activeMode === "backend" ? "badge-normal" : "badge-neutral"}">
              ${escapeHtml(modeLabel)}${modePref === "auto" ? " • Auto" : ""}
            </span>
          </div>
          <div class="cell-muted">All metrics below are calculated dynamically from current records</div>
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
          <div class="stat-value" data-count-to="${summary.totalItems}">${summary.totalItems}</div>
          <div class="stat-meta">Tracked product types</div>
        </div>

        <div class="stat-card">
          <div class="stat-top">
            <span class="stat-label">Total Available Qty</span>
            <span class="stat-icon green"><i data-lucide="boxes"></i></span>
          </div>
          <div class="stat-value" data-count-to="${summary.totalAvailableQty}">${formatQty(summary.totalAvailableQty)}</div>
          <div class="stat-meta">Across ${expiryBreakdown.totalActiveBatches} active batches</div>
        </div>

        <div class="stat-card">
          <div class="stat-top">
            <span class="stat-label">Expiring Soon</span>
            <span class="stat-icon amber"><i data-lucide="clock-alert"></i></span>
          </div>
          <div class="stat-value" data-count-to="${summary.expiringSoonCount}">${summary.expiringSoonCount}</div>
          <div class="stat-meta">Batches nearing or at expiry</div>
        </div>

        <div class="stat-card">
          <div class="stat-top">
            <span class="stat-label">Expired Batches</span>
            <span class="stat-icon red"><i data-lucide="alert-octagon"></i></span>
          </div>
          <div class="stat-value" data-count-to="${summary.expiredBatchesCount}">${summary.expiredBatchesCount}</div>
          <div class="stat-meta">Past recorded expiry date</div>
        </div>

        <div class="stat-card">
          <div class="stat-top">
            <span class="stat-label">Low-Stock Alerts</span>
            <span class="stat-icon amber"><i data-lucide="trending-down"></i></span>
          </div>
          <div class="stat-value" data-count-to="${summary.lowStockCount}">${summary.lowStockCount}</div>
          <div class="stat-meta">At or below minimum stock</div>
        </div>

        <div class="stat-card">
          <div class="stat-top">
            <span class="stat-label">Total Consumed</span>
            <span class="stat-icon green"><i data-lucide="utensils"></i></span>
          </div>
          <div class="stat-value" data-count-to="${summary.totalConsumedQty}">${formatQty(summary.totalConsumedQty)}</div>
          <div class="stat-meta">Units utilized cleanly</div>
        </div>

        <div class="stat-card">
          <div class="stat-top">
            <span class="stat-label">Total Discarded</span>
            <span class="stat-icon red"><i data-lucide="trash-2"></i></span>
          </div>
          <div class="stat-value" data-count-to="${summary.totalDiscardedQty}">${formatQty(summary.totalDiscardedQty)}</div>
          <div class="stat-meta">Recorded food waste</div>
        </div>

        <div class="stat-card">
          <div class="stat-top">
            <span class="stat-label">Utilization Rate</span>
            <span class="stat-icon green"><i data-lucide="shield-check"></i></span>
          </div>
          <div class="stat-value" data-count-to="${summary.wasteReductionRate}" data-count-suffix="%">${summary.wasteReductionRate}%</div>
          <div class="stat-meta">${formatQty(summary.totalDonatedQty)} units donated</div>
        </div>
      </div>

      <!-- Charts & Overview Row -->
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
              <h2 class="card-title"><i data-lucide="bar-chart-2"></i> Category-Wise Analytics</h2>
              <p class="card-subtitle">Total available quantity across food categories</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-view-inventory">Open Inventory</button>
          </div>
          <div class="card-body">
            ${renderCategoryProgressList(categoryStats, {
              labelKey: "category",
              valueKey: "totalQty",
              subLabelFn: (row) => `${formatQty(row.totalQty)} units (${row.itemCount} items)`,
              barColor: "#059669",
              emptyText: "No inventory categories yet.",
            })}
          </div>
        </section>
      </div>

      <!-- Monthly Waste Chart + Attention Items -->
      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="trending-down"></i> Monthly Waste Trend</h2>
              <p class="card-subtitle">Discarded quantity per month</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-view-reports">Full Analytics</button>
          </div>
          <div class="card-body">
            ${
              reports.monthlySeries.length === 0
                ? `<div class="empty-state"><p>No monthly waste records yet.</p></div>`
                : `<div class="chart-container"><canvas id="dash-monthly-waste-chart"></canvas></div>`
            }
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="history"></i> Recent Activity History</h2>
              <p class="card-subtitle">Latest consumed and discarded stock entries</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-view-recipes">Recipe Ideas</button>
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
                              ${a.undone ? `<span class="badge badge-neutral" style="margin-left:6px;">Undone</span>` : ""}
                            </div>
                            <div class="activity-meta">
                              Batch ${escapeHtml(a.batchId)} • ${formatDateDisplay(a.date)}${a.reason ? ` • ${escapeHtml(a.reason)}` : ""}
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

      <!-- Items Needing Attention -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="alert-triangle"></i> Priority Attention Queue (FEFO)</h2>
            <p class="card-subtitle">Batches past recorded expiry date or approaching expiry</p>
          </div>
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
                        <th>Location</th>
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
                            <td>${escapeHtml(b.storageLocation || "Main Pantry")}</td>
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
    </div>
  `;

  animateCounters(container);

  if (reports.monthlySeries.length > 0) {
    mountBarChart("dash-monthly-waste-chart", {
      labels: reports.monthlySeries.map((m) => m.label),
      values: reports.monthlySeries.map((m) => m.discarded),
      label: "Discarded",
      color: "#dc2626",
    });
  }

  document.getElementById("qa-add-item").addEventListener("click", () => modals.openItemForm());
  document.getElementById("qa-add-batch").addEventListener("click", () => modals.openAddBatchForm());
  document.getElementById("qa-record-usage").addEventListener("click", () => modals.openRecordUsageForm());

  document.getElementById("dash-view-expiry").addEventListener("click", () => navigate("expiry"));
  document.getElementById("dash-view-inventory").addEventListener("click", () => navigate("inventory"));
  document.getElementById("dash-view-recipes").addEventListener("click", () => navigate("recipes"));
  document.getElementById("dash-view-reports").addEventListener("click", () => navigate("reports"));
}
