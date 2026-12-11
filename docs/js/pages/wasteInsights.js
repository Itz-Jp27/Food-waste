/**
 * FoodWise — Waste Reason Intelligence Page
 * Analyzes real discard transactions by predefined reasons, ingredients, and trends.
 */

import { apiClient } from "../api/apiClient.js";
import { mountBarChart, renderCategoryProgressList } from "../components/charts.js";
import { CATEGORIES, computeWasteReasonInsights } from "../utils/domainUtils.js";
import { formatDateDisplay } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

let startFilter = "";
let endFilter = "";
let catFilter = "all";
let itemFilter = "all";

export async function renderWasteInsightsPage(container, { modals, refreshIcons }) {
  const [usageHistory, items] = await Promise.all([
    apiClient.getUsageHistory(),
    apiClient.getItems(),
  ]);

  const insights = computeWasteReasonInsights(usageHistory, {
    startDate: startFilter,
    endDate: endFilter,
    category: catFilter,
    itemId: itemFilter,
  });

  const catOptions = CATEGORIES.map(
    (c) => `<option value="${escapeHtml(c)}" ${catFilter === c ? "selected" : ""}>${escapeHtml(c)}</option>`
  ).join("");
  const itemOptions = items
    .map((i) => `<option value="${escapeHtml(i.id)}" ${itemFilter === i.id ? "selected" : ""}>${escapeHtml(i.name)}</option>`)
    .join("");

  container.innerHTML = `
    <div class="page-enter">
      <div class="notice-banner info" role="note">
        <i data-lucide="info"></i>
        <div>
          <strong>Data-Driven Waste Intelligence:</strong> All charts, rankings, and recommendations below are calculated directly from your recorded discard transactions and reasons.
        </div>
      </div>

      <!-- Summary Cards -->
      <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(210px, 1fr));">
        <div class="stat-card stagger-1">
          <div class="stat-top"><span class="stat-label">Most Common Reason</span><span class="stat-icon amber"><i data-lucide="alert-circle"></i></span></div>
          <div class="stat-value" style="font-size:20px;">${insights.topReason ? escapeHtml(insights.topReason.reason) : "None"}</div>
          <div class="stat-meta">${insights.topReason ? `${formatQty(insights.topReason.quantity)} units discarded` : "No discard records in range"}</div>
        </div>

        <div class="stat-card stagger-2">
          <div class="stat-top"><span class="stat-label">Total Quantity Wasted</span><span class="stat-icon red"><i data-lucide="trash-2"></i></span></div>
          <div class="stat-value">${formatQty(insights.totalWasted)}</div>
          <div class="stat-meta">Across ${insights.recordCount} discard entries</div>
        </div>

        <div class="stat-card stagger-3">
          <div class="stat-top"><span class="stat-label">Top Wasted Ingredient</span><span class="stat-icon red"><i data-lucide="package-x"></i></span></div>
          <div class="stat-value" style="font-size:19px;">${insights.byIngredient[0] ? escapeHtml(insights.byIngredient[0].name) : "None"}</div>
          <div class="stat-meta">${insights.byIngredient[0] ? `${formatQty(insights.byIngredient[0].quantity)} units wasted` : "No ingredient waste"}</div>
        </div>
      </div>

      <!-- Filters -->
      <div class="card" style="margin-bottom:20px;">
        <div class="card-body">
          <div class="toolbar-filters">
            <input type="date" class="form-control" id="wi-start" value="${escapeHtml(startFilter)}" style="width:auto;" title="Start date" />
            <input type="date" class="form-control" id="wi-end" value="${escapeHtml(endFilter)}" style="width:auto;" title="End date" />
            <select class="form-control" id="wi-cat" style="width:auto;min-width:160px;">
              <option value="all" ${catFilter === "all" ? "selected" : ""}>All Categories</option>
              ${catOptions}
            </select>
            <select class="form-control" id="wi-item" style="width:auto;min-width:150px;">
              <option value="all" ${itemFilter === "all" ? "selected" : ""}>All Items</option>
              ${itemOptions}
            </select>
            <button type="button" class="btn btn-ghost btn-sm" id="wi-clear">Clear</button>
            <button type="button" class="btn btn-primary btn-sm" id="wi-record-btn" style="margin-left:auto;">
              <i data-lucide="clipboard-minus"></i><span>Record Waste</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Charts -->
      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="pie-chart"></i> Waste Distribution by Reason</h2>
              <p class="card-subtitle">Total discarded quantity grouped by reason</p>
            </div>
          </div>
          <div class="card-body">
            ${
              insights.byReason.length === 0
                ? `<div class="empty-state"><p>No discard records match the selected filters.</p></div>`
                : `<div class="chart-container"><canvas id="wi-reason-chart"></canvas></div>`
            }
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="trending-down"></i> Monthly Waste Trend</h2>
              <p class="card-subtitle">Discarded quantity over time</p>
            </div>
          </div>
          <div class="card-body">
            ${
              insights.monthlyTrend.length === 0
                ? `<div class="empty-state"><p>No monthly discard records yet.</p></div>`
                : `<div class="chart-container"><canvas id="wi-monthly-chart"></canvas></div>`
            }
          </div>
        </section>
      </div>

      <!-- Frequently Wasted Ingredients + Practical Recommendations -->
      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="list-ordered"></i> Frequently Wasted Ingredients</h2>
              <p class="card-subtitle">Ranked by total discarded quantity</p>
            </div>
          </div>
          <div class="card-body">
            ${renderCategoryProgressList(insights.byIngredient.slice(0, 6), {
              labelKey: "name",
              valueKey: "quantity",
              subLabelFn: (r) => `${formatQty(r.quantity)} discarded`,
              barColor: "#dc2626",
              emptyText: "No wasted ingredients recorded.",
            })}
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="lightbulb"></i> Practical Recommendations</h2>
              <p class="card-subtitle">Transparent suggestions derived from your recorded waste patterns</p>
            </div>
          </div>
          <div class="card-body">
            ${
              insights.recommendations.length === 0
                ? `<div class="empty-state"><p>Record discard reasons to receive tailored reduction recommendations.</p></div>`
                : `
                  <div style="display:flex;flex-direction:column;gap:12px;">
                    ${insights.recommendations
                      .map(
                        (rec) => `
                        <div style="padding:12px 14px;border-radius:8px;border:1px solid var(--green-border);background:var(--green-soft);">
                          <div class="cell-strong" style="margin-bottom:4px;">${escapeHtml(rec.title)}</div>
                          <div style="font-size:13px;color:var(--text-secondary);">${escapeHtml(rec.detail)}</div>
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
    </div>
  `;

  if (insights.byReason.length > 0) {
    mountBarChart("wi-reason-chart", {
      labels: insights.byReason.map((r) => r.reason),
      values: insights.byReason.map((r) => r.quantity),
      label: "Discarded Qty",
      color: "#d97706",
    });
  }
  if (insights.monthlyTrend.length > 0) {
    mountBarChart("wi-monthly-chart", {
      labels: insights.monthlyTrend.map((m) => m.label),
      values: insights.monthlyTrend.map((m) => m.quantity),
      label: "Discarded Qty",
      color: "#dc2626",
    });
  }

  const rerender = async () => {
    await renderWasteInsightsPage(container, { modals, refreshIcons });
    refreshIcons();
  };
  document.getElementById("wi-start").addEventListener("change", (e) => { startFilter = e.target.value; rerender(); });
  document.getElementById("wi-end").addEventListener("change", (e) => { endFilter = e.target.value; rerender(); });
  document.getElementById("wi-cat").addEventListener("change", (e) => { catFilter = e.target.value; rerender(); });
  document.getElementById("wi-item").addEventListener("change", (e) => { itemFilter = e.target.value; rerender(); });
  document.getElementById("wi-clear").addEventListener("click", () => {
    startFilter = ""; endFilter = ""; catFilter = "all"; itemFilter = "all"; rerender();
  });
  document.getElementById("wi-record-btn").addEventListener("click", () => modals.openRecordUsageForm());
}
