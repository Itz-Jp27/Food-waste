/**
 * FoodWise Modal Dialogs
 * Handles Add/Edit Food Item, Add/Edit Batch, Item Details (FEFO), Record Usage, and Confirmations.
 */

import { apiClient } from "../api/apiClient.js";
import { CATEGORIES, UNITS } from "../utils/domainUtils.js";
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
        <p style="margin:0 0 18px;color:#374151;">${escapeHtml(message)}</p>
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

            <div class="form-group full">
              <label class="form-label" for="item-min-stock">Minimum Stock Level <span class="required">*</span></label>
              <input class="form-control" id="item-min-stock" type="number" min="0" step="any" required value="${existingItem ? existingItem.minStock : 5}" />
              <span class="form-hint">Low-stock alerts are calculated across all remaining batch quantities.</span>
            </div>

            ${
              !isEdit
                ? `
              <div class="form-group full" style="padding-top:6px;border-top:1px solid #e2e8f0;">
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
                  <label class="form-label" for="init-received">Received Date <span class="required">*</span></label>
                  <input class="form-control" id="init-received" type="date" value="${today}" />
                </div>
                <div class="form-group full">
                  <label class="form-label" for="init-expiry">Expiry Date <span class="required">*</span></label>
                  <input class="form-control" id="init-expiry" type="date" />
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
          await apiClient.updateItem(existingItem.id, { name, category, unit, minStock });
          this.showToast(`Updated "${name}".`);
        } else {
          let initialBatch = null;
          if (includeBatchEl && includeBatchEl.checked) {
            const qty = Number(document.getElementById("init-qty").value);
            const receivedDate = document.getElementById("init-received").value;
            const expiryDate = document.getElementById("init-expiry").value;
            if (Number.isNaN(qty) || qty <= 0) {
              errEl.textContent = "Initial quantity must be greater than zero.";
              return;
            }
            if (!receivedDate || !expiryDate) {
              errEl.textContent = "Please select both received date and expiry date.";
              return;
            }
            initialBatch = { quantityReceived: qty, receivedDate, expiryDate };
          }
          await apiClient.createItem({ name, category, unit, minStock, initialBatch });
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
              <label class="form-label" for="batch-received">Received Date <span class="required">*</span></label>
              <input class="form-control" id="batch-received" type="date" required value="${today}" />
            </div>
            <div class="form-group full">
              <label class="form-label" for="batch-expiry">Expiry Date <span class="required">*</span></label>
              <input class="form-control" id="batch-expiry" type="date" required />
              <span class="form-hint">Different expiry dates are always tracked as separate batches (FEFO).</span>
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

      if (Number.isNaN(quantityReceived) || quantityReceived <= 0) {
        errEl.textContent = "Quantity received must be greater than zero.";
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

      if (Number.isNaN(remainingQuantity) || remainingQuantity < 0) {
        errEl.textContent = "Remaining quantity cannot be negative.";
        return;
      }

      try {
        await apiClient.updateBatch(batch.id, {
          remainingQuantity,
          receivedDate,
          expiryDate,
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
                  <th>Received Qty</th>
                  <th>Remaining</th>
                  <th>Received Date</th>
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
                      <td>${formatQty(b.quantityReceived)} ${escapeHtml(item.unit)}</td>
                      <td class="cell-strong">${formatQty(b.remainingQuantity)} ${escapeHtml(item.unit)}</td>
                      <td>${formatDateDisplay(b.receivedDate)}</td>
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
        <div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center;margin-bottom:16px;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
          <div style="display:flex;flex-wrap:wrap;gap:18px;">
            <div><div class="cell-muted">Category</div><div class="cell-strong">${escapeHtml(item.category)}</div></div>
            <div><div class="cell-muted">Available</div><div class="cell-strong">${formatQty(item.totalAvailable)} ${escapeHtml(item.unit)}</div></div>
            <div><div class="cell-muted">Minimum Stock</div><div class="cell-strong">${formatQty(item.minStock)} ${escapeHtml(item.unit)}</div></div>
            <div><div class="cell-muted">Stock Status</div><div><span class="badge ${item.stockStatus.badgeClass}">${escapeHtml(item.stockStatus.label)}</span></div></div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="detail-add-batch-btn">
            <i data-lucide="plus"></i>
            <span>Add Batch</span>
          </button>
        </div>

        <div style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:13.5px;color:#111827;">Batches (Sorted FEFO — Earliest Expiry First)</strong>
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

            <div class="form-group full">
              <label class="form-label" for="usage-date">Date <span class="required">*</span></label>
              <input class="form-control" id="usage-date" type="date" required value="${today}" />
            </div>

            <div class="form-group full">
              <label class="form-label" for="usage-notes">Optional Notes</label>
              <input class="form-control" id="usage-notes" type="text" placeholder="e.g., Lunch service prep, or spoiled produce" />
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
      const type = document.getElementById("usage-type").value;
      const quantity = Number(document.getElementById("usage-qty").value);
      const date = document.getElementById("usage-date").value;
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
        await apiClient.recordUsage({ itemId, batchId, type, quantity, date, notes });
        this.showToast(`Recorded ${formatQty(quantity)} ${item.unit} (${type}) from ${batchId}.`);
        this.close();
        await this.onDataChanged();
      } catch (err) {
        errEl.textContent = err.message || "Could not record usage.";
      }
    });
  }
}
