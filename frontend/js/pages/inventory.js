/**
 * FoodWise Inventory Page
 */

import { apiClient } from "../api/apiClient.js";
import { CATEGORIES } from "../utils/domainUtils.js";
import { formatDateDisplay, formatRelativeDays } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

let currentSearch = "";
let currentCategory = "all";

export async function renderInventoryPage(container, { modals, showToast, onDataChanged, refreshIcons }) {
  const items = await apiClient.getItems();

  const categoryOptions = CATEGORIES.map(
    (c) => `<option value="${escapeHtml(c)}" ${currentCategory === c ? "selected" : ""}>${escapeHtml(c)}</option>`
  ).join("");

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title"><i data-lucide="package"></i> Food Inventory</h2>
          <p class="card-subtitle">Manage food items, view FEFO batches, and monitor stock levels</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="inv-add-batch-btn">
            <i data-lucide="layers-plus"></i>
            <span>Add Batch</span>
          </button>
          <button type="button" class="btn btn-primary btn-sm" id="inv-add-item-btn">
            <i data-lucide="plus"></i>
            <span>Add Food Item</span>
          </button>
        </div>
      </div>

      <div class="card-body">
        <div class="table-toolbar">
          <div class="toolbar-filters">
            <div class="search-input-wrap">
              <i data-lucide="search"></i>
              <input
                type="search"
                class="form-control"
                id="inv-search-input"
                placeholder="Search food item by name..."
                value="${escapeHtml(currentSearch)}"
              />
            </div>
            <select class="form-control" id="inv-category-filter" style="width:auto;min-width:185px;">
              <option value="all" ${currentCategory === "all" ? "selected" : ""}>All Categories</option>
              ${categoryOptions}
            </select>
          </div>
          <div class="cell-muted" id="inv-count-label"></div>
        </div>

        <div id="inv-table-wrap"></div>
      </div>
    </div>
  `;

  const searchInput = document.getElementById("inv-search-input");
  const categoryFilter = document.getElementById("inv-category-filter");
  const tableWrap = document.getElementById("inv-table-wrap");
  const countLabel = document.getElementById("inv-count-label");

  const renderTable = () => {
    const query = currentSearch.trim().toLowerCase();
    const filtered = items.filter((item) => {
      const matchesName = !query || item.name.toLowerCase().includes(query);
      const matchesCategory = currentCategory === "all" || item.category === currentCategory;
      return matchesName && matchesCategory;
    });

    countLabel.textContent = `Showing ${filtered.length} of ${items.length} items`;

    if (filtered.length === 0) {
      tableWrap.innerHTML = `
        <div class="empty-state">
          <i data-lucide="package-x"></i>
          <h3>No matching food items</h3>
          <p>${
            items.length === 0
              ? "Your inventory is currently empty. Add a food item to get started."
              : "Try adjusting your search query or category filter."
          }</p>
          ${
            items.length === 0
              ? `<button type="button" class="btn btn-primary btn-sm" id="empty-add-item-btn">Add Food Item</button>`
              : ""
          }
        </div>
      `;
      const emptyBtn = document.getElementById("empty-add-item-btn");
      if (emptyBtn) emptyBtn.addEventListener("click", () => modals.openItemForm());
      refreshIcons();
      return;
    }

    tableWrap.innerHTML = `
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Food Item</th>
              <th>Category</th>
              <th>Available Qty</th>
              <th>Unit</th>
              <th>Batches</th>
              <th>Earliest Expiry</th>
              <th>Stock Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map(
                (item) => `
                <tr>
                  <td>
                    <div class="cell-strong">${escapeHtml(item.name)}</div>
                    <div class="cell-muted">Min stock: ${formatQty(item.minStock)} ${escapeHtml(item.unit)}</div>
                  </td>
                  <td>${escapeHtml(item.category)}</td>
                  <td class="cell-strong">${formatQty(item.totalAvailable)}</td>
                  <td>${escapeHtml(item.unit)}</td>
                  <td>${item.batchCount}</td>
                  <td>
                    ${
                      item.earliestExpiry
                        ? `
                          <div>${formatDateDisplay(item.earliestExpiry)}</div>
                          <div class="cell-muted">${formatRelativeDays(item.earliestExpiryStatus?.daysLeft)}</div>
                        `
                        : `<span class="cell-muted">No active batch</span>`
                    }
                  </td>
                  <td>
                    <span class="badge ${item.stockStatus.badgeClass}">${escapeHtml(item.stockStatus.label)}</span>
                  </td>
                  <td>
                    <div class="table-actions">
                      <button type="button" class="btn btn-secondary btn-sm inv-view-btn" data-id="${escapeHtml(item.id)}" title="View details &amp; batches">
                        Batches
                      </button>
                      <button type="button" class="btn btn-ghost btn-sm inv-add-batch-row-btn" data-id="${escapeHtml(item.id)}" title="Add batch to ${escapeHtml(item.name)}">
                        <i data-lucide="plus-square"></i>
                      </button>
                      <button type="button" class="btn btn-ghost btn-sm inv-edit-btn" data-id="${escapeHtml(item.id)}" title="Edit item">
                        <i data-lucide="pencil"></i>
                      </button>
                      <button type="button" class="btn btn-ghost btn-sm inv-delete-btn" data-id="${escapeHtml(item.id)}" title="Delete item">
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
    `;

    tableWrap.querySelectorAll(".inv-view-btn").forEach((btn) => {
      btn.addEventListener("click", () => modals.openItemDetails(btn.dataset.id));
    });

    tableWrap.querySelectorAll(".inv-add-batch-row-btn").forEach((btn) => {
      btn.addEventListener("click", () => modals.openAddBatchForm(btn.dataset.id));
    });

    tableWrap.querySelectorAll(".inv-edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = items.find((i) => i.id === btn.dataset.id);
        if (item) modals.openItemForm(item);
      });
    });

    tableWrap.querySelectorAll(".inv-delete-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = items.find((i) => i.id === btn.dataset.id);
        if (!item) return;
        modals.openConfirm({
          title: "Delete Food Item",
          message: `Delete "${item.name}" and all of its associated batches? This action cannot be undone.`,
          confirmLabel: "Delete Item",
          danger: true,
          onConfirm: async () => {
            await apiClient.deleteItem(item.id);
            showToast(`Deleted "${item.name}".`);
            await onDataChanged();
          },
        });
      });
    });

    refreshIcons();
  };

  searchInput.addEventListener("input", () => {
    currentSearch = searchInput.value;
    renderTable();
  });

  categoryFilter.addEventListener("change", () => {
    currentCategory = categoryFilter.value;
    renderTable();
  });

  document.getElementById("inv-add-item-btn").addEventListener("click", () => modals.openItemForm());
  document.getElementById("inv-add-batch-btn").addEventListener("click", () => modals.openAddBatchForm());

  renderTable();
}
