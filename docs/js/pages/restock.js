/**
 * FoodWise — Dedicated Smart Restock Planner
 * Transparent rule-based replenishment calculations connected to Inventory & Shopping List.
 */

import { apiClient } from "../api/apiClient.js";
import { CATEGORIES } from "../utils/domainUtils.js";
import { getTodayISO, offsetDateISO, formatDateDisplay } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

let searchQuery = "";
let categoryFilter = "all";
let urgencyFilter = "all";

export async function renderRestockPage(container, { modals, showToast, onDataChanged, refreshIcons }) {
  const { recommendations, history } = await apiClient.getRestockPlan();

  const needsCount = recommendations.filter((r) => r.needsRestock).length;
  const criticalCount = recommendations.filter((r) => r.urgency === "Critical").length;
  const pendingCount = recommendations.filter((r) => r.pendingPurchase > 0).length;

  const filtered = recommendations.filter((r) => {
    const matchName = !searchQuery.trim() || r.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
    const matchCat = categoryFilter === "all" || r.category === categoryFilter;
    const matchUrg =
      urgencyFilter === "all" ||
      (urgencyFilter === "needs" && r.needsRestock) ||
      r.urgency.toLowerCase() === urgencyFilter;
    return matchName && matchCat && matchUrg;
  });

  const catOptions = CATEGORIES.map(
    (c) => `<option value="${escapeHtml(c)}" ${categoryFilter === c ? "selected" : ""}>${escapeHtml(c)}</option>`
  ).join("");

  container.innerHTML = `
    <div class="page-enter">
      <div class="notice-banner info" role="note">
        <i data-lucide="info"></i>
        <div>
          <strong>Transparent Rule-Based Planner:</strong> Suggested quantities are calculated from usable non-expired stock, minimum stock, pending shopping list items, and consumption history where available. Nothing is purchased automatically.
        </div>
      </div>

      <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));">
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Items Needing Restock</span><span class="stat-icon amber"><i data-lucide="calendar-check-2"></i></span></div>
          <div class="stat-value">${needsCount}</div>
          <div class="stat-meta">Below target or minimum stock</div>
        </div>
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Zero Usable Stock</span><span class="stat-icon red"><i data-lucide="alert-octagon"></i></span></div>
          <div class="stat-value">${criticalCount}</div>
          <div class="stat-meta">Immediate replenishment needed</div>
        </div>
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Pending Purchases</span><span class="stat-icon green"><i data-lucide="shopping-cart"></i></span></div>
          <div class="stat-value">${pendingCount}</div>
          <div class="stat-meta">Already on Shopping List</div>
        </div>
      </div>

      <!-- Recommendations Table -->
      <section class="card" style="margin-bottom:20px;">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="calculator"></i> Restock Recommendations (${filtered.length})</h2>
            <p class="card-subtitle">Modify suggested quantities, approve to Shopping List, or record received deliveries</p>
          </div>
        </div>
        <div class="card-body">
          <div class="table-toolbar">
            <div class="toolbar-filters">
              <div class="search-input-wrap">
                <i data-lucide="search"></i>
                <input type="search" class="form-control" id="restock-search" placeholder="Search food item..." value="${escapeHtml(searchQuery)}" />
              </div>
              <select class="form-control" id="restock-cat" style="width:auto;min-width:165px;">
                <option value="all" ${categoryFilter === "all" ? "selected" : ""}>All Categories</option>
                ${catOptions}
              </select>
              <select class="form-control" id="restock-urg" style="width:auto;min-width:165px;">
                <option value="all" ${urgencyFilter === "all" ? "selected" : ""}>All Urgency</option>
                <option value="needs" ${urgencyFilter === "needs" ? "selected" : ""}>Needs Restock Only</option>
                <option value="critical" ${urgencyFilter === "critical" ? "selected" : ""}>Critical (Zero Stock)</option>
                <option value="high" ${urgencyFilter === "high" ? "selected" : ""}>High (Low Stock)</option>
              </select>
            </div>
          </div>

          ${
            filtered.length === 0
              ? `<div class="empty-state"><p>No items match your current filter.</p></div>`
              : `
                <div class="table-responsive">
                  <table>
                    <thead>
                      <tr>
                        <th>Food Item</th>
                        <th>Usable / Min</th>
                        <th>Pending</th>
                        <th>Calculation &amp; Basis</th>
                        <th>Suggested Qty</th>
                        <th>Urgency</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${filtered
                        .map((r) => {
                          const badge =
                            r.urgency === "Critical"
                              ? "badge-expired"
                              : r.urgency === "High"
                              ? "badge-soon"
                              : r.urgency === "Normal"
                              ? "badge-today"
                              : "badge-normal";
                          return `
                            <tr>
                              <td>
                                <div class="cell-strong">${escapeHtml(r.name)}</div>
                                <div class="cell-muted">${escapeHtml(r.category)}</div>
                              </td>
                              <td>
                                <div class="cell-strong">${formatQty(r.currentStock)} ${escapeHtml(r.unit)}</div>
                                <div class="cell-muted">Min: ${formatQty(r.minStock)} ${escapeHtml(r.unit)}</div>
                              </td>
                              <td>${formatQty(r.pendingPurchase)} ${escapeHtml(r.unit)}</td>
                              <td style="max-width:260px;">
                                <div style="font-size:12px;font-weight:600;color:var(--text-primary);">${escapeHtml(r.formula)}</div>
                                <div class="cell-muted">${escapeHtml(r.basis)}</div>
                              </td>
                              <td>
                                <input
                                  type="number"
                                  min="0.1"
                                  step="any"
                                  class="form-control restock-qty-input"
                                  data-item-id="${escapeHtml(r.itemId)}"
                                  value="${r.suggestedQty > 0 ? r.suggestedQty : 5}"
                                  style="width:84px;padding:5px 8px;"
                                />
                              </td>
                              <td><span class="badge ${badge}">${escapeHtml(r.urgency)}</span></td>
                              <td>
                                <div class="table-actions">
                                  <button type="button" class="btn btn-secondary btn-sm restock-approve-btn" data-item-id="${escapeHtml(r.itemId)}" title="Add to Shopping List">
                                    Approve
                                  </button>
                                  <button type="button" class="btn btn-primary btn-sm restock-receive-btn" data-item-id="${escapeHtml(r.itemId)}" data-name="${escapeHtml(r.name)}" data-unit="${escapeHtml(r.unit)}" title="Record received delivery into Inventory">
                                    Receive
                                  </button>
                                </div>
                              </td>
                            </tr>
                          `;
                        })
                        .join("")}
                    </tbody>
                  </table>
                </div>
              `
          }
        </div>
      </section>

      <!-- Restocking History -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="history"></i> Restocking History (${history.length})</h2>
            <p class="card-subtitle">Approved shopping orders and received inventory deliveries</p>
          </div>
        </div>
        <div class="card-body" style="padding:0;">
          ${
            history.length === 0
              ? `<div class="empty-state"><p>No restocking actions recorded yet.</p></div>`
              : `
                <div class="table-responsive" style="border:none;border-radius:0;">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Item</th>
                        <th>Quantity</th>
                        <th>Action</th>
                        <th>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${history
                        .map(
                          (h) => `
                          <tr>
                            <td>${formatDateDisplay(h.date)}</td>
                            <td class="cell-strong">${escapeHtml(h.itemName)}</td>
                            <td class="cell-strong">${formatQty(h.quantity)} ${escapeHtml(h.unit)}</td>
                            <td><span class="badge badge-normal">${escapeHtml(h.status)}</span></td>
                            <td class="cell-muted">${escapeHtml(h.notes || "—")}</td>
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

  document.getElementById("restock-search").addEventListener("input", async (e) => {
    searchQuery = e.target.value;
    await renderRestockPage(container, { modals, showToast, onDataChanged, refreshIcons });
    refreshIcons();
  });
  document.getElementById("restock-cat").addEventListener("change", async (e) => {
    categoryFilter = e.target.value;
    await renderRestockPage(container, { modals, showToast, onDataChanged, refreshIcons });
    refreshIcons();
  });
  document.getElementById("restock-urg").addEventListener("change", async (e) => {
    urgencyFilter = e.target.value;
    await renderRestockPage(container, { modals, showToast, onDataChanged, refreshIcons });
    refreshIcons();
  });

  container.querySelectorAll(".restock-approve-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const itemId = btn.dataset.itemId;
      const qtyInput = container.querySelector(`.restock-qty-input[data-item-id="${itemId}"]`);
      const quantity = Number(qtyInput?.value || 0);
      try {
        await apiClient.approveRestock({ itemId, quantity });
        showToast("Approved restock added to Shopping List.");
        await onDataChanged();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  container.querySelectorAll(".restock-receive-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const itemId = btn.dataset.itemId;
      const name = btn.dataset.name;
      const unit = btn.dataset.unit;
      const qtyInput = container.querySelector(`.restock-qty-input[data-item-id="${itemId}"]`);
      const defaultQty = Number(qtyInput?.value || 5);

      modals.open({
        title: `Receive Restock: ${name}`,
        html: `
          <form id="receive-restock-form" novalidate>
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label" for="rr-qty">Received Quantity (${escapeHtml(unit)})</label>
                <input class="form-control" id="rr-qty" type="number" min="0.01" step="any" value="${defaultQty}" required />
              </div>
              <div class="form-group">
                <label class="form-label" for="rr-received">Received Date</label>
                <input class="form-control" id="rr-received" type="date" value="${getTodayISO()}" required />
              </div>
              <div class="form-group full">
                <label class="form-label" for="rr-expiry">Batch Expiry Date</label>
                <input class="form-control" id="rr-expiry" type="date" value="${offsetDateISO(14)}" required />
              </div>
            </div>
            <div class="form-actions">
              <button type="button" class="btn btn-secondary" id="rr-cancel">Cancel</button>
              <button type="submit" class="btn btn-primary">Add Batch &amp; Update Inventory</button>
            </div>
          </form>
        `,
      });
      document.getElementById("rr-cancel").addEventListener("click", () => modals.close());
      document.getElementById("receive-restock-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await apiClient.receiveRestock({
            itemId,
            quantity: Number(document.getElementById("rr-qty").value),
            receivedDate: document.getElementById("rr-received").value,
            expiryDate: document.getElementById("rr-expiry").value,
          });
          modals.close();
          showToast(`Received ${name} into Inventory.`);
          await onDataChanged();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  });
}
