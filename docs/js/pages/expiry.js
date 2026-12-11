/**
 * FoodWise 2.0 Smart Expiry Tracking & Calendar Page
 */

import { apiClient } from "../api/apiClient.js";
import { getTodayISO, formatDateDisplay, formatRelativeDays } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

function renderCalendarView(activeBatches) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayIso = getTodayISO();
  const monthLabel = now.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const byDate = new Map();
  for (const b of activeBatches) {
    if (!b.expiryDate) continue;
    const list = byDate.get(b.expiryDate) || [];
    list.push(b);
    byDate.set(b.expiryDate, list);
  }

  const cells = [];
  for (let i = 0; i < firstDay; i++) {
    cells.push(`<div class="calendar-day empty"></div>`);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const list = byDate.get(iso) || [];
    const isToday = iso === todayIso;
    cells.push(`
      <div class="calendar-day ${isToday ? "today" : ""}">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:12px;">${day}</strong>
          ${isToday ? `<span style="font-size:10px;color:var(--green-primary);font-weight:700;">Today</span>` : ""}
        </div>
        ${list
          .slice(0, 3)
          .map(
            (b) => `
            <div class="calendar-chip ${b.expiryStatus.badgeClass}" title="${escapeHtml(b.itemName)} (${escapeHtml(b.id)})">
              ${escapeHtml(b.itemName)}
            </div>
          `
          )
          .join("")}
        ${list.length > 3 ? `<div class="cell-muted" style="font-size:10px;">+${list.length - 3} more</div>` : ""}
      </div>
    `);
  }

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title"><i data-lucide="calendar"></i> Expiry Calendar — ${escapeHtml(monthLabel)}</h2>
          <p class="card-subtitle">Visual overview of active batch expiry dates this month</p>
        </div>
      </div>
      <div class="card-body">
        <div class="calendar-grid" style="margin-bottom:6px;">
          ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
            .map((d) => `<div class="calendar-head">${d}</div>`)
            .join("")}
        </div>
        <div class="calendar-grid">${cells.join("")}</div>
      </div>
    </section>
  `;
}

let activeViewTab = "buckets"; // 'buckets' | 'calendar'

export async function renderExpiryPage(container, { modals, showToast, onDataChanged, refreshIcons }) {
  const [settings, batches, items] = await Promise.all([
    apiClient.getSettings(),
    apiClient.getBatches(),
    apiClient.getItems(),
  ]);

  const alertDays = settings.expiryAlertDays ?? 3;
  const activeBatches = batches.filter((b) => Number(b.remainingQuantity) > 0);

  const expiredBatches = activeBatches.filter((b) => (b.expiryStatus.daysLeft ?? 999) < 0);
  const todayBatches = activeBatches.filter((b) => b.expiryStatus.daysLeft === 0);
  const tomorrowBatches = activeBatches.filter((b) => b.expiryStatus.daysLeft === 1);
  const within3Batches = activeBatches.filter(
    (b) => b.expiryStatus.daysLeft !== null && b.expiryStatus.daysLeft >= 0 && b.expiryStatus.daysLeft <= 3
  );
  const within7Batches = activeBatches.filter(
    (b) => b.expiryStatus.daysLeft !== null && b.expiryStatus.daysLeft > 3 && b.expiryStatus.daysLeft <= 7
  );

  const lowStockItems = items.filter(
    (i) => i.stockStatus.code === "low" || i.stockStatus.code === "out"
  );

  const renderBatchTable = (title, subtitle, icon, list, emptyMsg) => `
    <section class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div>
          <h2 class="card-title"><i data-lucide="${icon}"></i> ${escapeHtml(title)} (${list.length})</h2>
          <p class="card-subtitle">${escapeHtml(subtitle)}</p>
        </div>
      </div>
      <div class="card-body" style="padding:0;">
        ${
          list.length === 0
            ? `<div class="empty-state"><p>${escapeHtml(emptyMsg)}</p></div>`
            : `
              <div class="table-responsive" style="border:none;border-radius:0;">
                <table>
                  <thead>
                    <tr>
                      <th>Batch ID</th>
                      <th>Food Item</th>
                      <th>Location</th>
                      <th>Remaining</th>
                      <th>Recorded Expiry</th>
                      <th>Countdown</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${list
                      .map(
                        (b) => `
                        <tr>
                          <td class="cell-strong">${escapeHtml(b.id)}</td>
                          <td>
                            <div class="cell-strong">${escapeHtml(b.itemName)}</div>
                            <div class="cell-muted">${escapeHtml(b.category)}</div>
                          </td>
                          <td>${escapeHtml(b.storageLocation || "Main Pantry")}</td>
                          <td class="cell-strong">${formatQty(b.remainingQuantity)} ${escapeHtml(b.unit)}</td>
                          <td>${formatDateDisplay(b.expiryDate)}</td>
                          <td>${formatRelativeDays(b.expiryStatus.daysLeft)}</td>
                          <td><span class="badge ${b.expiryStatus.badgeClass}">${escapeHtml(b.expiryStatus.label)}</span></td>
                          <td>
                            <button type="button" class="btn btn-secondary btn-sm exp-record-btn" data-item-id="${escapeHtml(b.itemId)}" data-batch-id="${escapeHtml(b.id)}">
                              Record Usage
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

  container.innerHTML = `
    <div class="page-enter">
      <div class="notice-banner" role="note">
        <i data-lucide="info"></i>
        <div>
          <strong>Date Tracking &amp; Food Safety Disclaimer:</strong> FoodWise only tracks user-entered dates and calculates status from those recorded dates. It does not inspect food quality or claim that any item is safe to consume.
        </div>
      </div>

      <!-- Summary Buckets -->
      <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(165px, 1fr));">
        <div class="stat-card"><div class="stat-label">Expired</div><div class="stat-value" style="color:var(--red-text);">${expiredBatches.length}</div></div>
        <div class="stat-card"><div class="stat-label">Expires Today</div><div class="stat-value" style="color:var(--orange-text);">${todayBatches.length}</div></div>
        <div class="stat-card"><div class="stat-label">Expires Tomorrow</div><div class="stat-value" style="color:var(--amber-text);">${tomorrowBatches.length}</div></div>
        <div class="stat-card"><div class="stat-label">Within 3 Days</div><div class="stat-value">${within3Batches.length}</div></div>
        <div class="stat-card"><div class="stat-label">4–7 Days Ahead</div><div class="stat-value">${within7Batches.length}</div></div>
      </div>

      <!-- Controls -->
      <div class="card" style="margin-bottom:20px;">
        <div class="card-body" style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
          <div class="tab-group">
            <button type="button" class="tab-btn ${activeViewTab === "buckets" ? "active" : ""}" id="exp-tab-buckets">FEFO Alert Lists</button>
            <button type="button" class="tab-btn ${activeViewTab === "calendar" ? "active" : ""}" id="exp-tab-calendar">Expiry Calendar</button>
          </div>
          <form id="alert-days-form" style="display:flex;align-items:center;gap:10px;">
            <label class="form-label" for="alert-days-input" style="margin:0;">Alert window (days):</label>
            <input type="number" id="alert-days-input" class="form-control" min="1" max="60" value="${alertDays}" style="width:80px;" />
            <button type="submit" class="btn btn-primary btn-sm">Update</button>
          </form>
        </div>
      </div>

      <div id="expiry-tab-content">
        ${
          activeViewTab === "calendar"
            ? renderCalendarView(activeBatches)
            : `
              ${renderBatchTable("Past Recorded Expiry Date", "Active batches whose recorded expiry date has passed", "alert-octagon", expiredBatches, "No active batches are past their recorded expiry date.")}
              ${renderBatchTable("Expiring Within 3 Days (Includes Today & Tomorrow)", "Prioritize these batches first (FEFO)", "clock-alert", within3Batches, "No batches expiring within 3 days.")}
              ${renderBatchTable("Expiring in 4–7 Days", "Upcoming expiry window", "calendar-clock", within7Batches, "No batches expiring in 4 to 7 days.")}
            `
        }
      </div>

      <section class="card" style="margin-top:20px;">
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
    </div>
  `;

  document.getElementById("exp-tab-buckets").addEventListener("click", () => {
    activeViewTab = "buckets";
    renderExpiryPage(container, { modals, showToast, onDataChanged, refreshIcons });
    refreshIcons();
  });
  document.getElementById("exp-tab-calendar").addEventListener("click", () => {
    activeViewTab = "calendar";
    renderExpiryPage(container, { modals, showToast, onDataChanged, refreshIcons });
    refreshIcons();
  });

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
      modals.openRecordUsageForm({ itemId: btn.dataset.itemId, batchId: btn.dataset.batchId });
    });
  });

  container.querySelectorAll(".exp-add-batch-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      modals.openAddBatchForm(btn.dataset.itemId);
    });
  });
}
