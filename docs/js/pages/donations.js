/**
 * FoodWise 2.0 — Food Donation Management Page
 */

import { apiClient } from "../api/apiClient.js";
import { CATEGORIES, UNITS } from "../utils/domainUtils.js";
import { getTodayISO, formatDateDisplay } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

export async function renderDonationsPage(container, { modals, showToast, onDataChanged }) {
  const donations = await apiClient.getDonations();
  const totalDonatedQty = donations.reduce((sum, d) => sum + Number(d.quantity || 0), 0);
  const completedCount = donations.filter((d) => d.status === "Completed").length;
  const scheduledCount = donations.filter((d) => d.status === "Scheduled").length;

  const catOptions = CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  const unitOptions = UNITS.map((u) => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`).join("");

  container.innerHTML = `
    <div class="page-enter">
      <div class="notice-banner info" role="note">
        <i data-lucide="info"></i>
        <div>
          <strong>Simulated Donation Log:</strong> Donation records are stored locally (or in your local SQLite database) for demonstration. FoodWise does not integrate with external NGO APIs.
        </div>
      </div>

      <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(210px, 1fr));">
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Total Donated Qty</span><span class="stat-icon green"><i data-lucide="heart-handshake"></i></span></div>
          <div class="stat-value">${formatQty(totalDonatedQty)}</div>
          <div class="stat-meta">Surplus food shared</div>
        </div>
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Completed Pickups</span><span class="stat-icon green"><i data-lucide="check-circle-2"></i></span></div>
          <div class="stat-value">${completedCount}</div>
          <div class="stat-meta">Delivered donations</div>
        </div>
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Scheduled Pickups</span><span class="stat-icon amber"><i data-lucide="calendar-clock"></i></span></div>
          <div class="stat-value">${scheduledCount}</div>
          <div class="stat-meta">Pending collection</div>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="plus-circle"></i> Record Surplus Food Donation</h2>
              <p class="card-subtitle">Log surplus non-expired food allocated for donation</p>
            </div>
          </div>
          <div class="card-body">
            <form id="donation-form" novalidate>
              <div class="form-grid">
                <div class="form-group full">
                  <label class="form-label" for="don-item">Food Item Name <span class="required">*</span></label>
                  <input class="form-control" id="don-item" type="text" required placeholder="e.g., Rice, Bread, Potatoes" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="don-category">Category</label>
                  <select class="form-control" id="don-category">${catOptions}</select>
                </div>
                <div class="form-group">
                  <label class="form-label" for="don-qty">Quantity &amp; Unit <span class="required">*</span></label>
                  <div style="display:flex;gap:8px;">
                    <input class="form-control" id="don-qty" type="number" min="0.01" step="any" required placeholder="5" style="flex:1;" />
                    <select class="form-control" id="don-unit" style="width:100px;">${unitOptions}</select>
                  </div>
                </div>
                <div class="form-group full">
                  <label class="form-label" for="don-org">Recipient Organization <span class="required">*</span></label>
                  <input class="form-control" id="don-org" type="text" required placeholder="e.g., Campus Community Kitchen" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="don-date">Donation Date <span class="required">*</span></label>
                  <input class="form-control" id="don-date" type="date" required value="${getTodayISO()}" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="don-status">Status</label>
                  <select class="form-control" id="don-status">
                    <option value="Completed">Completed</option>
                    <option value="Scheduled">Scheduled</option>
                  </select>
                </div>
                <div class="form-group full">
                  <label class="form-label" for="don-notes">Notes</label>
                  <input class="form-control" id="don-notes" type="text" placeholder="Optional pickup or packaging notes" />
                </div>
              </div>
              <div class="form-error" id="don-error" style="margin-top:8px;"></div>
              <div class="form-actions">
                <button type="submit" class="btn btn-primary">Record Donation</button>
              </div>
            </form>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="history"></i> Donation History (${donations.length})</h2>
              <p class="card-subtitle">All logged surplus food donations</p>
            </div>
          </div>
          <div class="card-body" style="padding:0;">
            ${
              donations.length === 0
                ? `<div class="empty-state"><p>No donations recorded yet.</p></div>`
                : `
                  <div class="table-responsive" style="border:none;border-radius:0;">
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Item</th>
                          <th>Recipient</th>
                          <th>Qty</th>
                          <th>Status</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        ${donations
                          .map(
                            (d) => `
                            <tr>
                              <td>${formatDateDisplay(d.donationDate)}</td>
                              <td>
                                <div class="cell-strong">${escapeHtml(d.itemName)}</div>
                                <div class="cell-muted">${escapeHtml(d.category)}</div>
                              </td>
                              <td>
                                <div>${escapeHtml(d.recipientOrg)}</div>
                                ${d.notes ? `<div class="cell-muted">${escapeHtml(d.notes)}</div>` : ""}
                              </td>
                              <td class="cell-strong">${formatQty(d.quantity)} ${escapeHtml(d.unit)}</td>
                              <td><span class="badge ${d.status === "Completed" ? "badge-normal" : "badge-soon"}">${escapeHtml(d.status)}</span></td>
                              <td>
                                <button type="button" class="btn btn-ghost btn-sm don-del-btn" data-id="${escapeHtml(d.id)}" title="Delete donation record">
                                  <i data-lucide="trash-2"></i>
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
    </div>
  `;

  document.getElementById("donation-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("don-error");
    errEl.textContent = "";

    const itemName = document.getElementById("don-item").value.trim();
    const category = document.getElementById("don-category").value;
    const quantity = Number(document.getElementById("don-qty").value);
    const unit = document.getElementById("don-unit").value;
    const recipientOrg = document.getElementById("don-org").value.trim();
    const donationDate = document.getElementById("don-date").value;
    const status = document.getElementById("don-status").value;
    const notes = document.getElementById("don-notes").value;

    if (!itemName || !recipientOrg) {
      errEl.textContent = "Food item name and recipient organization are required.";
      return;
    }
    if (Number.isNaN(quantity) || quantity <= 0) {
      errEl.textContent = "Quantity must be greater than zero.";
      return;
    }

    try {
      await apiClient.createDonation({
        itemName,
        category,
        quantity,
        unit,
        recipientOrg,
        donationDate,
        status,
        notes,
      });
      showToast(`Recorded donation of ${formatQty(quantity)} ${unit} (${itemName}).`);
      await onDataChanged();
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  container.querySelectorAll(".don-del-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      modals.openConfirm({
        title: "Delete Donation Record",
        message: "Remove this donation entry from history?",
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
