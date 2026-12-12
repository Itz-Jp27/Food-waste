/**
 * FoodWise 3D — Redesigned Dashboard Page
 * Features 3D Eco-Globe Hero, 3D Tilt KPI Cards, 3D Flip Recipe Cards, Quick Actions, and Live Analytics.
 */

import { apiClient } from "../api/apiClient.js";
import { getActiveMode } from "../api/modeManager.js";
import { getDemoSession } from "../auth/demoAuth.js";
import { mountAreaLineChart, renderCategoryProgressList } from "../components/charts.js";
import { mountEcoGlobe3D } from "../components/scene3d.js";
import { wire3DFlipCards } from "../components/tilt3d.js";
import { getTodayISO, offsetDateISO } from "../utils/dateUtils.js";
import { computeBeforeAfterComparison, computeWasteReasonInsights } from "../utils/domainUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

let wastePeriod = "30d"; // '30d' | 'weekly' | 'monthly'

export function getDynamicGreeting(userName) {
  if (!userName) return "Welcome to FoodWise";
  const hour = new Date().getHours();
  let prefix = "Good evening";
  if (hour >= 5 && hour < 12) prefix = "Good morning";
  else if (hour >= 12 && hour < 17) prefix = "Good afternoon";
  return `${prefix}, ${userName}!`;
}

function animateCounters(root) {
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.querySelectorAll("[data-count-to]").forEach((el) => {
    const target = Number(el.dataset.countTo);
    const suffix = el.dataset.countSuffix || "";
    if (Number.isNaN(target) || prefersReduced) {
      el.textContent = `${formatQty(target)}${suffix}`;
      return;
    }
    const duration = 550;
    const start = performance.now();
    const isFloat = !Number.isInteger(target);

    const step = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = target * eased;
      el.textContent = isFloat
        ? `${current.toFixed(1).replace(/\.0$/, "")}${suffix}`
        : `${Math.round(current)}${suffix}`;
      if (progress < 1) requestAnimationFrame(step);
      else el.textContent = `${formatQty(target)}${suffix}`;
    };
    requestAnimationFrame(step);
  });
}

function getRecipeArt(name) {
  const n = String(name || "").toLowerCase();
  let bg = "#ecfdf5";
  let accent = "#059669";
  let emoji = "🥗";
  let tip = "Sauté gently with herbs, garlic, and olive oil for a quick zero-waste bowl.";
  if (n.includes("chicken")) {
    bg = "#fff7ed";
    accent = "#ea580c";
    emoji = "🍗";
    tip = "Slice evenly and stir-fry or roast at 200°C for 18 mins with pantry spices.";
  } else if (n.includes("tomato")) {
    bg = "#fef2f2";
    accent = "#dc2626";
    emoji = "🍅";
    tip = "Simmer into a rich 15-min pasta sauce or tangy soup base to preserve freshness.";
  } else if (n.includes("milk")) {
    bg = "#eff6ff";
    accent = "#2563eb";
    emoji = "🥛";
    tip = "Whisk into pancake batter, creamy porridge, or homemade paneer/smoothies.";
  } else if (n.includes("egg")) {
    bg = "#fffbeb";
    accent = "#d97706";
    emoji = "🍳";
    tip = "Fold into a veggie frittata or fried rice using leftover produce.";
  } else if (n.includes("bread")) {
    bg = "#fefce8";
    accent = "#ca8a04";
    emoji = "🍞";
    tip = "Cube and toast into garlic croutons or bake into warm bread pudding.";
  } else if (n.includes("onion") || n.includes("potato")) {
    bg = "#f0fdf4";
    accent = "#15803d";
    emoji = "🧅";
    tip = "Caramelize or pan-roast with cumin and turmeric for batch meal prep.";
  }

  return {
    tip,
    html: `
      <div style="height:76px;border-radius:8px;background:${bg};border:1px solid var(--border-color);display:flex;align-items:center;justify-content:center;font-size:32px;position:relative;overflow:hidden;">
        <span>${emoji}</span>
        <span style="position:absolute;bottom:6px;right:8px;font-size:10px;font-weight:700;color:${accent};background:rgba(255,255,255,0.9);padding:2px 6px;border-radius:4px;">Near Expiry</span>
      </div>
    `,
  };
}

