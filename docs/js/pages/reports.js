/**
 * FoodWise 2.0 — Analytics & Reports Page
 * Includes Daily/Weekly/Monthly trends, Estimated Financial & Environmental Impact (with assumptions),
 * Date filters, Undo with Audit Trail, CSV export, and Print-friendly PDF reporting.
 */

import { apiClient } from "../api/apiClient.js";
import { renderCategoryProgressList, mountBarChart } from "../components/charts.js";
import { formatDateDisplay } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

let periodTab = "monthly"; // 'daily' | 'weekly' | 'monthly'
let filterStart = "";
let filterEnd = "";
let filterType = "all";

function exportUsageCsv(rows) {
  const headers = ["ID", "Date", "Food Item", "Category", "Batch ID", "Type", "Quantity", "Unit", "Reason", "Notes", "Status"];
  const dataRows = rows.map((u) => [
    u.id,
    formatDateDisplay(u.date),
    u.itemName,
    u.category,
    u.batchId,
    u.type,
    u.quantity,
    u.unit,
    u.reason || "",
    u.notes || "",
    u.undone ? `Undone (${u.undoneAt || ""})` : "Active",
  ]);
  const csv = [headers, ...dataRows]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "foodwise-usage-report.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export async function renderReportsPage(container, { modals, showToast, onDataChanged, refreshIcons }) {
  const reports = await apiClient.getReports();
  const { summary, categoryWaste, monthlySeries, dailySeries, weeklySeries, usageHistory } = reports;

  const activeSeries =
    periodTab === "daily" ? dailySeries : periodTab === "weekly" ? weeklySeries : monthlySeries;

  const filteredHistory = usageHistory.filter((u) => {
    const matchType = filterType === "all" || u.type === filterType;
    const matchStart = !filterStart || (u.date && u.date >= filterStart);
    const matchEnd = !filterEnd || (u.date && u.date <= filterEnd);
    return matchType && matchStart && matchEnd;
  });

  container.innerHTML = `
    <div class="page-enter">
      <!-- Export & Print Toolbar -->
      <div class="quick-actions-bar no-print">
        <div>
          <strong style="font-size:14px;">Analytics &amp; Impact Reports</strong>
          <div class="cell-muted">Export usage logs to CSV or print a clean PDF summary</div>
        </div>
        <div class="quick-actions-buttons">
          <button type="button" class="btn btn-secondary btn-sm" id="rep-export-csv-btn">
            <i data-lucide="download"></i>
            <span>Export CSV</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="rep-print-btn">
            <i data-lucide="printer"></i>
            <span>Print / Save PDF</span>
          </button>
          <button type="button" class="btn btn-primary btn-sm" id="rep-record-usage-btn">
            <i data-lucide="clipboard-minus"></i>
            <span>Record Usage</span>
          </button>
        </div>
      </div>

      <!-- Summary Cards -->
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Total Consumed</span><span class="stat-icon green"><i data-lucide="utensils"></i></span></div>
          <div class="stat-value">${formatQty(summary.totalConsumed)}</div>
          <div class="stat-meta">Units utilized cleanly</div>
        </div>

        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Total Discarded</span><span class="stat-icon red"><i data-lucide="trash-2"></i></span></div>
          <div class="stat-value">${formatQty(summary.totalDiscarded)}</div>
          <div class="stat-meta">Units recorded as waste</div>
        </div>

        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Waste Percentage</span><span class="stat-icon amber"><i data-lucide="percent"></i></span></div>
          <div class="stat-value">${summary.wastePercentage}%</div>
          <div class="stat-meta">Discarded share of total usage</div>
        </div>

        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Est. Money Saved</span><span class="stat-icon green"><i data-lucide="indian-rupee"></i></span></div>
          <div class="stat-value">₹${formatQty(summary.estimatedMoneySaved)}</div>
          <div class="stat-meta">Estimated (₹120 / saved unit)</div>
        </div>

        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Est. CO₂ Avoided</span><span class="stat-icon green"><i data-lucide="leaf"></i></span></div>
          <div class="stat-value">${formatQty(summary.estimatedCo2AvoidedKg)} kg</div>
          <div class="stat-meta">Estimated (2.5 kg CO₂e / unit)</div>
        </div>
      </div>

      <div class="notice-banner info" role="note">
        <i data-lucide="info"></i>
        <div>
          <strong>Estimated Impact Assumptions:</strong> Financial and environmental figures are educational estimates calculated from your actual active <em>Consumed + Donated</em> units using a baseline of <strong>₹120 per unit</strong> and <strong>2.5 kg CO₂e per unit</strong>.
        </div>
      </div>

      <!-- Period Tabs + Charts -->
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:10px;">
        <h3 style="margin:0;font-size:15px;">Consumption &amp; Waste Trends</h3>
        <div class="tab-group no-print">
          <button type="button" class="tab-btn ${periodTab === "daily" ? "active" : ""}" data-period="daily">Daily</button>
          <button type="button" class="tab-btn ${periodTab === "weekly" ? "active" : ""}" data-period="weekly">Weekly</button>
          <button type="button" class="tab-btn ${periodTab === "monthly" ? "active" : ""}" data-period="monthly">Monthly</button>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="bar-chart-3"></i> ${periodTab.charAt(0).toUpperCase() + periodTab.slice(1)} Consumption</h2>
              <p class="card-subtitle">Active consumed quantities</p>
            </div>
          </div>
          <div class="card-body">
            ${
              activeSeries.length === 0
                ? `<div class="empty-state"><p>No consumption records yet.</p></div>`
                : `<div class="chart-container"><canvas id="chart-period-consumed"></canvas></div>`
            }
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="trending-down"></i> ${periodTab.charAt(0).toUpperCase() + periodTab.slice(1)} Waste</h2>
              <p class="card-subtitle">Active discarded quantities</p>
            </div>
          </div>
          <div class="card-body">
            ${
              activeSeries.length === 0
                ? `<div class="empty-state"><p>No waste records yet.</p></div>`
                : `<div class="chart-container"><canvas id="chart-period-waste"></canvas></div>`
            }
          </div>
        </section>
      </div>

      <section class="card" style="margin-bottom:20px;">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="pie-chart"></i> Category-Wise Waste</h2>
            <p class="card-subtitle">Discarded quantity grouped by food category</p>
          </div>
        </div>
        <div class="card-body">
          ${renderCategoryProgressList(categoryWaste, {
            labelKey: "category",
            valueKey: "quantity",
            subLabelFn: (row) => `${formatQty(row.quantity)} units discarded`,
            barColor: "#dc2626",
            emptyText: "No discarded food recorded yet.",
          })}
        </div>
      </section>

      <!-- Usage & Waste History + Audit Trail -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="history"></i> Usage &amp; Waste History (Audit Trail)</h2>
            <p class="card-subtitle">Filter by date or type; undo mistakes to restore batch stock</p>
          </div>
        </div>
        <div class="card-body">
          <div class="table-toolbar no-print">
            <div class="toolbar-filters">
              <select class="form-control" id="rep-type-filter" style="width:auto;min-width:140px;">
                <option value="all" ${filterType === "all" ? "selected" : ""}>All Types</option>
                <option value="Consumed" ${filterType === "Consumed" ? "selected" : ""}>Consumed</option>
                <option value="Discarded" ${filterType === "Discarded" ? "selected" : ""}>Discarded</option>
              </select>
              <input type="date" class="form-control" id="rep-start-date" value="${escapeHtml(filterStart)}" style="width:auto;" title="From date" />
              <input type="date" class="form-control" id="rep-end-date" value="${escapeHtml(filterEnd)}" style="width:auto;" title="To date" />
              <button type="button" class="btn btn-ghost btn-sm" id="rep-clear-filters">Clear</button>
            </div>
            <div class="cell-muted">Showing ${filteredHistory.length} of ${usageHistory.length} entries</div>
          </div>

          ${
            filteredHistory.length === 0
              ? `<div class="empty-state"><p>No usage or waste entries match your filter.</p></div>`
              : `
                <div class="table-responsive">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Food Item</th>
                        <th>Batch</th>
                        <th>Type</th>
                        <th>Quantity</th>
                        <th>Reason &amp; Notes</th>
                        <th class="no-print">Audit</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${filteredHistory
                        .map(
                          (u) => `
                          <tr style="${u.undone ? "opacity:0.55;" : ""}">
                            <td>${formatDateDisplay(u.date)}</td>
                            <td>
                              <div class="cell-strong">${escapeHtml(u.itemName)}</div>
                              <div class="cell-muted">${escapeHtml(u.category)}</div>
                            </td>
                            <td>${escapeHtml(u.batchId)}</td>
                            <td>
                              <span class="badge ${u.type === "Discarded" ? "badge-expired" : "badge-normal"}">
                                ${escapeHtml(u.type)}
                              </span>
                            </td>
                            <td class="cell-strong" style="${u.undone ? "text-decoration:line-through;" : ""}">
                              ${formatQty(u.quantity)} ${escapeHtml(u.unit)}
                            </td>
                            <td>
                              <div>${escapeHtml(u.reason || "—")}</div>
                              ${u.notes ? `<div class="cell-muted">${escapeHtml(u.notes)}</div>` : ""}
                            </td>
                            <td class="no-print">
                              ${
                                u.undone
                                  ? `<span class="badge badge-neutral" title="Undone at ${escapeHtml(u.undoneAt || "")}">Undone</span>`
                                  : `<button type="button" class="btn btn-secondary btn-sm rep-undo-btn" data-id="${escapeHtml(u.id)}">Undo</button>`
                              }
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
    </div>
  `;

  if (activeSeries.length > 0) {
    const labels = activeSeries.map((m) => m.label);
    mountBarChart("chart-period-consumed", {
      labels,
      values: activeSeries.map((m) => m.consumed),
      label: "Consumed",
      color: "#059669",
    });
    mountBarChart("chart-period-waste", {
      labels,
      values: activeSeries.map((m) => m.discarded),
      label: "Discarded",
      color: "#dc2626",
    });
  }

  container.querySelectorAll("[data-period]").forEach((btn) => {
    btn.addEventListener("click", () => {
      periodTab = btn.dataset.period;
      renderReportsPage(container, { modals, showToast, onDataChanged, refreshIcons });
      refreshIcons();
    });
  });

  document.getElementById("rep-type-filter").addEventListener("change", (e) => {
    filterType = e.target.value;
    renderReportsPage(container, { modals, showToast, onDataChanged, refreshIcons });
    refreshIcons();
  });
  document.getElementById("rep-start-date").addEventListener("change", (e) => {
    filterStart = e.target.value;
    renderReportsPage(container, { modals, showToast, onDataChanged, refreshIcons });
    refreshIcons();
  });
  document.getElementById("rep-end-date").addEventListener("change", (e) => {
    filterEnd = e.target.value;
    renderReportsPage(container, { modals, showToast, onDataChanged, refreshIcons });
    refreshIcons();
  });
  document.getElementById("rep-clear-filters").addEventListener("click", () => {
    filterType = "all";
    filterStart = "";
    filterEnd = "";
    renderReportsPage(container, { modals, showToast, onDataChanged, refreshIcons });
    refreshIcons();
  });

  document.getElementById("rep-export-csv-btn").addEventListener("click", () => {
    exportUsageCsv(filteredHistory);
    showToast("Exported usage report CSV.");
  });
  document.getElementById("rep-print-btn").addEventListener("click", () => window.print());
  document.getElementById("rep-record-usage-btn").addEventListener("click", () => modals.openRecordUsageForm());

  container.querySelectorAll(".rep-undo-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      modals.openConfirm({
        title: "Undo Usage Record",
        message: "Restore this quantity back to the original batch and mark this transaction as Undone in the audit trail?",
        confirmLabel: "Undo & Restore Stock",
        danger: false,
        onConfirm: async () => {
          await apiClient.undoUsage(btn.dataset.id);
          showToast("Usage entry undone and batch quantity restored.");
          await onDataChanged();
        },
      });
    });
  });
}
