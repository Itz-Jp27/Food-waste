/**
 * FoodWise Reports & Usage History Page
 */

import { apiClient } from "../api/apiClient.js";
import {
  renderCategoryProgressList,
  mountBarChart,
} from "../components/charts.js";
import { formatDateDisplay } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

export async function renderReportsPage(container, { modals }) {
  const reports = await apiClient.getReports();
  const { summary, categoryWaste, monthlySeries, usageHistory } = reports;

  container.innerHTML = `
    <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));">
      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Total Food Consumed</span>
          <span class="stat-icon green"><i data-lucide="utensils"></i></span>
        </div>
        <div class="stat-value">${formatQty(summary.totalConsumed)}</div>
        <div class="stat-meta">Units utilized in kitchen/sales</div>
      </div>

      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Total Food Discarded</span>
          <span class="stat-icon red"><i data-lucide="trash-2"></i></span>
        </div>
        <div class="stat-value">${formatQty(summary.totalDiscarded)}</div>
        <div class="stat-meta">Units recorded as waste</div>
      </div>

      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Waste Percentage</span>
          <span class="stat-icon amber"><i data-lucide="percent"></i></span>
        </div>
        <div class="stat-value">${summary.wastePercentage}%</div>
        <div class="stat-meta">Discarded share of total usage</div>
      </div>

      <div class="stat-card">
        <div class="stat-top">
          <span class="stat-label">Usage Transactions</span>
          <span class="stat-icon"><i data-lucide="clipboard-list"></i></span>
        </div>
        <div class="stat-value">${summary.totalTransactions}</div>
        <div class="stat-meta">Consumed &amp; discarded entries</div>
      </div>
    </div>

    <div class="grid-2">
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="bar-chart-3"></i> Monthly Consumption</h2>
            <p class="card-subtitle">Total quantity consumed per month</p>
          </div>
        </div>
        <div class="card-body">
          ${
            monthlySeries.length === 0
              ? `<div class="empty-state"><p>No consumption records yet.</p></div>`
              : `<div class="chart-container"><canvas id="chart-monthly-consumed"></canvas></div>`
          }
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="trending-down"></i> Monthly Waste</h2>
            <p class="card-subtitle">Total quantity discarded per month</p>
          </div>
        </div>
        <div class="card-body">
          ${
            monthlySeries.length === 0
              ? `<div class="empty-state"><p>No waste records yet.</p></div>`
              : `<div class="chart-container"><canvas id="chart-monthly-waste"></canvas></div>`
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

    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title"><i data-lucide="history"></i> Usage &amp; Waste History</h2>
          <p class="card-subtitle">Complete log of consumed and discarded batch quantities</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="rep-record-usage-btn">
          <i data-lucide="clipboard-minus"></i>
          <span>Record Usage</span>
        </button>
      </div>
      <div class="card-body" style="padding:0;">
        ${
          usageHistory.length === 0
            ? `<div class="empty-state"><p>No usage or waste entries recorded yet.</p></div>`
            : `
              <div class="table-responsive" style="border:none;border-radius:0;">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Food Item</th>
                      <th>Category</th>
                      <th>Batch ID</th>
                      <th>Type</th>
                      <th>Quantity</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${usageHistory
                      .map(
                        (u) => `
                        <tr>
                          <td>${formatDateDisplay(u.date)}</td>
                          <td class="cell-strong">${escapeHtml(u.itemName)}</td>
                          <td>${escapeHtml(u.category)}</td>
                          <td>${escapeHtml(u.batchId)}</td>
                          <td>
                            <span class="badge ${u.type === "Discarded" ? "badge-expired" : "badge-normal"}">
                              ${escapeHtml(u.type)}
                            </span>
                          </td>
                          <td class="cell-strong">${formatQty(u.quantity)} ${escapeHtml(u.unit)}</td>
                          <td class="cell-muted">${escapeHtml(u.notes || "—")}</td>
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

  if (monthlySeries.length > 0) {
    const labels = monthlySeries.map((m) => m.label);
    mountBarChart("chart-monthly-consumed", {
      labels,
      values: monthlySeries.map((m) => m.consumed),
      label: "Consumed",
      color: "#15803d",
    });
    mountBarChart("chart-monthly-waste", {
      labels,
      values: monthlySeries.map((m) => m.discarded),
      label: "Discarded",
      color: "#dc2626",
    });
  }

  document
    .getElementById("rep-record-usage-btn")
    .addEventListener("click", () => modals.openRecordUsageForm());
}
