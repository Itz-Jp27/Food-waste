/**
 * FoodWise 2.0 — Smart Shopping List Page
 * Prevents duplicate purchases, supports edit/delete/mark-purchased, and suggests low-stock items.
 */

import { apiClient } from "../api/apiClient.js";
import { CATEGORIES, UNITS } from "../utils/domainUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

export async function renderShoppingPage(container, { modals, showToast, onDataChanged }) {
  const [shoppingList, items] = await Promise.all([
    apiClient.getShoppingList(),
    apiClient.getItems(),
  ]);

  const activeNames = new Set(
    shoppingList.filter((s) => !s.purchased).map((s) => s.name.toLowerCase())
  );

  const lowStockSuggestions = items.filter(
    (i) => (i.stockStatus.code === "low" || i.stockStatus.code === "out") && !activeNames.has(i.name.toLowerCase())
  );

  const catOptions = CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  const unitOptions = UNITS.map((u) => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`).join("");

  container.innerHTML = `
    <div class="page-enter">
      <!-- Low-stock replenishment suggestions -->
      ${
        lowStockSuggestions.length > 0
          ? `
            <section class="card" style="margin-bottom:20px;">
              <div class="card-header">
                <div>
                  <h2 class="card-title"><i data-lucide="sparkles"></i> Low-Stock Replenishment Suggestions (${lowStockSuggestions.length})</h2>
                  <p class="card-subtitle">Items currently below minimum stock that are not yet on your active list</p>
                </div>
              </div>
              <div class="card-body" style="display:flex;flex-wrap:wrap;gap:10px;">
                ${lowStockSuggestions
                  .map((i) => {
                    const suggestedQty = Math.max(1, Math.ceil(i.minStock - i.totalAvailable + 2));
                    return `
                      <div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border:1px solid var(--border-color);border-radius:8px;background:var(--bg-subtle);">
                        <div>
                          <div class="cell-strong">${escapeHtml(i.name)}</div>
                          <div class="cell-muted">Have ${formatQty(i.totalAvailable)} / Min ${formatQty(i.minStock)} ${escapeHtml(i.unit)}</div>
                        </div>
                        <button
                          type="button"
                          class="btn btn-primary btn-sm shop-suggest-btn"
                          data-name="${escapeHtml(i.name)}"
                          data-qty="${suggestedQty}"
                          data-unit="${escapeHtml(i.unit)}"
                          data-cat="${escapeHtml(i.category)}"
                        >
                          + Add ${suggestedQty} ${escapeHtml(i.unit)}
                        </button>
                      </div>
                    `;
                  })
                  .join("")}
              </div>
            </section>
          `
          : ""
      }

      <div class="grid-2">
        <!-- Add Grocery Item -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="plus"></i> Add Grocery Item</h2>
              <p class="card-subtitle">Duplicate active items are automatically prevented</p>
            </div>
          </div>
          <div class="card-body">
            <form id="shopping-add-form" novalidate>
              <div class="form-grid">
                <div class="form-group full">
                  <label class="form-label" for="shop-name">Item Name <span class="required">*</span></label>
                  <input class="form-control" id="shop-name" type="text" required placeholder="e.g., Milk, Onions, Bread" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="shop-qty">Quantity <span class="required">*</span></label>
                  <input class="form-control" id="shop-qty" type="number" min="0.01" step="any" required placeholder="5" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="shop-unit">Unit</label>
                  <select class="form-control" id="shop-unit">${unitOptions}</select>
                </div>
                <div class="form-group full">
                  <label class="form-label" for="shop-cat">Category</label>
                  <select class="form-control" id="shop-cat">${catOptions}</select>
                </div>
                <div class="form-group full">
                  <label class="form-label" for="shop-notes">Notes</label>
                  <input class="form-control" id="shop-notes" type="text" placeholder="Optional brand or supplier note" />
                </div>
              </div>
              <div class="form-error" id="shop-error" style="margin-top:8px;"></div>
              <div class="form-actions">
                <button type="submit" class="btn btn-primary">Add to Shopping List</button>
              </div>
            </form>
          </div>
        </section>

        <!-- Shopping List Table -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="shopping-cart"></i> Shopping List (${shoppingList.length})</h2>
              <p class="card-subtitle">Check off items as they are purchased</p>
            </div>
          </div>
          <div class="card-body" style="padding:0;">
            ${
              shoppingList.length === 0
                ? `<div class="empty-state"><p>Your shopping list is empty.</p></div>`
                : `
                  <div class="table-responsive" style="border:none;border-radius:0;">
                    <table>
                      <thead>
                        <tr>
                          <th>Done</th>
                          <th>Item</th>
                          <th>Qty</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${shoppingList
                          .map(
                            (s) => `
                            <tr style="${s.purchased ? "opacity:0.6;" : ""}">
                              <td>
                                <input type="checkbox" class="shop-toggle-chk" data-id="${escapeHtml(s.id)}" ${s.purchased ? "checked" : ""} aria-label="Mark ${escapeHtml(s.name)} as purchased" />
                              </td>
                              <td>
                                <div class="cell-strong" style="${s.purchased ? "text-decoration:line-through;" : ""}">${escapeHtml(s.name)}</div>
                                <div class="cell-muted">${escapeHtml(s.category)}${s.notes ? ` • ${escapeHtml(s.notes)}` : ""}</div>
                              </td>
                              <td class="cell-strong">${formatQty(s.quantity)} ${escapeHtml(s.unit)}</td>
                              <td>
                                <div class="table-actions">
                                  <button type="button" class="btn btn-ghost btn-sm shop-edit-btn" data-id="${escapeHtml(s.id)}" title="Edit">
                                    <i data-lucide="pencil"></i>
                                  </button>
                                  <button type="button" class="btn btn-ghost btn-sm shop-del-btn" data-id="${escapeHtml(s.id)}" title="Delete">
                                    <i data-lucide="trash-2"></i>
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
                `
            }
          </div>
        </section>
      </div>
    </div>
  `;

  document.getElementById("shopping-add-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("shop-error");
    errEl.textContent = "";

    const name = document.getElementById("shop-name").value.trim();
    const quantity = Number(document.getElementById("shop-qty").value);
    const unit = document.getElementById("shop-unit").value;
    const category = document.getElementById("shop-cat").value;
    const notes = document.getElementById("shop-notes").value;

    if (!name) {
      errEl.textContent = "Item name is required.";
      return;
    }
    if (Number.isNaN(quantity) || quantity <= 0) {
      errEl.textContent = "Quantity must be greater than zero.";
      return;
    }

    try {
      await apiClient.createShoppingItem({ name, quantity, unit, category, notes });
      showToast(`Added "${name}" to shopping list.`);
      await onDataChanged();
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  container.querySelectorAll(".shop-suggest-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await apiClient.createShoppingItem({
          name: btn.dataset.name,
          quantity: Number(btn.dataset.qty),
          unit: btn.dataset.unit,
          category: btn.dataset.cat,
          notes: "Low-stock replenishment",
        });
        showToast(`Added "${btn.dataset.name}" to shopping list.`);
        await onDataChanged();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  container.querySelectorAll(".shop-toggle-chk").forEach((chk) => {
    chk.addEventListener("change", async () => {
      try {
        await apiClient.updateShoppingItem(chk.dataset.id, { purchased: chk.checked });
        showToast(chk.checked ? "Marked as purchased." : "Marked as pending.");
        await onDataChanged();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  container.querySelectorAll(".shop-edit-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = shoppingList.find((s) => s.id === btn.dataset.id);
      if (!item) return;
      modals.open({
        title: `Edit Shopping Item: ${item.name}`,
        html: `
          <form id="shop-edit-form" novalidate>
            <div class="form-grid">
              <div class="form-group full">
                <label class="form-label" for="se-name">Item Name</label>
                <input class="form-control" id="se-name" type="text" value="${escapeHtml(item.name)}" required />
              </div>
              <div class="form-group">
                <label class="form-label" for="se-qty">Quantity</label>
                <input class="form-control" id="se-qty" type="number" min="0.01" step="any" value="${item.quantity}" required />
              </div>
              <div class="form-group">
                <label class="form-label" for="se-notes">Notes</label>
                <input class="form-control" id="se-notes" type="text" value="${escapeHtml(item.notes || "")}" />
              </div>
            </div>
            <div class="form-actions">
              <button type="button" class="btn btn-secondary" id="se-cancel">Cancel</button>
              <button type="submit" class="btn btn-primary">Save</button>
            </div>
          </form>
        `,
      });
      document.getElementById("se-cancel").addEventListener("click", () => modals.close());
      document.getElementById("shop-edit-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await apiClient.updateShoppingItem(item.id, {
            name: document.getElementById("se-name").value.trim(),
            quantity: Number(document.getElementById("se-qty").value),
            notes: document.getElementById("se-notes").value.trim(),
          });
          modals.close();
          showToast("Shopping item updated.");
          await onDataChanged();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  });

  container.querySelectorAll(".shop-del-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      modals.openConfirm({
        title: "Delete Shopping Item",
        message: "Remove this item from your shopping list?",
        confirmLabel: "Delete",
        onConfirm: async () => {
          await apiClient.deleteShoppingItem(btn.dataset.id);
          showToast("Removed from shopping list.");
          await onDataChanged();
        },
      });
    });
  });
}
