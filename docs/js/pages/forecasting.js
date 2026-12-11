/**
 * FoodWise — Consumption Forecasting Page
 * Uses transparent rule-based calculations from historical consumption records.
 */

import { apiClient } from "../api/apiClient.js";
import { mountBarChart } from "../components/charts.js";
import { CATEGORIES, computeConsumptionForecasts } from "../utils/domainUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

let daysPeriod = 30;
let catFilter = "all";
let itemFilter = "all";

export async function renderForecastingPage(container, { navigate, refreshIcons }) {
  const [items, batches, usageHistory, shoppingList] = await Promise.all([
    apiClient.getItems(),
    apiClient.getBatches(),
    apiClient.getUsageHistory(),
    apiClient.getShoppingList(),
  ]);

  const forecast = computeConsumptionForecasts(items, batches, usageHistory, shoppingList, {
    daysPeriod,
    category: catFilter,
    itemId: itemFilter,
  });

  const runOutSoonCount = forecast.rows.filter((r) => r.daysRemaining !== null && r.daysRemaining <= 3).length;
  const overstockCount = forecast.rows.filter((r) => r.status === "Potential Overstock").length;
  const noHistoryCount = forecast.rows.filter((r) => r.avgDaily === 0).length;

  const catOptions = CATEGORIES.map(
    (c) => `<option value="${escapeHtml(c)}" ${catFilter === c ? "selected" : ""}>${escapeHtml(c)}</option>`
  ).join("");
  const itemOptions = items
    .map((i) => `<option value="${escapeHtml(i.id)}" ${itemFilter === i.id ? "selected" : ""}>${escapeHtml(i.name)}</option>`)
    .join("");

  const chartRows = forecast.rows.filter((r) => r.totalConsumed > 0).slice(0, 8);

  container.innerHTML = `
    <div class="page-enter">
      <div class="notice-banner info" role="note">
        <i data-lucide="info"></i>
        <div>
          <strong>Transparent Forecast Formula:</strong> Estimates below are mathematical forecasts, not guaranteed predictions.
          <code>Avg Daily = Total Consumed / ${daysPeriod} days</code> &bull;
          <code>Est. Days Left = Usable Stock / Avg Daily</code>.
        </div>
      </div>

      <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));">
        <div class="stat-card stagger-1">
          <div class="stat-top"><span class="stat-label">May Run Out (&le;3d)</span><span class="stat-icon red"><i data-lucide="alert-triangle"></i></span></div>
          <div class="stat-value">${runOutSoonCount}</div>
          <div class="stat-meta">Based on ${daysPeriod}-day consumption</div>
        </div>
        <div class="stat-card stagger-2">
          <div class="stat-top"><span class="stat-label">Potential Overstock</span><span class="stat-icon amber"><i data-lucide="layers"></i></span></div>
          <div class="stat-value">${overstockCount}</div>
          <div class="stat-meta">&ge;45 days estimated stock</div>
        </div>
        <div class="stat-card stagger-3">
          <div class="stat-top"><span class="stat-label">Insufficient History</span><span class="stat-icon"><i data-lucide="help-circle"></i></span></div>
          <div class="stat-value">${noHistoryCount}</div>
          <div class="stat-meta">Zero consumption in window</div>
        </div>
      </div>

      <!-- Filters -->
      <div class="card" style="margin-bottom:20px;">
        <div class="card-body">
          <div class="toolbar-filters">
            <select class="form-control" id="fc-days" style="width:auto;min-width:165px;">
              <option value="7" ${daysPeriod === 7 ? "selected" : ""}>Last 7 Days Window</option>
              <option value="30" ${daysPeriod === 30 ? "selected" : ""}>Last 30 Days Window</option>
              <option value="90" ${daysPeriod === 90 ? "selected" : ""}>Last 90 Days Window</option>
            </select>
            <select class="form-control" id="fc-cat" style="width:auto;min-width:165px;">
              <option value="all" ${catFilter === "all" ? "selected" : ""}>All Categories</option>
              ${catOptions}
            </select>
            <select class="form-control" id="fc-item" style="width:auto;min-width:165px;">
              <option value="all" ${itemFilter === "all" ? "selected" : ""}>All Ingredients</option>
              ${itemOptions}
            </select>
            <button type="button" class="btn btn-secondary btn-sm" id="fc-goto-restock" style="margin-left:auto;">
              Open Smart Restock Planner
            </button>
          </div>
        </div>
      </div>

      <!-- Historical vs Projected 7-Day Chart -->
      <section class="card" style="margin-bottom:20px;">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="bar-chart-3"></i> Estimated 7-Day Future Demand (Forecast)</h2>
            <p class="card-subtitle">Projected consumption over the next 7 days based on average daily usage</p>
          </div>
        </div>
        <div class="card-body">
          ${
            chartRows.length === 0
              ? `<div class="empty-state"><p>No consumption history in the selected ${daysPeriod}-day window.</p></div>`
              : `<div class="chart-container"><canvas id="fc-demand-chart"></canvas></div>`
          }
        </div>
      </section>

      <!-- Forecast Table -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="table"></i> Ingredient Consumption Forecasts (${forecast.rows.length})</h2>
            <p class="card-subtitle">Sorted by shortest estimated days remaining</p>
          </div>
        </div>
        <div class="card-body" style="padding:0;">
          <div class="table-responsive" style="border:none;border-radius:0;">
            <table>
              <thead>
                <tr>
                  <th>Ingredient</th>
                  <th>Usable Stock</th>
                  <th>Consumed (${daysPeriod}d)</th>
                  <th>Avg Daily Rate</th>
                  <th>Est. Days Left</th>
                  <th>7-Day Forecast</th>
                  <th>Suggested Restock</th>
                  <th>Forecast Status</th>
                </tr>
              </thead>
              <tbody>
                ${forecast.rows
                  .map(
                    (r) => `
                    <tr>
                      <td>
                        <div class="cell-strong">${escapeHtml(r.name)}</div>
                        <div class="cell-muted">${escapeHtml(r.category)}</div>
                      </td>
                      <td class="cell-strong">${formatQty(r.usableStock)} ${escapeHtml(r.unit)}</td>
                      <td>${formatQty(r.totalConsumed)} ${escapeHtml(r.unit)}</td>
                      <td>${r.avgDaily > 0 ? `${r.avgDaily} ${escapeHtml(r.unit)}/day` : "0 / day"}</td>
                      <td class="cell-strong">${r.daysRemaining !== null ? `${r.daysRemaining} days` : "N/A"}</td>
                      <td>${r.projected7d > 0 ? `${formatQty(r.projected7d)} ${escapeHtml(r.unit)}` : "—"}</td>
                      <td>${r.suggestedRestock > 0 ? `${formatQty(r.suggestedRestock)} ${escapeHtml(r.unit)}` : "0"}</td>
                      <td><span class="badge ${r.badgeClass}">${escapeHtml(r.status)}</span></td>
                    </tr>
                  `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  `;

  if (chartRows.length > 0) {
    mountBarChart("fc-demand-chart", {
      labels: chartRows.map((r) => `${r.name} (${r.unit})`),
      values: chartRows.map((r) => r.projected7d),
      label: "7-Day Projected Demand",
      color: "#059669",
    });
  }

  const rerender = async () => {
    await renderForecastingPage(container, { navigate, refreshIcons });
    refreshIcons();
  };
  document.getElementById("fc-days").addEventListener("change", (e) => { daysPeriod = Number(e.target.value); rerender(); });
  document.getElementById("fc-cat").addEventListener("change", (e) => { catFilter = e.target.value; rerender(); });
  document.getElementById("fc-item").addEventListener("change", (e) => { itemFilter = e.target.value; rerender(); });
  document.getElementById("fc-goto-restock").addEventListener("click", () => navigate("restock"));
}
