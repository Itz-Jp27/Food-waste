/**
 * FoodWise 2.0 Modal Dialogs
 * Handles Add/Edit Food Item, Add/Edit Batch, Item Details (FEFO), Record Usage (with waste reasons), Confirmations & FAQ.
 */

import { apiClient } from "../api/apiClient.js";
import {
  CATEGORIES,
  UNITS,
  STORAGE_LOCATIONS,
  WASTE_REASONS,
} from "../utils/domainUtils.js";
import {
  getTodayISO,
  formatDateDisplay,
  formatRelativeDays,
} from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

export class ModalManager {
  constructor({ onDataChanged, showToast, refreshIcons }) {
    this.overlay = document.getElementById("modal-overlay");
    this.dialog = document.getElementById("modal-dialog");
    this.titleEl = document.getElementById("modal-title");
    this.bodyEl = document.getElementById("modal-body");
    this.closeBtn = document.getElementById("modal-close-btn");

    this.onDataChanged = onDataChanged;
    this.showToast = showToast;
    this.refreshIcons = refreshIcons;

    this.closeBtn.addEventListener("click", () => this.close());
    this.overlay.addEventListener("click", (e) => {
      if (e.target === this.overlay) this.close();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !this.overlay.hidden) {
        this.close();
      }
    });
  }

  open({ title, html, large = false }) {
    this.titleEl.textContent = title;
    this.bodyEl.innerHTML = html;
    this.dialog.classList.toggle("modal-lg", Boolean(large));
    this.overlay.hidden = false;
    this.overlay.setAttribute("aria-hidden", "false");
    this.refreshIcons();
  }

  close() {
    this.overlay.hidden = true;
    this.overlay.setAttribute("aria-hidden", "true");
    this.bodyEl.innerHTML = "";
  }

  openConfirm({ title, message, confirmLabel = "Confirm", danger = true, onConfirm }) {
    this.open({
      title,
      html: `
        <p style="margin:0 0 18px;color:var(--text-secondary);">${escapeHtml(message)}</p>
        <div class="form-actions" style="margin-top:0;">
          <button type="button" class="btn btn-secondary" id="confirm-cancel-btn">Cancel</button>
          <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" id="confirm-ok-btn">${escapeHtml(confirmLabel)}</button>
        </div>
      `,
    });

    document.getElementById("confirm-cancel-btn").addEventListener("click", () => this.close());
    document.getElementById("confirm-ok-btn").addEventListener("click", async () => {
      try {
        await onConfirm();
        this.close();
      } catch (err) {
        this.showToast(err.message || "Action failed", "error");
      }
    });
  }

  openFaqModal() {
    const faqs = [
      {
        q: "How does FEFO (First Expire, First Out) work?",
        a: "FoodWise sorts all batches by their earliest recorded expiry date first so staff use older stock before newer deliveries.",
      },
      {
        q: "What is the difference between Demo Mode and Backend Mode?",
        a: "Demo Mode stores data in your browser's localStorage (ideal for GitHub Pages). Backend Mode connects to the local Python Flask + SQLite database. Their data is never mixed.",
      },
      {
        q: "Does FoodWise verify whether food is safe to eat?",
        a: "No. FoodWise only tracks user-entered dates and calculates status from those dates. Staff should always follow standard food safety inspections.",
      },
      {
        q: "Can I undo an accidental usage or waste entry?",
        a: "Yes. In Analytics & Reports (Usage & Waste History), click Undo on any active record to restore the batch quantity and log the reversal in the audit trail.",
      },
    ];

    this.open({
      title: "FoodWise Help & Frequently Asked Questions",
      large: true,
      html: `
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${faqs
            .map(
              (f) => `
              <details class="card" style="padding:12px 14px;box-shadow:none;">
                <summary style="font-weight:600;cursor:pointer;color:var(--text-primary);">${escapeHtml(f.q)}</summary>
                <p style="margin:8px 0 0;color:var(--text-secondary);font-size:13px;">${escapeHtml(f.a)}</p>
              </details>
            `
            )
            .join("")}
        </div>
      `,
    });
  }

  openItemForm(existingItem = null) {
    const isEdit = Boolean(existingItem);
    const today = getTodayISO();

    const categoryOptions = CATEGORIES.map(
      (c) =>
        `<option value="${escapeHtml(c)}" ${
          existingItem?.category === c ? "selected" : ""
        }>${escapeHtml(c)}</option>`
    ).join("");

    const unitOptions = UNITS.map(
      (u) =>
        `<option value="${escapeHtml(u)}" ${
          existingItem?.unit === u ? "selected" : ""
        }>${escapeHtml(u)}</option>`
    ).join("");

    const locOptions = STORAGE_LOCATIONS.map(
      (l) =>
        `<option value="${escapeHtml(l)}" ${
          existingItem?.storageLocation === l ? "selected" : ""
        }>${escapeHtml(l)}</option>`
    ).join("");

    this.open({
      title: isEdit ? `Edit Food Item: ${existingItem.name}` : "Add New Food Item",
      html: `
        <form id="item-form" novalidate>
          <div class="form-grid">
            <div class="form-group full">
              <label class="form-label" for="item-name">Food Name <span class="required">*</span></label>
              <input class="form-control" id="item-name" type="text" required placeholder="e.g., Fresh Spinach" value="${escapeHtml(existingItem?.name || "")}" />
            </div>

            <div class="form-group">
              <label class="form-label" for="item-category">Category <span class="required">*</span></label>
              <select class="form-control" id="item-category">${categoryOptions}</select>
            </div>

            <div class="form-group">
              <label class="form-label" for="item-unit">Unit <span class="required">*</span></label>
              <select class="form-control" id="item-unit">${unitOptions}</select>
            </div>

            <div class="form-group">
              <label class="form-label" for="item-location">Storage Location</label>
              <select class="form-control" id="item-location">${locOptions}</select>
            </div>

            <div class="form-group">
              <label class="form-label" for="item-min-stock">Minimum Stock Level <span class="required">*</span></label>
              <input class="form-control" id="item-min-stock" type="number" min="0" step="any" required value="${existingItem ? existingItem.minStock : 5}" />
            </div>

            ${
              !isEdit
                ? `
              <div class="form-group full" style="padding-top:6px;border-top:1px solid var(--border-color);">
                <label class="checkbox-row">
                  <input type="checkbox" id="include-initial-batch" checked />
                  <span>Add an initial batch now (uncheck to create item without a batch)</span>
                </label>
              </div>

              <div id="initial-batch-fields" class="form-grid full" style="grid-column:1 / -1;">
                <div class="form-group">
                  <label class="form-label" for="init-qty">Initial Quantity <span class="required">*</span></label>
                  <input class="form-control" id="init-qty" type="number" min="0.01" step="any" placeholder="e.g., 10" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="init-received">Purchase / Received Date <span class="required">*</span></label>
                  <input class="form-control" id="init-received" type="date" value="${today}" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="init-expiry">Expiry Date <span class="required">*</span></label>
                  <input class="form-control" id="init-expiry" type="date" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="init-price">Purchase Price (₹/unit)</label>
                  <input class="form-control" id="init-price" type="number" min="0" step="any" value="0" placeholder="e.g., 60" />
                </div>
                <div class="form-group full">
                  <label class="form-label" for="init-supplier">Supplier (Optional)</label>
                  <input class="form-control" id="init-supplier" type="text" placeholder="e.g., FreshFarm Co." />
                </div>
              </div>
            `
                : ""
            }
          </div>

          <div class="form-error" id="item-form-error" style="margin-top:10px;"></div>

          <div class="form-actions">
            <button type="button" class="btn btn-secondary" id="item-cancel-btn">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? "Save Changes" : "Create Food Item"}</button>
          </div>
        </form>
      `,
    });

    const includeBatchEl = document.getElementById("include-initial-batch");
    const batchFieldsEl = document.getElementById("initial-batch-fields");
    if (includeBatchEl && batchFieldsEl) {
      includeBatchEl.addEventListener("change", () => {
        batchFieldsEl.style.display = includeBatchEl.checked ? "grid" : "none";
      });
    }

    document.getElementById("item-cancel-btn").addEventListener("click", () => this.close());
    document.getElementById("item-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("item-form-error");
      errEl.textContent = "";

      const name = document.getElementById("item-name").value.trim();
      const category = document.getElementById("item-category").value;
      const unit = document.getElementById("item-unit").value;
      const storageLocation = document.getElementById("item-location").value;
      const minStock = Number(document.getElementById("item-min-stock").value);

      if (!name) {
        errEl.textContent = "Please enter a food item name.";
        return;
      }
      if (Number.isNaN(minStock) || minStock < 0) {
        errEl.textContent = "Minimum stock level must be 0 or greater.";
        return;
      }

      try {
        if (isEdit) {
          await apiClient.updateItem(existingItem.id, {
            name,
            category,
            unit,
            minStock,
            storageLocation,
          });
          this.showToast(`Updated "${name}".`);
        } else {
          let initialBatch = null;
          if (includeBatchEl && includeBatchEl.checked) {
            const qty = Number(document.getElementById("init-qty").value);
            const receivedDate = document.getElementById("init-received").value;
            const expiryDate = document.getElementById("init-expiry").value;
            const purchasePrice = Number(document.getElementById("init-price").value || 0);
            const supplier = document.getElementById("init-supplier").value.trim();
            if (Number.isNaN(qty) || qty <= 0) {
              errEl.textContent = "Initial quantity must be greater than zero.";
              return;
            }
            if (Number.isNaN(purchasePrice) || purchasePrice < 0) {
              errEl.textContent = "Purchase price cannot be negative.";
              return;
            }
            if (!receivedDate || !expiryDate) {
              errEl.textContent = "Please select both received date and expiry date.";
              return;
            }
            initialBatch = { quantityReceived: qty, receivedDate, expiryDate, purchasePrice, supplier };
          }
          await apiClient.createItem({
            name,
            category,
            unit,
            minStock,
            storageLocation,
            initialBatch,
          });
          this.showToast(`Added "${name}" to inventory.`);
        }
        this.close();
        await this.onDataChanged();
      } catch (err) {
        errEl.textContent = err.message || "Could not save food item.";
      }
    });
  }

  async openAddBatchForm(preselectedItemId = null) {
    let items;
    try {
      items = await apiClient.getItems();
    } catch (err) {
      this.showToast(err.message || "Could not load items.", "error");
      return;
    }

    if (items.length === 0) {
      this.showToast("Create a food item first before adding a batch.", "error");
      return;
    }

    const today = getTodayISO();
    const itemOptions = items
      .map(
        (i) =>
          `<option value="${escapeHtml(i.id)}" ${
            preselectedItemId === i.id ? "selected" : ""
          }>${escapeHtml(i.name)} (${escapeHtml(i.unit)})</option>`
      )
      .join("");

    this.open({
      title: "Add New Batch",
      html: `
        <form id="batch-form" novalidate>
          <div class="form-grid">
            <div class="form-group full">
              <label class="form-label" for="batch-item">Food Item <span class="required">*</span></label>
              <select class="form-control" id="batch-item">${itemOptions}</select>
            </div>
            <div class="form-group">
              <label class="form-label" for="batch-qty">Quantity Received <span class="required">*</span></label>
              <input class="form-control" id="batch-qty" type="number" min="0.01" step="any" required placeholder="e.g., 5" />
            </div>
            <div class="form-group">
              <label class="form-label" for="batch-received">Purchase / Received Date <span class="required">*</span></label>
              <input class="form-control" id="batch-received" type="date" required value="${today}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="batch-expiry">Expiry Date <span class="required">*</span></label>
              <input class="form-control" id="batch-expiry" type="date" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="batch-price">Purchase Price (₹/unit)</label>
              <input class="form-control" id="batch-price" type="number" min="0" step="any" value="0" placeholder="e.g., 60" />
            </div>
            <div class="form-group full">
              <label class="form-label" for="batch-supplier">Supplier (Optional)</label>
              <input class="form-control" id="batch-supplier" type="text" placeholder="e.g., GrainMart" />
              <span class="form-hint">Different expiry dates, prices, and suppliers are tracked per batch (FEFO).</span>
            </div>
          </div>
          <div class="form-error" id="batch-form-error" style="margin-top:10px;"></div>
          <div class="form-actions">
            <button type="button" class="btn btn-secondary" id="batch-cancel-btn">Cancel</button>
            <button type="submit" class="btn btn-primary">Add Batch</button>
          </div>
        </form>
      `,
    });

    document.getElementById("batch-cancel-btn").addEventListener("click", () => this.close());
    document.getElementById("batch-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("batch-form-error");
      errEl.textContent = "";

      const itemId = document.getElementById("batch-item").value;
      const quantityReceived = Number(document.getElementById("batch-qty").value);
      const receivedDate = document.getElementById("batch-received").value;
      const expiryDate = document.getElementById("batch-expiry").value;
      const purchasePrice = Number(document.getElementById("batch-price").value || 0);
      const supplier = document.getElementById("batch-supplier").value.trim();

      if (Number.isNaN(quantityReceived) || quantityReceived <= 0) {
        errEl.textContent = "Quantity received must be greater than zero.";
        return;
      }
      if (Number.isNaN(purchasePrice) || purchasePrice < 0) {
        errEl.textContent = "Purchase price cannot be negative.";
        return;
      }
      if (!receivedDate || !expiryDate) {
        errEl.textContent = "Please provide both received date and expiry date.";
        return;
      }

      try {
        const created = await apiClient.createBatch({
          itemId,
          quantityReceived,
          receivedDate,
          expiryDate,
          purchasePrice,
          supplier,
        });
        this.showToast(`Batch ${created.id} added.`);
        this.close();
        await this.onDataChanged();
      } catch (err) {
        errEl.textContent = err.message || "Could not add batch.";
      }
    });
  }

  openEditBatchForm(batch, unit) {
    this.open({
      title: `Edit Batch ${batch.id}`,
      html: `
        <form id="edit-batch-form" novalidate>
          <div class="form-grid">
            <div class="form-group full">
              <label class="form-label" for="eb-remaining">Remaining Quantity (${escapeHtml(unit)}) <span class="required">*</span></label>
              <input class="form-control" id="eb-remaining" type="number" min="0" step="any" required value="${batch.remainingQuantity}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="eb-received">Received Date <span class="required">*</span></label>
              <input class="form-control" id="eb-received" type="date" required value="${escapeHtml(batch.receivedDate)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="eb-expiry">Expiry Date <span class="required">*</span></label>
              <input class="form-control" id="eb-expiry" type="date" required value="${escapeHtml(batch.expiryDate)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="eb-price">Purchase Price (₹/unit)</label>
              <input class="form-control" id="eb-price" type="number" min="0" step="any" value="${Number(batch.purchasePrice || 0)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="eb-supplier">Supplier</label>
              <input class="form-control" id="eb-supplier" type="text" value="${escapeHtml(batch.supplier || "")}" />
            </div>
          </div>
          <div class="form-error" id="eb-error" style="margin-top:10px;"></div>
          <div class="form-actions">
            <button type="button" class="btn btn-secondary" id="eb-cancel-btn">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Batch</button>
          </div>
        </form>
      `,
    });

    document.getElementById("eb-cancel-btn").addEventListener("click", () => this.close());
    document.getElementById("edit-batch-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("eb-error");
      errEl.textContent = "";

      const remainingQuantity = Number(document.getElementById("eb-remaining").value);
      const receivedDate = document.getElementById("eb-received").value;
      const expiryDate = document.getElementById("eb-expiry").value;
      const purchasePrice = Number(document.getElementById("eb-price").value || 0);
      const supplier = document.getElementById("eb-supplier").value.trim();

      if (Number.isNaN(remainingQuantity) || remainingQuantity < 0) {
        errEl.textContent = "Remaining quantity cannot be negative.";
        return;
      }
      if (Number.isNaN(purchasePrice) || purchasePrice < 0) {
        errEl.textContent = "Purchase price cannot be negative.";
        return;
      }

      try {
        await apiClient.updateBatch(batch.id, {
          remainingQuantity,
          receivedDate,
          expiryDate,
          purchasePrice,
          supplier,
        });
        this.showToast(`Batch ${batch.id} updated.`);
        this.close();
        await this.onDataChanged();
      } catch (err) {
        errEl.textContent = err.message || "Could not update batch.";
      }
    });
  }

  async openItemDetails(itemId) {
    let items;
    try {
      items = await apiClient.getItems();
    } catch (err) {
      this.showToast(err.message || "Could not load item details.", "error");
      return;
    }

    const item = items.find((i) => i.id === itemId);
    if (!item) {
      this.showToast("Item not found.", "error");
      return;
    }

    const batchesHtml =
      item.batches.length === 0
        ? `<div class="empty-state"><p>No batches recorded for this item yet.</p></div>`
        : `
          <div class="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Batch ID</th>
                  <th>Received / Rem.</th>
                  <th>Price &amp; Supplier</th>
                  <th>Expiry Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${item.batches
                  .map(
                    (b) => `
                    <tr>
                      <td class="cell-strong">${escapeHtml(b.id)}</td>
                      <td>
                        <div class="cell-strong">${formatQty(b.remainingQuantity)} / ${formatQty(b.quantityReceived)} ${escapeHtml(item.unit)}</div>
                        <div class="cell-muted">Rec: ${formatDateDisplay(b.receivedDate)}</div>
                      </td>
                      <td>
                        <div>₹${formatQty(b.purchasePrice || 0)} / ${escapeHtml(item.unit)}</div>
                        <div class="cell-muted">${escapeHtml(b.supplier || "—")}</div>
                      </td>
                      <td>
                        <div>${formatDateDisplay(b.expiryDate)}</div>
                        <div class="cell-muted">${formatRelativeDays(b.expiryStatus.daysLeft)}</div>
                      </td>
                      <td><span class="badge ${b.expiryStatus.badgeClass}">${escapeHtml(b.expiryStatus.label)}</span></td>
                      <td>
                        <div class="table-actions">
                          ${
                            Number(b.remainingQuantity) > 0
                              ? `<button type="button" class="btn btn-secondary btn-sm detail-use-btn" data-batch-id="${escapeHtml(b.id)}">Use</button>`
                              : `<span class="cell-muted">Depleted</span>`
                          }
                          <button type="button" class="btn btn-ghost btn-sm detail-edit-batch-btn" data-batch-id="${escapeHtml(b.id)}" title="Edit batch">
                            <i data-lucide="pencil"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        `;

    this.open({
      title: `${item.name} — Item & Batch Details`,
      large: true,
      html: `
        <div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center;margin-bottom:16px;padding:12px 14px;background:var(--bg-subtle);border:1px solid var(--border-color);border-radius:8px;">
          <div style="display:flex;flex-wrap:wrap;gap:18px;">
            <div><div class="cell-muted">Category</div><div class="cell-strong">${escapeHtml(item.category)}</div></div>
            <div><div class="cell-muted">Location</div><div class="cell-strong">${escapeHtml(item.storageLocation || "Main Pantry")}</div></div>
            <div><div class="cell-muted">Available</div><div class="cell-strong">${formatQty(item.totalAvailable)} ${escapeHtml(item.unit)}</div></div>
            <div><div class="cell-muted">Min Stock</div><div class="cell-strong">${formatQty(item.minStock)} ${escapeHtml(item.unit)}</div></div>
            <div><div class="cell-muted">Status</div><div><span class="badge ${item.stockStatus.badgeClass}">${escapeHtml(item.stockStatus.label)}</span></div></div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="detail-add-batch-btn">
            <i data-lucide="plus"></i>
            <span>Add Batch</span>
          </button>
        </div>

        <div style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:13.5px;">Batches (Sorted FEFO — Earliest Expiry First)</strong>
        </div>
        ${batchesHtml}
      `,
    });

    document.getElementById("detail-add-batch-btn").addEventListener("click", () => {
      this.openAddBatchForm(item.id);
    });

    this.bodyEl.querySelectorAll(".detail-use-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.openRecordUsageForm({ itemId: item.id, batchId: btn.dataset.batchId });
      });
    });

    this.bodyEl.querySelectorAll(".detail-edit-batch-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const batch = item.batches.find((b) => b.id === btn.dataset.batchId);
        if (batch) this.openEditBatchForm(batch, item.unit);
      });
    });
  }

  async openRecordUsageForm(prefill = {}) {
    let items;
    try {
      items = await apiClient.getItems();
    } catch (err) {
      this.showToast(err.message || "Could not load items.", "error");
      return;
    }

    const itemsWithStock = items.filter((i) => i.activeBatches.length > 0);

    if (itemsWithStock.length === 0) {
      this.showToast("No active batches with remaining stock available.", "error");
      return;
    }

    const selectedItemId =
      prefill.itemId && itemsWithStock.some((i) => i.id === prefill.itemId)
        ? prefill.itemId
        : itemsWithStock[0].id;

    const today = getTodayISO();

    const itemOptions = itemsWithStock
      .map(
        (i) =>
          `<option value="${escapeHtml(i.id)}" ${
            i.id === selectedItemId ? "selected" : ""
          }>${escapeHtml(i.name)} (${formatQty(i.totalAvailable)} ${escapeHtml(i.unit)} available)</option>`
      )
      .join("");

    const reasonOptions = WASTE_REASONS.map(
      (r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`
    ).join("");

    this.open({
      title: "Record Usage or Waste",
      html: `
        <form id="usage-form" novalidate>
          <div class="form-grid">
            <div class="form-group full">
              <label class="form-label" for="usage-item">Food Item <span class="required">*</span></label>
              <select class="form-control" id="usage-item">${itemOptions}</select>
            </div>

            <div class="form-group full">
              <label class="form-label" for="usage-batch">Specific Batch (FEFO order) <span class="required">*</span></label>
              <select class="form-control" id="usage-batch"></select>
              <span class="form-hint" id="usage-batch-hint"></span>
            </div>

            <div class="form-group">
              <label class="form-label" for="usage-type">Transaction Type <span class="required">*</span></label>
              <select class="form-control" id="usage-type">
                <option value="Consumed">Consumed</option>
                <option value="Discarded">Discarded</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label" for="usage-qty">Quantity <span class="required">*</span></label>
              <input class="form-control" id="usage-qty" type="number" min="0.01" step="any" required placeholder="e.g., 1.5" />
            </div>

            <div class="form-group">
              <label class="form-label" for="usage-date">Usage Date <span class="required">*</span></label>
              <input class="form-control" id="usage-date" type="date" required value="${today}" />
            </div>

            <div class="form-group" id="usage-reason-group">
              <label class="form-label" for="usage-reason">Reason</label>
              <select class="form-control" id="usage-reason">
                <option value="Kitchen Prep">Kitchen Prep</option>
                <option value="Counter / Sales">Counter / Sales</option>
                ${reasonOptions}
              </select>
            </div>

            <div class="form-group full">
              <label class="form-label" for="usage-notes">Optional Notes</label>
              <input class="form-control" id="usage-notes" type="text" placeholder="e.g., Lunch service prep, or bruised items" />
            </div>
          </div>

          <div class="form-error" id="usage-form-error" style="margin-top:10px;"></div>

          <div class="form-actions">
            <button type="button" class="btn btn-secondary" id="usage-cancel-btn">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Record</button>
          </div>
        </form>
      `,
    });

    const itemSelect = document.getElementById("usage-item");
    const batchSelect = document.getElementById("usage-batch");
    const batchHint = document.getElementById("usage-batch-hint");
    const typeSelect = document.getElementById("usage-type");
    const reasonSelect = document.getElementById("usage-reason");

    const populateBatches = (itemId, targetBatchId = null) => {
      const item = itemsWithStock.find((i) => i.id === itemId);
      if (!item) return;
      batchSelect.innerHTML = item.activeBatches
        .map(
          (b) =>
            `<option value="${escapeHtml(b.id)}" ${
              targetBatchId === b.id ? "selected" : ""
            }>${escapeHtml(b.id)} — ${formatQty(b.remainingQuantity)} ${escapeHtml(item.unit)} left (Exp: ${formatDateDisplay(b.expiryDate)})</option>`
        )
        .join("");
      updateBatchHint();
    };

    const updateBatchHint = () => {
      const item = itemsWithStock.find((i) => i.id === itemSelect.value);
      const batch = item?.activeBatches.find((b) => b.id === batchSelect.value);
      if (batch && item) {
        batchHint.textContent = `Maximum allowed: ${formatQty(batch.remainingQuantity)} ${item.unit} • Status: ${batch.expiryStatus.label}`;
      } else {
        batchHint.textContent = "";
      }
    };

    typeSelect.addEventListener("change", () => {
      if (typeSelect.value === "Discarded") {
        reasonSelect.value = "Past Expiry Date";
      } else {
        reasonSelect.value = "Kitchen Prep";
      }
    });

    populateBatches(selectedItemId, prefill.batchId || null);

    itemSelect.addEventListener("change", () => populateBatches(itemSelect.value));
    batchSelect.addEventListener("change", updateBatchHint);
    document.getElementById("usage-cancel-btn").addEventListener("click", () => this.close());

    document.getElementById("usage-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("usage-form-error");
      errEl.textContent = "";

      const itemId = itemSelect.value;
      const batchId = batchSelect.value;
      const type = typeSelect.value;
      const quantity = Number(document.getElementById("usage-qty").value);
      const date = document.getElementById("usage-date").value;
      const reason = reasonSelect.value;
      const notes = document.getElementById("usage-notes").value;

      const item = itemsWithStock.find((i) => i.id === itemId);
      const batch = item?.activeBatches.find((b) => b.id === batchId);

      if (Number.isNaN(quantity) || quantity <= 0) {
        errEl.textContent = "Quantity must be greater than zero.";
        return;
      }
      if (!batch || quantity > Number(batch.remainingQuantity)) {
        errEl.textContent = `Quantity cannot exceed the selected batch's remaining quantity (${batch ? formatQty(batch.remainingQuantity) : 0}).`;
        return;
      }
      if (!date) {
        errEl.textContent = "Please select a date.";
        return;
      }

      try {
        await apiClient.recordUsage({ itemId, batchId, type, quantity, date, reason, notes });
        this.showToast(`Recorded ${formatQty(quantity)} ${item.unit} (${type}) from ${batchId}.`);
        this.close();
        await this.onDataChanged();
      } catch (err) {
        errEl.textContent = err.message || "Could not record usage.";
      }
    });
  }
}