export async function renderDashboardPage(container, { modals, navigate, showToast, onDataChanged, refreshIcons }) {
  const [data, reports, recipesData, donations, restockData] = await Promise.all([
    apiClient.getDashboard(),
    apiClient.getReports(),
    apiClient.getRecipeSuggestions(),
    apiClient.getDonations(),
    apiClient.getRestockPlan(),
  ]);

  const session = getDemoSession();
  const activeMode = getActiveMode();
  const { summary, attentionBatches, lowStockItems, recentActivity } = data;

  // Compute Before & After Impact from actual recorded transactions (Previous 30d vs Current 30d)
  const beforeStart = offsetDateISO(-60);
  const beforeEnd = offsetDateISO(-31);
  const afterStart = offsetDateISO(-30);
  const afterEnd = offsetDateISO(0);

  const impact = computeBeforeAfterComparison(reports.usageHistory, donations, {
    beforeStart,
    beforeEnd,
    afterStart,
    afterEnd,
  });
  const wasteInsights = computeWasteReasonInsights(reports.usageHistory);

  const ringPct =
    impact.percentageChange !== null
      ? Math.max(0, Math.min(100, Math.round(Math.abs(impact.percentageChange))))
      : 0;
  const ringCircumference = 2 * Math.PI * 40;
  const ringOffset = ringCircumference * (1 - ringPct / 100);
  const isDecrease = (impact.percentageChange ?? 0) >= 0;

  // Sustainability score & impact estimates
  const ecoScore = Math.max(12, Math.min(100, Math.round(100 - (reports.summary.wastePercentage || 0))));
  const savedUnits = Number(summary.totalConsumedQty || 0) + Number(summary.totalDonatedQty || 0);
  const estMealsRescued = Math.round(Number(summary.totalDonatedQty || 0) * 2.2);
  const estWaterSavedL = Math.round(savedUnits * 450);

  // Build alerts list (expiring + low stock + recent activity)
  const alertsList = [];
  for (const b of attentionBatches.slice(0, 2)) {
    alertsList.push({
      title: `${b.itemName} (${b.id})`,
      sub: `${b.expiryStatus.label} • ${formatQty(b.remainingQuantity)} ${b.unit}`,
      icon: "alert-triangle",
      badgeClass: b.expiryStatus.badgeClass,
      route: "expiry",
      batch: b,
    });
  }
  for (const item of lowStockItems.slice(0, 1)) {
    alertsList.push({
      title: `${item.name} is low stock`,
      sub: `${formatQty(item.totalAvailable)} ${item.unit} left (Min ${formatQty(item.minStock)})`,
      icon: "trending-down",
      badgeClass: "badge-soon",
      route: "restock",
    });
  }
  if (recentActivity[0]) {
    const r = recentActivity[0];
    alertsList.push({
      title: `${r.itemName} ${r.type.toLowerCase()}`,
      sub: `${formatQty(r.quantity)} ${r.unit} • Batch ${r.batchId}`,
      icon: "check-circle-2",
      badgeClass: r.type === "Discarded" ? "badge-expired" : "badge-normal",
      route: "reports",
    });
  }

  const popularRecipes = (recipesData.ingredients || []).slice(0, 3);
  const restockTop = (restockData.recommendations || []).filter((r) => r.needsRestock).slice(0, 3);
  const activeDonationsCount = donations.filter((d) => d.status !== "Cancelled").length;

  const chartSeries =
    wastePeriod === "weekly"
      ? reports.weeklySeries
      : wastePeriod === "monthly"
      ? reports.monthlySeries
      : reports.dailySeries;

  container.innerHTML = `
    <div class="page-enter">
      <!-- Dynamic 3D Welcome Banner with Interactive Eco-Globe -->
      <section class="welcome-banner welcome-banner-3d" aria-label="Welcome banner">
        <div style="min-width:0;flex:1;">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
            <span class="badge ${activeMode === "backend" ? "badge-normal" : "badge-neutral"}">
              ${activeMode === "backend" ? "Backend Mode (Flask + SQLite)" : "Demo Mode (Sample Data)"}
            </span>
            <span class="badge badge-normal">
              <i data-lucide="sparkles" style="width:12px;height:12px;"></i> 3D Smart Twin Active
            </span>
          </div>
          <h1 class="welcome-title" id="dashboard-greeting">${escapeHtml(getDynamicGreeting(session?.name))}</h1>
          <p class="welcome-subtitle">Small steps, big impact &mdash; drag the 3D Eco-Globe or explore your 3D Pantry Twin.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
            <button type="button" class="btn btn-primary btn-sm" id="hero-open-3d-pantry">
              <i data-lucide="box"></i><span>Open 3D Pantry Twin</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="hero-open-cmd">
              <i data-lucide="search"></i><span>Quick Search (Ctrl+K)</span>
            </button>
          </div>
        </div>

        <div class="eco-globe-stage" title="Drag to spin 3D Eco-Globe">
          <canvas id="dash-eco-globe-3d" aria-label="Interactive 3D Sustainability Globe"></canvas>
          <div class="eco-globe-hud">
            <span>Drag 3D Globe</span>
            <span>${formatQty(reports.summary.estimatedCo2AvoidedKg)} kg CO₂e</span>
          </div>
        </div>
      </section>

      <!-- 4 Soft-Tinted 3D Tilt Summary Cards -->
      <section class="kpi-grid-4" aria-label="Dashboard summary">
        <div class="kpi-card tint-emerald stagger-1" data-kpi-nav="inventory">
          <div>
            <div class="stat-label">Total Inventory</div>
            <div class="kpi-value" data-count-to="${summary.totalItems}">${summary.totalItems}</div>
            <div class="cell-muted">${formatQty(summary.totalAvailableQty)} total units active</div>
          </div>
          <div class="kpi-icon-box" style="background:rgba(5,150,105,0.14);color:#059669;">
            <i data-lucide="package"></i>
          </div>
        </div>

        <div class="kpi-card tint-amber stagger-2" data-kpi-nav="waste">
          <div>
            <div class="stat-label">Food Waste</div>
            <div class="kpi-value" data-count-to="${summary.totalDiscardedQty}">${formatQty(summary.totalDiscardedQty)}</div>
            <div class="cell-muted">${wasteInsights.topReason ? `Top: ${escapeHtml(wasteInsights.topReason.reason)}` : "Recorded discarded units"}</div>
          </div>
          <div class="kpi-icon-box" style="background:rgba(217,119,6,0.14);color:#d97706;">
            <i data-lucide="trash-2"></i>
          </div>
        </div>

        <div class="kpi-card tint-mint stagger-3" data-kpi-nav="expiry">
          <div>
            <div class="stat-label">Expiring Soon</div>
            <div class="kpi-value" data-count-to="${summary.expiringSoonCount}">${summary.expiringSoonCount}</div>
            <div class="cell-muted">${summary.expiredBatchesCount} past recorded expiry</div>
          </div>
          <div class="kpi-icon-box" style="background:rgba(22,163,74,0.14);color:#15803d;">
            <i data-lucide="clock-alert"></i>
          </div>
        </div>

        <div class="kpi-card tint-sky stagger-4" data-kpi-nav="restock">
          <div>
            <div class="stat-label">Low Stock</div>
            <div class="kpi-value" data-count-to="${summary.lowStockCount}">${summary.lowStockCount}</div>
            <div class="cell-muted">Items needing restock</div>
          </div>
          <div class="kpi-icon-box" style="background:rgba(37,99,235,0.14);color:#2563eb;">
            <i data-lucide="trending-down"></i>
          </div>
        </div>
      </section>

      <!-- Middle Row: Waste Analytics + Quick Actions + Recent Alerts -->
      <div class="dash-mid-grid">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="bar-chart-2"></i> Waste Analytics</h2>
              <p class="card-subtitle">Recorded food waste over time</p>
            </div>
            <select class="form-control" id="dash-waste-period" style="width:auto;padding:5px 10px;font-size:12.5px;" aria-label="Waste analytics period">
              <option value="30d" ${wastePeriod === "30d" ? "selected" : ""}>Last 30 Days</option>
              <option value="weekly" ${wastePeriod === "weekly" ? "selected" : ""}>Weekly</option>
              <option value="monthly" ${wastePeriod === "monthly" ? "selected" : ""}>Monthly</option>
            </select>
          </div>
          <div class="card-body">
            ${
              chartSeries.length === 0
                ? `<div class="empty-state"><p>No recorded waste transactions yet.</p></div>`
                : `<div class="chart-container" style="height:215px;"><canvas id="dash-waste-area-chart"></canvas></div>`
            }
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="zap"></i> Quick Actions</h2>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="qa-record-usage-link">Record Usage</button>
          </div>
          <div class="card-body">
            <div class="qa-grid-2x2">
              <button type="button" class="qa-tile primary" id="qa-add-inventory">
                <i data-lucide="package-plus"></i>
                <span>Add Inventory</span>
              </button>
              <button type="button" class="qa-tile" id="qa-3d-pantry">
                <i data-lucide="box"></i>
                <span>3D Pantry Twin</span>
              </button>
              <button type="button" class="qa-tile" id="qa-demo-qr">
                <i data-lucide="qr-code"></i>
                <span>3D QR Studio</span>
              </button>
              <button type="button" class="qa-tile" id="qa-plan-restock">
                <i data-lucide="calendar-check-2"></i>
                <span>Plan Restock</span>
              </button>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="bell"></i> Priority Alerts</h2>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-alerts-all">View All &rarr;</button>
          </div>
          <div class="card-body" style="padding:14px 16px;">
            ${
              alertsList.length === 0
                ? `<div class="empty-state" style="padding:20px;"><p>All clear! No active alerts.</p></div>`
                : `
                  <div class="activity-list">
                    ${alertsList
                      .map((a) => {
                        const quickConsume =
                          a.batch && Number(a.batch.remainingQuantity) > 0
                            ? `<button type="button" class="mini-action-btn dash-quick-consume" data-item-id="${escapeHtml(a.batch.itemId)}" data-batch-id="${escapeHtml(a.batch.id)}" data-qty="${Number(a.batch.remainingQuantity) >= 1 ? 1 : Number(a.batch.remainingQuantity)}" title="Consume 1 unit now">Use</button>`
                            : "";
                        return `
                        <div class="activity-item" style="cursor:pointer;" data-alert-nav="${a.route}">
                          <div class="activity-main">
                            <div class="activity-title" style="font-size:13px;">${escapeHtml(a.title)}</div>
                            <div class="activity-meta">${escapeHtml(a.sub)}</div>
                          </div>
                          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                            ${quickConsume}
                            <span class="badge ${a.badgeClass}"><i data-lucide="${a.icon}" style="width:12px;height:12px;"></i></span>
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

      <!-- Bottom Row: 3D Flip Popular Recipes + Before & After Impact -->
      <div class="dash-bottom-grid">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="utensils"></i> 3D Recipe Quick-Cards</h2>
              <p class="card-subtitle">Flip cards for zero-waste prep tips on near-expiry items</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-recipes-all">View All &rarr;</button>
          </div>
          <div class="card-body">
            ${
              popularRecipes.length === 0
                ? `<div class="empty-state" style="padding:20px;"><p>No near-expiry ingredients right now.</p></div>`
                : `
                  <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(170px, 1fr));gap:12px;">
                    ${popularRecipes
                      .map((ing) => {
                        const art = getRecipeArt(ing.name);
                        return `
                        <div class="flip-card-3d" style="min-height:224px;">
                          <div class="flip-card-inner" style="min-height:224px;">
                            <div class="flip-card-face flip-card-front">
                              <div>
                                ${art.html}
                                <div class="cell-strong" style="margin-top:8px;font-size:13.5px;">${escapeHtml(ing.name)} Dish</div>
                                <div class="cell-muted">${formatQty(ing.remainingQuantity)} ${escapeHtml(ing.unit)} left • 20 mins</div>
                              </div>
                              <div style="display:flex;gap:6px;">
                                <button type="button" class="btn btn-secondary btn-sm" data-flip-trigger style="flex:1;">
                                  <i data-lucide="rotate-cw"></i><span>Flip Tip</span>
                                </button>
                                <button type="button" class="btn btn-primary btn-sm dash-view-recipe-btn" title="Open Recipes">
                                  <i data-lucide="arrow-right"></i>
                                </button>
                              </div>
                            </div>
                            <div class="flip-card-face flip-card-back">
                              <div>
                                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                                  <span class="badge badge-normal">Zero-Waste Tip</span>
                                  <button type="button" class="icon-btn" data-flip-trigger style="width:26px;height:26px;" title="Flip back"><i data-lucide="undo-2"></i></button>
                                </div>
                                <div class="cell-strong" style="margin-bottom:4px;">${escapeHtml(ing.name)}</div>
                                <p style="margin:0;font-size:12px;color:var(--text-secondary);line-height:1.45;">${escapeHtml(art.tip)}</p>
                              </div>
                              <button type="button" class="btn btn-primary btn-sm dash-view-recipe-btn" style="width:100%;">
                                Open Full Recipes
                              </button>
                            </div>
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

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="leaf"></i> Before &amp; After Impact</h2>
              <p class="card-subtitle">Previous 30 days vs. current 30 days (recorded waste)</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-impact-all">Compare &rarr;</button>
          </div>
          <div class="card-body">
            <div class="ba-impact-row">
              <div class="ba-box">
                <div class="cell-muted">Before (Prev 30d)</div>
                <div style="font-size:20px;font-weight:700;margin-top:4px;">${formatQty(impact.beforeWaste)} units</div>
              </div>
              <i data-lucide="arrow-right" style="color:var(--text-muted);flex-shrink:0;"></i>
              <div class="ba-box after">
                <div class="cell-muted">After (Last 30d)</div>
                <div style="font-size:20px;font-weight:700;color:var(--green-primary);margin-top:4px;">${formatQty(impact.afterWaste)} units</div>
              </div>

              <div class="ring-wrap" aria-label="Waste change ring">
                <svg width="104" height="104" viewBox="0 0 104 104">
                  <circle cx="52" cy="52" r="40" stroke="var(--bg-subtle)" stroke-width="9" fill="none" />
                  <circle
                    cx="52" cy="52" r="40"
                    stroke="${isDecrease ? "#1b5e3a" : "#dc2626"}"
                    stroke-width="9"
                    stroke-linecap="round"
                    fill="none"
                    stroke-dasharray="${ringCircumference}"
                    stroke-dashoffset="${ringOffset}"
                    transform="rotate(-90 52 52)"
                  />
                </svg>
                <div class="ring-center">
                  <div style="font-size:17px;font-weight:700;color:var(--text-primary);">
                    ${impact.percentageChange !== null ? `${Math.abs(impact.percentageChange)}%` : "N/A"}
                  </div>
                  <div style="font-size:10px;color:var(--text-muted);">
                    ${impact.percentageChange === null ? "No baseline" : isDecrease ? "Less Waste" : "More Waste"}
                  </div>
                </div>
              </div>
            </div>

            <div class="cell-muted" style="margin-top:12px;">
              ${
                impact.percentageChange === null
                  ? "No baseline discard records exist in the prior 30-day window. Open Analytics to compare custom periods."
                  : `Difference: ${formatQty(Math.abs(impact.difference))} units ${impact.difference >= 0 ? "less" : "more"} recorded waste.`
              }
              ${activeMode === "demo" ? " (Calculated from Demo Mode records)" : ""}
            </div>
          </div>
        </section>
      </div>

      <!-- Waste Insights, Smart Restock & Food Rescue Overview -->
      <div class="dash-mid-grid" style="margin-top:18px;margin-bottom:0;">
        <section class="card">
          <div class="card-header">
            <div><h2 class="card-title"><i data-lucide="brain-circuit"></i> Waste Reason Distribution</h2></div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-waste-all">Insights &rarr;</button>
          </div>
          <div class="card-body">
            ${renderCategoryProgressList(wasteInsights.byReason.slice(0, 4), {
              labelKey: "reason",
              valueKey: "quantity",
              subLabelFn: (r) => `${formatQty(r.quantity)} discarded`,
              barColor: "#d97706",
              emptyText: "No discard reasons recorded.",
            })}
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div><h2 class="card-title"><i data-lucide="calendar-check-2"></i> Smart Restock Suggestions</h2></div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-restock-all">Planner &rarr;</button>
          </div>
          <div class="card-body">
            ${
              restockTop.length === 0
                ? `<div class="empty-state" style="padding:16px;"><p>All items are sufficiently stocked.</p></div>`
                : `
                  <div class="activity-list">
                    ${restockTop
                      .map(
                        (r) => `
                        <div class="activity-item">
                          <div class="activity-main">
                            <div class="activity-title">${escapeHtml(r.name)}</div>
                            <div class="activity-meta">${formatQty(r.currentStock)} / ${formatQty(r.minStock)} ${escapeHtml(r.unit)}</div>
                          </div>
                          <span class="badge badge-soon">Order ${formatQty(r.suggestedQty)} ${escapeHtml(r.unit)}</span>
                        </div>
                      `
                      )
                      .join("")}
                  </div>
                `
            }
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div><h2 class="card-title"><i data-lucide="heart-handshake"></i> Food Rescue &amp; Eco Impact</h2></div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-rescue-all">Rescue &rarr;</button>
          </div>
          <div class="card-body" style="display:flex;flex-direction:column;gap:9px;">
            <div style="display:flex;justify-content:space-between;font-size:13px;">
              <span class="cell-muted">Food Rescued (${activeDonationsCount} active)</span>
              <strong>${formatQty(summary.totalDonatedQty)} units (~${estMealsRescued} meals)</strong>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:13px;">
              <span class="cell-muted">Consumed Utilization</span>
              <strong>${formatQty(summary.totalConsumedQty)} units</strong>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:13px;">
              <span class="cell-muted">Saved Value (Actual Prices)</span>
              <strong style="color:var(--green-primary);">₹${formatQty(reports.summary.estimatedMoneySaved)}</strong>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:13px;">
              <span class="cell-muted">Est. CO₂e &amp; Water Avoided</span>
              <strong>${formatQty(reports.summary.estimatedCo2AvoidedKg)} kg • ${(estWaterSavedL / 1000).toFixed(1)}k L</strong>
            </div>
          </div>
        </section>
      </div>
    </div>
  `;

  animateCounters(container);
  wire3DFlipCards(container);
  mountEcoGlobe3D(document.getElementById("dash-eco-globe-3d"), {
    score: ecoScore,
    label: "Eco Score",
  });

  if (chartSeries.length > 0) {
    mountAreaLineChart("dash-waste-area-chart", {
      labels: chartSeries.map((s) => s.label),
      values: chartSeries.map((s) => s.discarded),
      label: "Discarded Waste",
      color: "#1b5e3a",
    });
  }

  // Clickable KPI cards
  container.querySelectorAll("[data-kpi-nav]").forEach((card) => {
    card.addEventListener("click", () => navigate(card.dataset.kpiNav));
  });

  // Quick consume from alert row
  container.querySelectorAll(".dash-quick-consume").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      try {
        await apiClient.recordUsage({
          itemId: btn.dataset.itemId,
          batchId: btn.dataset.batchId,
          type: "Consumed",
          quantity: Number(btn.dataset.qty),
          date: getTodayISO(),
        });
        showToast(`Consumed ${btn.dataset.qty} from ${btn.dataset.batchId}.`);
        await onDataChanged();
      } catch (err) {
        showToast(err.message || "Could not record usage.", "error");
      }
    });
  });

  // Alert items
  container.querySelectorAll("[data-alert-nav]").forEach((row) => {
    row.addEventListener("click", () => navigate(row.dataset.alertNav));
  });

  // Waste period selector
  document.getElementById("dash-waste-period").addEventListener("change", async (e) => {
    wastePeriod = e.target.value;
    await renderDashboardPage(container, { modals, navigate, showToast, onDataChanged, refreshIcons });
    refreshIcons();
  });

  // Hero buttons & Quick Actions
  document.getElementById("hero-open-3d-pantry")?.addEventListener("click", () => navigate("pantry3d"));
  document.getElementById("hero-open-cmd")?.addEventListener("click", () => {
    window.dispatchEvent(new CustomEvent("foodwise:open-cmd"));
  });

  document.getElementById("qa-add-inventory").addEventListener("click", () => modals.openItemForm());
  document.getElementById("qa-3d-pantry").addEventListener("click", () => navigate("pantry3d"));
  document.getElementById("qa-demo-qr").addEventListener("click", () => navigate("qr"));
  document.getElementById("qa-plan-restock").addEventListener("click", () => navigate("restock"));
  document.getElementById("qa-record-usage-link").addEventListener("click", () => modals.openRecordUsageForm());

  document.getElementById("dash-alerts-all").addEventListener("click", () => navigate("expiry"));
  document.getElementById("dash-recipes-all").addEventListener("click", () => navigate("recipes"));
  document.getElementById("dash-impact-all").addEventListener("click", () => navigate("reports"));
  document.getElementById("dash-waste-all")?.addEventListener("click", () => navigate("waste"));
  document.getElementById("dash-restock-all")?.addEventListener("click", () => navigate("restock"));
  document.getElementById("dash-rescue-all")?.addEventListener("click", () => navigate("donations"));

  container.querySelectorAll(".dash-view-recipe-btn").forEach((btn) => {
    btn.addEventListener("click", () => navigate("recipes"));
  });
}
