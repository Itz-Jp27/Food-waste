/**
 * FoodWise — Advanced Reporting, Before-and-After Waste Analytics & PDF/CSV Export
 */

import { apiClient } from "../api/apiClient.js";
import { getActiveMode } from "../api/modeManager.js";
import { renderCategoryProgressList, mountBarChart } from "../components/charts.js";
import { offsetDateISO, formatDateDisplay } from "../utils/dateUtils.js";
import {
  CATEGORIES,
  WASTE_REASONS,
  computeBeforeAfterComparison,
  computeWasteReasonInsights,
} from "../utils/domainUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

let reportCategory = "waste"; // 'inventory' | 'waste' | 'consumption' | 'donation' | 'sustainability'
let filterStart = offsetDateISO(-60);
let filterEnd = offsetDateISO(0);
let filterCategory = "all";
let filterItemId = "all";
let filterReason = "all";
let filterDonationStatus = "all";

let baBeforeStart = offsetDateISO(-60);
let baBeforeEnd = offsetDateISO(-31);
let baAfterStart = offsetDateISO(-30);
let baAfterEnd = offsetDateISO(0);

function downloadCsv(headers, rows, filename) {
  const csv = [headers, ...rows]
    .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function renderReportsPage(container, { modals, showToast, onDataChanged, refreshIcons }) {
  const [reports, items, batches, donations] = await Promise.all([
    apiClient.getReports(),
    apiClient.getItems(),
    apiClient.getBatches(),
    apiClient.getDonations(),
  ]);

  const { summary, monthlySeries, dailySeries, usageHistory } = reports;
  const activeMode = getActiveMode();

  const inRange = (d) => (!filterStart || d >= filterStart) && (!filterEnd || d <= filterEnd);

  const filteredUsage = usageHistory.filter((u) => {
    if (!inRange(u.date || "")) return false;
    if (filterCategory !== "all" && u.category !== filterCategory) return false;
    if (filterItemId !== "all" && u.itemId !== filterItemId) return false;
    if (filterReason !== "all" && u.reason !== filterReason) return false;
    return true;
  });

  const filteredDonations = donations.filter((d) => {
    if (!inRange(d.donationDate || "")) return false;
    if (filterCategory !== "all" && d.category !== filterCategory) return false;
    if (filterDonationStatus !== "all" && d.status !== filterDonationStatus) return false;
    return true;
  });

  const ba = computeBeforeAfterComparison(usageHistory, donations, {
    beforeStart: baBeforeStart,
    beforeEnd: baBeforeEnd,
    afterStart: baAfterStart,
    afterEnd: baAfterEnd,
    category: filterCategory,
    itemId: filterItemId,
  });

  const wasteInsights = computeWasteReasonInsights(filteredUsage);

  const catOptions = CATEGORIES.map(
    (c) => `<option value="${escapeHtml(c)}" ${filterCategory === c ? "selected" : ""}>${escapeHtml(c)}</option>`
  ).join("");
  const itemOptions = items
    .map((i) => `<option value="${escapeHtml(i.id)}" ${filterItemId === i.id ? "selected" : ""}>${escapeHtml(i.name)}</option>`)
    .join("");
  const reasonOptions = WASTE_REASONS.map(
    (r) => `<option value="${escapeHtml(r)}" ${filterReason === r ? "selected" : ""}>${escapeHtml(r)}</option>`
  ).join("");

  const generatedStamp = `${formatDateDisplay(offsetDateISO(0))} ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

  // Build Category-Specific Report Section
  let reportSectionHtml = "";
  if (reportCategory === "inventory") {
    const filteredItems = items.filter(
      (i) => (filterCategory === "all" || i.category === filterCategory) && (filterItemId === "all" || i.id === filterItemId)
    );
    const activeBatches = batches.filter((b) => Number(b.remainingQuantity) > 0);
    const expiringCount = activeBatches.filter((b) => b.expiryStatus.code === "soon" || b.expiryStatus.code === "today").length;
    const expiredCount = activeBatches.filter((b) => b.expiryStatus.code === "expired").length;

    reportSectionHtml = `
      <section class="card" style="margin-bottom:20px;">
        <div class="card-header"><div><h2 class="card-title"><i data-lucide="package"></i> A. Inventory Report</h2><p class="card-subtitle">Active stock, low-stock items, and batch expiry distribution</p></div></div>
        <div class="card-body">
          <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(160px, 1fr));">
            <div class="stat-card"><div class="stat-label">Active Ingredients</div><div class="stat-value">${filteredItems.length}</div></div>
            <div class="stat-card"><div class="stat-label">Total Stock</div><div class="stat-value">${formatQty(filteredItems.reduce((s, i) => s + i.totalAvailable, 0))}</div></div>
            <div class="stat-card"><div class="stat-label">Expiring Soon</div><div class="stat-value">${expiringCount}</div></div>
            <div class="stat-card"><div class="stat-label">Expired Batches</div><div class="stat-value">${expiredCount}</div></div>
          </div>
          <div class="table-responsive">
            <table>
              <thead><tr><th>Ingredient</th><th>Category</th><th>Available</th><th>Min Stock</th><th>Batches</th><th>Status</th></tr></thead>
              <tbody>
                ${filteredItems.map((i) => `<tr><td class="cell-strong">${escapeHtml(i.name)}</td><td>${escapeHtml(i.category)}</td><td>${formatQty(i.totalAvailable)} ${escapeHtml(i.unit)}</td><td>${formatQty(i.minStock)}</td><td>${i.batchCount}</td><td><span class="badge ${i.stockStatus.badgeClass}">${escapeHtml(i.stockStatus.label)}</span></td></tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    `;
  } else if (reportCategory === "consumption") {
    const consumedEntries = filteredUsage.filter((u) => !u.undone && u.type === "Consumed");
    const totalConsumedFiltered = consumedEntries.reduce((s, u) => s + Number(u.quantity || 0), 0);
    const byIng = new Map();
    for (const u of consumedEntries) {
      byIng.set(u.itemName, Number(((byIng.get(u.itemName) || 0) + Number(u.quantity || 0)).toFixed(2)));
    }
    const ingList = Array.from(byIng.entries()).map(([name, quantity]) => ({ name, quantity })).sort((a, b) => b.quantity - a.quantity);

    reportSectionHtml = `
      <section class="card" style="margin-bottom:20px;">
        <div class="card-header"><div><h2 class="card-title"><i data-lucide="utensils"></i> C. Consumption Report</h2><p class="card-subtitle">Total consumed: ${formatQty(totalConsumedFiltered)} units across ${consumedEntries.length} transactions</p></div></div>
        <div class="card-body">
          <div class="grid-2" style="margin-bottom:0;">
            <div>
              <strong style="display:block;font-size:13px;margin-bottom:8px;">Monthly Consumption Trend</strong>
              <div class="chart-container" style="height:210px;"><canvas id="rep-cons-chart"></canvas></div>
            </div>
            <div>
              <strong style="display:block;font-size:13px;margin-bottom:8px;">Consumption by Ingredient</strong>
              ${renderCategoryProgressList(ingList.slice(0, 6), { labelKey: "name", valueKey: "quantity", subLabelFn: (r) => `${formatQty(r.quantity)} consumed`, barColor: "#059669", emptyText: "No consumption records in range." })}
            </div>
          </div>
        </div>
      </section>
    `;
  } else if (reportCategory === "donation") {
    const totalDonFiltered = filteredDonations.filter((d) => d.status !== "Cancelled").reduce((s, d) => s + Number(d.quantity || 0), 0);
    reportSectionHtml = `
      <section class="card" style="margin-bottom:20px;">
        <div class="card-header"><div><h2 class="card-title"><i data-lucide="heart-handshake"></i> D. Donation Report</h2><p class="card-subtitle">Total active rescued quantity: ${formatQty(totalDonFiltered)} units</p></div></div>
        <div class="card-body">
          <div class="table-responsive">
            <table>
              <thead><tr><th>Date</th><th>Item</th><th>Recipient</th><th>Quantity</th><th>Status</th></tr></thead>
              <tbody>
                ${filteredDonations.length === 0 ? `<tr><td colspan="5" class="cell-muted">No donations match the selected filters.</td></tr>` : filteredDonations.map((d) => `<tr><td>${formatDateDisplay(d.donationDate)}</td><td class="cell-strong">${escapeHtml(d.itemName)}</td><td>${escapeHtml(d.recipientOrg)}</td><td>${formatQty(d.quantity)} ${escapeHtml(d.unit)}</td><td><span class="badge ${d.status === "Completed" ? "badge-normal" : "badge-soon"}">${escapeHtml(d.status)}</span></td></tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    `;
  } else if (reportCategory === "sustainability") {
    reportSectionHtml = `
      <section class="card" style="margin-bottom:20px;">
        <div class="card-header"><div><h2 class="card-title"><i data-lucide="leaf"></i> E. Sustainability Impact Report (SDG 12.3)</h2><p class="card-subtitle">Aligned with UN SDG 12 — Responsible Consumption and Production</p></div></div>
        <div class="card-body">
          <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));">
            <div class="stat-card"><div class="stat-label">Food Consumed</div><div class="stat-value">${formatQty(summary.totalConsumed)}</div><div class="stat-meta">Recorded utilization</div></div>
            <div class="stat-card"><div class="stat-label">Food Rescued (Donated)</div><div class="stat-value">${formatQty(summary.totalDonated)}</div><div class="stat-meta">Recorded donations</div></div>
            <div class="stat-card"><div class="stat-label">Est. Money Saved</div><div class="stat-value">₹${formatQty(summary.estimatedMoneySaved)}</div><div class="stat-meta">Estimated (₹120/unit)</div></div>
            <div class="stat-card"><div class="stat-label">Est. CO₂e Avoided</div><div class="stat-value">${formatQty(summary.estimatedCo2AvoidedKg)} kg</div><div class="stat-meta">Estimated (2.5 kg/unit)</div></div>
          </div>
          <div class="notice-banner info" style="margin:0;">
            <i data-lucide="info"></i>
            <div><strong>Transparency Note:</strong> Recorded quantities are measured from actual transactions. Financial (₹120/unit) and carbon (2.5 kg CO₂e/unit) figures are clearly labelled estimates.</div>
          </div>
        </div>
      </section>
    `;
  } else {
    // Food Waste Report + Before & After Analytics
    reportSectionHtml = `
      <section class="card" style="margin-bottom:20px;">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="git-compare-arrows"></i> B. Food Waste &amp; Before/After Analytics</h2>
            <p class="card-subtitle">Recorded discard transactions, waste reasons, and period-over-period comparison</p>
          </div>
          <span class="badge ${ba.percentageChange === null ? "badge-neutral" : ba.percentageChange >= 0 ? "badge-normal" : "badge-expired"}">
            ${ba.percentageChange === null ? "No baseline waste in Before period" : ba.percentageChange >= 0 ? `${ba.percentageChange}% Waste Reduction` : `${Math.abs(ba.percentageChange)}% Waste Increase`}
          </span>
        </div>
        <div class="card-body">
          <div class="form-grid no-print" style="margin-bottom:14px;grid-template-columns:repeat(auto-fit, minmax(150px, 1fr));">
            <div class="form-group"><label class="form-label" for="ba-before-start">Before Start</label><input type="date" class="form-control" id="ba-before-start" value="${escapeHtml(baBeforeStart)}" /></div>
            <div class="form-group"><label class="form-label" for="ba-before-end">Before End</label><input type="date" class="form-control" id="ba-before-end" value="${escapeHtml(baBeforeEnd)}" /></div>
            <div class="form-group"><label class="form-label" for="ba-after-start">After Start</label><input type="date" class="form-control" id="ba-after-start" value="${escapeHtml(baAfterStart)}" /></div>
            <div class="form-group"><label class="form-label" for="ba-after-end">After End</label><input type="date" class="form-control" id="ba-after-end" value="${escapeHtml(baAfterEnd)}" /></div>
          </div>

          <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(175px, 1fr));margin-bottom:16px;">
            <div class="stat-card"><div class="stat-label">Before Period Waste</div><div class="stat-value">${formatQty(ba.beforeWaste)}</div><div class="stat-meta">${formatDateDisplay(baBeforeStart)} – ${formatDateDisplay(baBeforeEnd)}</div></div>
            <div class="stat-card"><div class="stat-label">After Period Waste</div><div class="stat-value" style="color:var(--green-primary);">${formatQty(ba.afterWaste)}</div><div class="stat-meta">${formatDateDisplay(baAfterStart)} – ${formatDateDisplay(baAfterEnd)}</div></div>
            <div class="stat-card"><div class="stat-label">Difference</div><div class="stat-value">${ba.difference >= 0 ? `-${formatQty(ba.difference)}` : `+${formatQty(Math.abs(ba.difference))}`}</div><div class="stat-meta">${ba.difference >= 0 ? "Less recorded waste" : "More recorded waste"}</div></div>
            <div class="stat-card"><div class="stat-label">Waste in Period</div><div class="stat-value">${formatQty(wasteInsights.totalWasted)}</div><div class="stat-meta">${wasteInsights.topReason ? `Top: ${escapeHtml(wasteInsights.topReason.reason)}` : "No discards"}</div></div>
          </div>

          <div class="grid-2" style="margin-bottom:0;">
            <div>
              <strong style="display:block;font-size:13px;margin-bottom:8px;">Before vs. After Discarded Quantity</strong>
              <div class="chart-container" style="height:200px;"><canvas id="chart-before-after"></canvas></div>
            </div>
            <div>
              <strong style="display:block;font-size:13px;margin-bottom:8px;">Waste by Reason (Filtered)</strong>
              ${renderCategoryProgressList(wasteInsights.byReason, { labelKey: "reason", valueKey: "quantity", subLabelFn: (r) => `${formatQty(r.quantity)} discarded`, barColor: "#d97706", emptyText: "No discards in selected range." })}
            </div>
          </div>
        </div>
      </section>
    `;
  }

  container.innerHTML = `
    <div class="page-enter">
      <!-- Print-only Branded Report Header -->
      <div class="print-only" style="display:none;margin-bottom:16px;padding-bottom:12px;border-bottom:2px solid #1b5e3a;">
        <h1 style="margin:0;font-size:22px;color:#1b5e3a;">FoodWise — Official ${escapeHtml(reportCategory.toUpperCase())} Report</h1>
        <div style="font-size:12px;color:#64748b;margin-top:4px;">
          Generated: ${escapeHtml(generatedStamp)} &bull; Reporting Period: ${formatDateDisplay(filterStart)} to ${formatDateDisplay(filterEnd)} &bull; Mode: ${activeMode === "backend" ? "Flask + SQLite" : "Demo Mode"}
        </div>
      </div>

      <!-- Export & Print Toolbar -->
      <div class="quick-actions-bar no-print">
        <div>
          <strong style="font-size:14px;">Advanced Reports &amp; PDF Export</strong>
          <div class="cell-muted">Select a report category, apply filters, and export CSV or Print-to-PDF</div>
        </div>
        <div class="quick-actions-buttons">
          <button type="button" class="btn btn-secondary btn-sm" id="rep-export-csv-btn">
            <i data-lucide="download"></i><span>Download CSV</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="rep-print-btn">
            <i data-lucide="printer"></i><span>Print</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="rep-pdf-btn">
            <i data-lucide="file-down"></i><span>Download PDF</span>
          </button>
          <button type="button" class="btn btn-primary btn-sm" id="rep-record-usage-btn">
            <i data-lucide="clipboard-minus"></i><span>Record Usage</span>
          </button>
        </div>
      </div>

      <!-- Global Report Filters -->
      <div class="card no-print" style="margin-bottom:20px;">
        <div class="card-body">
          <div class="toolbar-filters">
            <select class="form-control" id="rep-report-cat" style="width:auto;min-width:190px;font-weight:600;">
              <option value="waste" ${reportCategory === "waste" ? "selected" : ""}>Report: Food Waste &amp; Before/After</option>
              <option value="inventory" ${reportCategory === "inventory" ? "selected" : ""}>Report: Inventory</option>
              <option value="consumption" ${reportCategory === "consumption" ? "selected" : ""}>Report: Consumption</option>
              <option value="donation" ${reportCategory === "donation" ? "selected" : ""}>Report: Donation</option>
              <option value="sustainability" ${reportCategory === "sustainability" ? "selected" : ""}>Report: Sustainability Impact</option>
            </select>
            <input type="date" class="form-control" id="rep-start-date" value="${escapeHtml(filterStart)}" style="width:auto;" title="Start date" />
            <input type="date" class="form-control" id="rep-end-date" value="${escapeHtml(filterEnd)}" style="width:auto;" title="End date" />
            <select class="form-control" id="rep-cat-filter" style="width:auto;min-width:150px;">
              <option value="all" ${filterCategory === "all" ? "selected" : ""}>All Categories</option>
              ${catOptions}
            </select>
            <select class="form-control" id="rep-item-filter" style="width:auto;min-width:140px;">
              <option value="all" ${filterItemId === "all" ? "selected" : ""}>All Items</option>
              ${itemOptions}
            </select>
            <select class="form-control" id="rep-reason-filter" style="width:auto;min-width:145px;">
              <option value="all" ${filterReason === "all" ? "selected" : ""}>All Reasons</option>
              ${reasonOptions}
            </select>
            <select class="form-control" id="rep-don-status" style="width:auto;min-width:145px;">
              <option value="all" ${filterDonationStatus === "all" ? "selected" : ""}>All Donation Status</option>
              <option value="Completed" ${filterDonationStatus === "Completed" ? "selected" : ""}>Completed</option>
              <option value="Pending collection" ${filterDonationStatus === "Pending collection" ? "selected" : ""}>Pending collection</option>
              <option value="Reserved" ${filterDonationStatus === "Reserved" ? "selected" : ""}>Reserved</option>
              <option value="Cancelled" ${filterDonationStatus === "Cancelled" ? "selected" : ""}>Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      ${reportSectionHtml}

      <!-- Usage & Waste History (Audit Trail) -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="history"></i> Usage &amp; Waste Audit Trail (${filteredUsage.length})</h2>
            <p class="card-subtitle">Undo mistakes to restore batch remaining quantity</p>
          </div>
        </div>
        <div class="card-body" style="padding:0;">
          ${
            filteredUsage.length === 0
              ? `<div class="empty-state"><p>No usage or waste entries match your filter.</p></div>`
              : `
                <div class="table-responsive" style="border:none;border-radius:0;">
                  <table>
                    <thead>
                      <tr><th>Date</th><th>Food Item</th><th>Batch</th><th>Type</th><th>Quantity</th><th>Reason &amp; Notes</th><th class="no-print">Audit</th></tr>
                    </thead>
                    <tbody>
                      ${filteredUsage
                        .map(
                          (u) => `
                          <tr style="${u.undone ? "opacity:0.55;" : ""}">
                            <td>${formatDateDisplay(u.date)}</td>
                            <td><div class="cell-strong">${escapeHtml(u.itemName)}</div><div class="cell-muted">${escapeHtml(u.category)}</div></td>
                            <td>${escapeHtml(u.batchId)}</td>
                            <td><span class="badge ${u.type === "Discarded" ? "badge-expired" : "badge-normal"}">${escapeHtml(u.type)}</span></td>
                            <td class="cell-strong" style="${u.undone ? "text-decoration:line-through;" : ""}">${formatQty(u.quantity)} ${escapeHtml(u.unit)}</td>
                            <td><div>${escapeHtml(u.reason || "—")}</div>${u.notes ? `<div class="cell-muted">${escapeHtml(u.notes)}</div>` : ""}</td>
                            <td class="no-print">${u.undone ? `<span class="badge badge-neutral">Undone</span>` : `<button type="button" class="btn btn-secondary btn-sm rep-undo-btn" data-id="${escapeHtml(u.id)}">Undo</button>`}</td>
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

  if (reportCategory === "waste") {
    mountBarChart("chart-before-after", {
      labels: ["Before Period", "After Period"],
      values: [ba.beforeWaste, ba.afterWaste],
      label: "Discarded Waste",
      color: "#1b5e3a",
    });
  } else if (reportCategory === "consumption" && monthlySeries.length > 0) {
    mountBarChart("rep-cons-chart", {
      labels: monthlySeries.map((m) => m.label),
      values: monthlySeries.map((m) => m.consumed),
      label: "Consumed",
      color: "#059669",
    });
  }

  const rerender = async () => {
    await renderReportsPage(container, { modals, showToast, onDataChanged, refreshIcons });
    refreshIcons();
  };

  document.getElementById("rep-report-cat").addEventListener("change", (e) => { reportCategory = e.target.value; rerender(); });
  document.getElementById("rep-start-date").addEventListener("change", (e) => { filterStart = e.target.value; rerender(); });
  document.getElementById("rep-end-date").addEventListener("change", (e) => { filterEnd = e.target.value; rerender(); });
  document.getElementById("rep-cat-filter").addEventListener("change", (e) => { filterCategory = e.target.value; rerender(); });
  document.getElementById("rep-item-filter").addEventListener("change", (e) => { filterItemId = e.target.value; rerender(); });
  document.getElementById("rep-reason-filter").addEventListener("change", (e) => { filterReason = e.target.value; rerender(); });
  document.getElementById("rep-don-status").addEventListener("change", (e) => { filterDonationStatus = e.target.value; rerender(); });

  document.getElementById("ba-before-start")?.addEventListener("change", (e) => { baBeforeStart = e.target.value; rerender(); });
  document.getElementById("ba-before-end")?.addEventListener("change", (e) => { baBeforeEnd = e.target.value; rerender(); });
  document.getElementById("ba-after-start")?.addEventListener("change", (e) => { baAfterStart = e.target.value; rerender(); });
  document.getElementById("ba-after-end")?.addEventListener("change", (e) => { baAfterEnd = e.target.value; rerender(); });

  document.getElementById("rep-export-csv-btn").addEventListener("click", () => {
    downloadCsv(
      ["ID", "Date", "Food Item", "Category", "Batch", "Type", "Qty", "Unit", "Reason", "Notes", "Status"],
      filteredUsage.map((u) => [u.id, formatDateDisplay(u.date), u.itemName, u.category, u.batchId, u.type, u.quantity, u.unit, u.reason, u.notes, u.undone ? "Undone" : "Active"]),
      `foodwise-${reportCategory}-report.csv`
    );
    showToast("Report CSV downloaded.");
  });

  document.getElementById("rep-print-btn").addEventListener("click", () => window.print());

  document.getElementById("rep-pdf-btn").addEventListener("click", () => {
    const JsPDFCtor = window.jspdf?.jsPDF;
    if (!JsPDFCtor) {
      window.print();
      return;
    }

    const doc = new JsPDFCtor({ orientation: "portrait", unit: "mm", format: "a4" });
    const titleMap = {
      inventory: "Inventory Status Report",
      waste: "Food Waste & Before/After Report",
      consumption: "Consumption Report",
      donation: "Food Rescue & Donation Report",
      sustainability: "Sustainability Impact Report (SDG 12.3)",
    };
    const repTitle = titleMap[reportCategory] || "FoodWise Report";

    // Header Banner
    doc.setFillColor(27, 94, 58);
    doc.rect(0, 0, 210, 26, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(17);
    doc.text("FoodWise — Reduce • Track • Save", 14, 11);
    doc.setFontSize(11);
    doc.text(repTitle, 14, 19);

    // Metadata
    doc.setTextColor(60, 70, 85);
    doc.setFontSize(9.5);
    doc.text(`Generated: ${generatedStamp}`, 14, 34);
    doc.text(`Period: ${formatDateDisplay(filterStart)} to ${formatDateDisplay(filterEnd)}`, 14, 39);
    doc.text(`Data Source: ${activeMode === "backend" ? "Flask + SQLite (Backend Mode)" : "Demo Mode (Sample Data)"}`, 14, 44);

    // Summary Statistics Table
    doc.autoTable({
      startY: 49,
      head: [["Metric", "Value", "Notes"]],
      body: [
        ["Total Consumed", `${formatQty(summary.totalConsumed)} units`, "Recorded consumption"],
        ["Total Discarded", `${formatQty(summary.totalDiscarded)} units`, `Waste %: ${summary.wastePercentage}%`],
        ["Total Food Rescued", `${formatQty(summary.totalDonated)} units`, "Non-cancelled donations"],
        ["Saved Value (Actual Prices)", `INR ${formatQty(summary.estimatedMoneySaved)}`, "From batch purchase_price"],
        ["Wasted Value (Actual Prices)", `INR ${formatQty(summary.estimatedWasteValue || 0)}`, "From batch purchase_price"],
        ["Est. CO2e Avoided", `${formatQty(summary.estimatedCo2AvoidedKg)} kg`, "Est. 2.5 kg CO2e / unit"],
      ],
      headStyles: { fillColor: [27, 94, 58] },
      styles: { fontSize: 9 },
    });

    let nextY = doc.lastAutoTable.finalY + 8;

    // Embed Chart if visible
    const chartCanvas =
      document.getElementById("chart-before-after") ||
      document.getElementById("rep-cons-chart");
    if (chartCanvas && nextY < 190) {
      try {
        const imgData = chartCanvas.toDataURL("image/png", 1.0);
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text("Visual Trend Summary", 14, nextY);
        doc.addImage(imgData, "PNG", 14, nextY + 3, 180, 58);
        nextY += 66;
      } catch {
        // Skip image if canvas tainted
      }
    }

    // Main Data Table based on reportCategory
    if (nextY > 235) {
      doc.addPage();
      nextY = 18;
    }

    if (reportCategory === "inventory") {
      doc.autoTable({
        startY: nextY,
        head: [["Ingredient", "Category", "Available", "Min Stock", "Batches", "Status"]],
        body: items.slice(0, 45).map((i) => [
          i.name,
          i.category,
          `${formatQty(i.totalAvailable)} ${i.unit}`,
          formatQty(i.minStock),
          String(i.batchCount),
          i.stockStatus.label,
        ]),
        headStyles: { fillColor: [27, 94, 58] },
        styles: { fontSize: 8.5 },
      });
    } else if (reportCategory === "donation") {
      doc.autoTable({
        startY: nextY,
        head: [["Date", "Item", "Batch", "Recipient", "Qty", "Status"]],
        body: filteredDonations.map((d) => [
          formatDateDisplay(d.donationDate),
          d.itemName,
          d.batchId || "-",
          d.recipientOrg,
          `${formatQty(d.quantity)} ${d.unit}`,
          d.status,
        ]),
        headStyles: { fillColor: [27, 94, 58] },
        styles: { fontSize: 8.5 },
      });
    } else {
      doc.autoTable({
        startY: nextY,
        head: [["Date", "Food Item", "Batch", "Type", "Qty", "Reason"]],
        body: filteredUsage.slice(0, 50).map((u) => [
          formatDateDisplay(u.date),
          u.itemName,
          u.batchId,
          u.type,
          `${formatQty(u.quantity)} ${u.unit}`,
          u.reason || "-",
        ]),
        headStyles: { fillColor: [27, 94, 58] },
        styles: { fontSize: 8.5 },
      });
    }

    // Page Numbers on every page
    const pageCount = doc.internal.getNumberOfPages();
    for (let p = 1; p <= pageCount; p++) {
      doc.setPage(p);
      doc.setFontSize(8.5);
      doc.setTextColor(120, 130, 145);
      doc.text(`FoodWise — Page ${p} of ${pageCount}`, 14, 290);
    }

    doc.save(`foodwise-${reportCategory}-report.pdf`);
    showToast(`Downloaded foodwise-${reportCategory}-report.pdf`);
  });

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
