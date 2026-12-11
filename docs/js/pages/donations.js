/**
 * FoodWise — Improved Food Rescue & Donations Management Page
 */

import { apiClient } from "../api/apiClient.js";
import { mountBarChart } from "../components/charts.js";
import { getTodayISO, formatDateDisplay } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

const DONATION_STATUSES = [
  "Available",
  "Reserved",
  "Pending collection",
  "Completed",
  "Cancelled",
];

let statusFilter = "all";
let searchFilter = "";
let dateFilter = "";

export async function renderDonationsPage(container, { modals, showToast, onDataChanged, refreshIcons }) {
  const [donations, items] = await Promise.all([
    apiClient.getDonations(),
    apiClient.getItems(),
  ]);

  const todayIso = getTodayISO();
  const eligibleItems = items
    .map((i) => ({
      ...i,
      eligibleBatches: i.activeBatches.filter((b) => (b.expiryDate || "") >= todayIso),
    }))
    .filter((i) => i.eligibleBatches.length > 0);

  const activeDonations = donations.filter((d) => d.status !== "Cancelled");
  const totalRescued = activeDonations.reduce((sum, d) => sum + Number(d.quantity || 0), 0);
  const completedCount = donations.filter((d) => d.status === "Completed").length;
  const pendingCount = donations.filter(
    (d) => d.status === "Pending collection" || d.status === "Reserved" || d.status === "Available"
  ).length;

  // Monthly donation series
  const monthlyMap = new Map();
  for (const d of activeDonations) {
    const mKey = (d.donationDate || "").slice(0, 7);
    if (mKey) {
      monthlyMap.set(mKey, Number(((monthlyMap.get(mKey) || 0) + Number(d.quantity || 0)).toFixed(2)));
    }
  }
  const monthlySeries = Array.from(monthlyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([m, qty]) => ({ label: `${m.slice(5, 7)}/${m.slice(2, 4)}`, qty }));

  const filtered = donations.filter((d) => {
    const matchStatus = statusFilter === "all" || d.status === statusFilter;
    const q = searchFilter.trim().toLowerCase();
    const matchSearch =
      !q ||
      d.itemName.toLowerCase().includes(q) ||
      d.recipientOrg.toLowerCase().includes(q);
    const matchDate = !dateFilter || d.donationDate === dateFilter;
    return matchStatus && matchSearch && matchDate;
  });

  container.innerHTML = `
    <div class="page-enter">
      <div class="notice-banner info" role="note">
        <i data-lucide="info"></i>
        <div>
          <strong>Application-Level Food Rescue Log:</strong> Donations are recorded locally (or in your local SQLite database). FoodWise is not integrated with external NGO systems.
        </div>
      </div>

      <!-- 4 Food Rescue Summary Cards -->
      <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(195px, 1fr));">
        <div class="stat-card stagger-1">
          <div class="stat-top"><span class="stat-label">Total Food Rescued</span><span class="stat-icon green"><i data-lucide="heart-handshake"></i></span></div>
          <div class="stat-value">${formatQty(totalRescued)}</div>
          <div class="stat-meta">Non-cancelled rescued units</div>
        </div>
        <div class="stat-card stagger-2">
          <div class="stat-top"><span class="stat-label">Completed Donations</span><span class="stat-icon green"><i data-lucide="check-circle-2"></i></span></div>
          <div class="stat-value">${completedCount}</div>
          <div class="stat-meta">Successfully handed over</div>
        </div>
        <div class="stat-card stagger-3">
          <div class="stat-top"><span class="stat-label">Pending Collections</span><span class="stat-icon amber"><i data-lucide="clock"></i></span></div>
          <div class="stat-value">${pendingCount}</div>
          <div class="stat-meta">Available / Reserved / Pending</div>
        </div>
        <div class="stat-card stagger-4">
          <div class="stat-top"><span class="stat-label">Donation Records</span><span class="stat-icon"><i data-lucide="clipboard-list"></i></span></div>
          <div class="stat-value">${donations.length}</div>
          <div class="stat-meta">Total logged entries</div>
        </div>
      </div>

      <div class="grid-2">
        <!-- Record Surplus Food Donation -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="plus-circle"></i> Record Surplus Food Rescue</h2>
              <p class="card-subtitle">Select an eligible non-expired batch to donate &amp; update stock</p>
            </div>
          </div>
          <div class="card-body">
            ${
              eligibleItems.length === 0
                ? `<div class="empty-state"><p>No non-expired surplus batches with remaining stock are available.</p></div>`
                : `
                  <form id="donation-form" novalidate>
                    <div class="form-grid">
                      <div class="form-group full">
                        <label class="form-label" for="don-item-select">Available Surplus Item <span class="required">*</span></label>
                        <select class="form-control" id="don-item-select">
                          ${eligibleItems
                            .map(
                              (i) =>
                                `<option value="${escapeHtml(i.id)}">${escapeHtml(i.name)} (${formatQty(i.totalAvailable)} ${escapeHtml(i.unit)})</option>`
                            )
                            .join("")}
                        </select>
                      </div>

                      <div class="form-group full">
                        <label class="form-label" for="don-batch-select">Eligible Batch (FEFO) <span class="required">*</span></label>
                        <select class="form-control" id="don-batch-select"></select>
                      </div>

                      <div class="form-group">
                        <label class="form-label" for="don-qty">Donation Quantity <span class="required">*</span></label>
                        <input class="form-control" id="don-qty" type="number" min="0.01" step="any" required placeholder="e.g., 2" />
                      </div>

                      <div class="form-group">
                        <label class="form-label" for="don-status">Status</label>
                        <select class="form-control" id="don-status">
                          ${DONATION_STATUSES.filter((s) => s !== "Cancelled")
                            .map((s) => `<option value="${escapeHtml(s)}" ${s === "Completed" ? "selected" : ""}>${escapeHtml(s)}</option>`)
                            .join("")}
                        </select>
                      </div>

                      <div class="form-group full">
                        <label class="form-label" for="don-org">Recipient / Organization <span class="required">*</span></label>
                        <input class="form-control" id="don-org" type="text" required placeholder="e.g., Campus Community Kitchen (Demo)" />
                      </div>

                      <div class="form-group">
                        <label class="form-label" for="don-date">Donation Date <span class="required">*</span></label>
                        <input class="form-control" id="don-date" type="date" required value="${todayIso}" />
                      </div>

                      <div class="form-group">
                        <label class="form-label" for="don-contact">Contact Details (Optional)</label>
                        <input class="form-control" id="don-contact" type="text" placeholder="Phone or email" />
                      </div>

                      <div class="form-group full">
                        <label class="form-label" for="don-notes">Notes</label>
                        <input class="form-control" id="don-notes" type="text" placeholder="Packaging or pickup instructions" />
                      </div>
                    </div>
                    <div class="form-error" id="don-error" style="margin-top:8px;"></div>
                    <div class="form-actions">
                      <button type="submit" class="btn btn-primary">Confirm &amp; Update Inventory</button>
                    </div>
                  </form>
                `
            }
          </div>
        </section>

        <!-- Monthly Donation Impact Chart -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="bar-chart-3"></i> Monthly Food Rescue Trend</h2>
              <p class="card-subtitle">Active rescued quantities per month</p>
            </div>
          </div>
          <div class="card-body">
            ${
              monthlySeries.length === 0
                ? `<div class="empty-state"><p>No active donation records yet.</p></div>`
                : `<div class="chart-container" style="height:260px;"><canvas id="don-monthly-chart"></canvas></div>`
            }
          </div>
        </section>
      </div>

      <!-- Donation History & Filters -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="history"></i> Donation History (${filtered.length})</h2>
            <p class="card-subtitle">Update status or cancel to restore deducted batch inventory</p>
          </div>
        </div>
        <div class="card-body">
          <div class="table-toolbar">
            <div class="toolbar-filters">
              <div class="search-input-wrap">
                <i data-lucide="search"></i>
                <input type="search" class="form-control" id="don-search" placeholder="Search ingredient or recipient..." value="${escapeHtml(searchFilter)}" />
              </div>
              <select class="form-control" id="don-status-filter" style="width:auto;min-width:165px;">
                <option value="all" ${statusFilter === "all" ? "selected" : ""}>All Statuses</option>
                ${DONATION_STATUSES.map(
                  (s) => `<option value="${escapeHtml(s)}" ${statusFilter === s ? "selected" : ""}>${escapeHtml(s)}</option>`
                ).join("")}
              </select>
              <input type="date" class="form-control" id="don-date-filter" value="${escapeHtml(dateFilter)}" style="width:auto;" />
              <button type="button" class="btn btn-ghost btn-sm" id="don-clear-filters">Clear</button>
            </div>
          </div>

          ${
            filtered.length === 0
              ? `<div class="empty-state"><p>No donations match your filter.</p></div>`
              : `
                <div class="table-responsive">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Food Item &amp; Batch</th>
                        <th>Recipient</th>
                        <th>Quantity</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${filtered
                        .map((d) => {
                          const badge =
                            d.status === "Completed"
                              ? "badge-normal"
                              : d.status === "Cancelled"
                              ? "badge-expired"
                              : "badge-soon";
                          return `
                            <tr style="${d.status === "Cancelled" ? "opacity:0.6;" : ""}">
                              <td>${formatDateDisplay(d.donationDate)}</td>
                              <td>
                                <div class="cell-strong">${escapeHtml(d.itemName)}</div>
                                <div class="cell-muted">${d.batchId ? `Batch ${escapeHtml(d.batchId)}` : escapeHtml(d.category)}</div>
                              </td>
                              <td>
                                <div>${escapeHtml(d.recipientOrg)}</div>
                                ${d.contactDetails ? `<div class="cell-muted">${escapeHtml(d.contactDetails)}</div>` : ""}
                              </td>
                              <td class="cell-strong">${formatQty(d.quantity)} ${escapeHtml(d.unit)}</td>
                              <td>
                                <select class="form-control don-status-select ${badge}" data-id="${escapeHtml(d.id)}" style="width:auto;padding:4px 8px;font-size:12px;">
                                  ${DONATION_STATUSES.map(
                                    (s) => `<option value="${escapeHtml(s)}" ${d.status === s ? "selected" : ""}>${escapeHtml(s)}</option>`
                                  ).join("")}
                                </select>
                              </td>
                              <td>
                                <button type="button" class="btn btn-ghost btn-sm don-del-btn" data-id="${escapeHtml(d.id)}" title="Delete donation">
                                  <i data-lucide="trash-2"></i>
                                </button>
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
    </div>
  `;

  if (monthlySeries.length > 0) {
    mountBarChart("don-monthly-chart", {
      labels: monthlySeries.map((m) => m.label),
      values: monthlySeries.map((m) => m.qty),
      label: "Rescued Qty",
      color: "#1b5e3a",
    });
  }

  // Batch dropdown wiring
  const itemSel = document.getElementById("don-item-select");
  const batchSel = document.getElementById("don-batch-select");
  if (itemSel && batchSel) {
    const syncBatches = () => {
      const item = eligibleItems.find((i) => i.id === itemSel.value);
      if (!item) return;
      batchSel.innerHTML = item.eligibleBatches
        .map(
          (b) =>
            `<option value="${escapeHtml(b.id)}">${escapeHtml(b.id)} — ${formatQty(b.remainingQuantity)} ${escapeHtml(item.unit)} left (Exp: ${formatDateDisplay(b.expiryDate)})</option>`
        )
        .join("");
    };
    syncBatches();
    itemSel.addEventListener("change", syncBatches);

    document.getElementById("donation-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("don-error");
      errEl.textContent = "";

      const item = eligibleItems.find((i) => i.id === itemSel.value);
      const batchId = batchSel.value;
      const batch = item?.eligibleBatches.find((b) => b.id === batchId);
      const quantity = Number(document.getElementById("don-qty").value);
      const recipientOrg = document.getElementById("don-org").value.trim();
      const donationDate = document.getElementById("don-date").value;
      const status = document.getElementById("don-status").value;
      const contactDetails = document.getElementById("don-contact").value.trim();
      const notes = document.getElementById("don-notes").value.trim();

      if (!recipientOrg) {
        errEl.textContent = "Recipient organization is required.";
        return;
      }
      if (Number.isNaN(quantity) || quantity <= 0) {
        errEl.textContent = "Donation quantity must be greater than zero.";
        return;
      }
      if (batch && quantity > Number(batch.remainingQuantity)) {
        errEl.textContent = `Quantity cannot exceed batch remaining stock (${formatQty(batch.remainingQuantity)} ${item.unit}).`;
        return;
      }

      try {
        await apiClient.createDonation({
          itemId: item.id,
          batchId,
          itemName: item.name,
          category: item.category,
          quantity,
          unit: item.unit,
          recipientOrg,
          contactDetails,
          donationDate,
          status,
          deductInventory: true,
          notes,
        });
        showToast(`Recorded rescue of ${formatQty(quantity)} ${item.unit} (${item.name}) & updated inventory.`);
        await onDataChanged();
      } catch (err) {
        errEl.textContent = err.message;
      }
    });
  }

  const rerender = async () => {
    await renderDonationsPage(container, { modals, showToast, onDataChanged, refreshIcons });
    refreshIcons();
  };
  document.getElementById("don-search").addEventListener("input", (e) => { searchFilter = e.target.value; rerender(); });
  document.getElementById("don-status-filter").addEventListener("change", (e) => { statusFilter = e.target.value; rerender(); });
  document.getElementById("don-date-filter").addEventListener("change", (e) => { dateFilter = e.target.value; rerender(); });
  document.getElementById("don-clear-filters").addEventListener("click", () => {
    searchFilter = ""; statusFilter = "all"; dateFilter = ""; rerender();
  });

  container.querySelectorAll(".don-status-select").forEach((sel) => {
    sel.addEventListener("change", async () => {
      try {
        await apiClient.updateDonationStatus(sel.dataset.id, sel.value);
        showToast(
          sel.value === "Cancelled"
            ? "Donation cancelled and batch stock restored."
            : `Donation status updated to ${sel.value}.`
        );
        await onDataChanged();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  container.querySelectorAll(".don-del-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      modals.openConfirm({
        title: "Delete Donation Record",
        message: "Delete this donation record? If it deducted batch stock and wasn't cancelled, the stock will be restored.",
        confirmLabel: "Delete",
        onConfirm: async () => {
          await apiClient.deleteDonation(btn.dataset.id);
          showToast("Donation record deleted.");
          await onDataChanged();
        },
      });
    });
  });
}
