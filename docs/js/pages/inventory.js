/**
 * FoodWise 2.0 Inventory Page
 * Includes Search, Category Filter, Expiry Filter, Sorting, Storage Location, and CSV Export.
 */

import { apiClient } from "../api/apiClient.js";
import { CATEGORIES } from "../utils/domainUtils.js";
import { formatDateDisplay, formatRelativeDays } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

let currentSearch = "";
let currentCategory = "all";
let currentExpiryFilter = "all";
let currentSort = "name-asc";

function exportInventoryCsv(items) {
  const headers = [
    "Item ID",
    "Food Name",
    "Category",
    "Storage Location",
    "Available Qty",
    "Unit",
    "Min Stock",
    "Active Batches",
    "Earliest Expiry",
    "Stock Status",
  ];
  const rows = items.map((i) => [
    i.id,
    i.name,
    i.category,
    i.storageLocation || "Main Pantry",
    i.totalAvailable,
    i.unit,
    i.minStock,
    i.batchCount,
    i.earliestExpiry ? formatDateDisplay(i.earliestExpiry) : "None",
    i.stockStatus.label,
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "foodwise-inventory.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export async function renderInventoryPage(container, { modals, showToast, onDataChanged, refreshIcons }) {
  const items = await apiClient.getItems();

  const categoryOptions = CATEGORIES.map(
    (c) => `<option value="${escapeHtml(c)}" ${currentCategory === c ? "selected" : ""}>${escapeHtml(c)}</option>`
  ).join("");

  container.innerHTML = `
    <div class="card page-enter">
      <div class="card-header">
        <div>
          <h2 class="card-title"><i data-lucide="package"></i> Food Inventory</h2>
          <p class="card-subtitle">Manage food items, storage locations, FEFO batches, and stock levels</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="inv-export-csv-btn">
            <i data-lucide="download"></i>
            <span>Export CSV</span>
          </button>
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
                placeholder="Search food item or location..."
                value="${escapeHtml(currentSearch)}"
              />
            </div>
            <select class="form-control" id="inv-category-filter" style="width:auto;min-width:165px;">
              <option value="all" ${currentCategory === "all" ? "selected" : ""}>All Categories</option>
              ${categoryOptions}
            </select>
            <select class="form-control" id="inv-expiry-filter" style="width:auto;min-width:165px;">
              <option value="all" ${currentExpiryFilter === "all" ? "selected" : ""}>All Expiry States</option>
              <option value="attention" ${currentExpiryFilter === "attention" ? "selected" : ""}>Expiring / Expired</option>
              <option value="low" ${currentExpiryFilter === "low" ? "selected" : ""}>Low / Out of Stock</option>
              <option value="normal" ${currentExpiryFilter === "normal" ? "selected" : ""}>Normal Only</option>
            </select>
            <select class="form-control" id="inv-sort-select" style="width:auto;min-width:165px;">
              <option value="name-asc" ${currentSort === "name-asc" ? "selected" : ""}>Sort: Name (A-Z)</option>
              <option value="qty-desc" ${currentSort === "qty-desc" ? "selected" : ""}>Sort: Qty (High-Low)</option>
              <option value="qty-asc" ${currentSort === "qty-asc" ? "selected" : ""}>Sort: Qty (Low-High)</option>
              <option value="expiry-asc" ${currentSort === "expiry-asc" ? "selected" : ""}>Sort: Earliest Expiry</option>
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
  const expiryFilter = document.getElementById("inv-expiry-filter");
  const sortSelect = document.getElementById("inv-sort-select");
  const tableWrap = document.getElementById("inv-table-wrap");
  const countLabel = document.getElementById("inv-count-label");

  const getFiltered = () => {
    const query = currentSearch.trim().toLowerCase();
    const list = items.filter((item) => {
      const matchesName =
        !query ||
        item.name.toLowerCase().includes(query) ||
        (item.storageLocation || "").toLowerCase().includes(query);
      const matchesCategory = currentCategory === "all" || item.category === currentCategory;

      let matchesExpiry = true;
      const expCode = item.earliestExpiryStatus?.code;
      if (currentExpiryFilter === "attention") {
        matchesExpiry = expCode === "expired" || expCode === "today" || expCode === "soon";
      } else if (currentExpiryFilter === "low") {
        matchesExpiry = item.stockStatus.code === "low" || item.stockStatus.code === "out";
      } else if (currentExpiryFilter === "normal") {
        matchesExpiry = expCode === "normal";
      }
      return matchesName && matchesCategory && matchesExpiry;
    });

    list.sort((a, b) => {
      if (currentSort === "qty-desc") return b.totalAvailable - a.totalAvailable;
      if (currentSort === "qty-asc") return a.totalAvailable - b.totalAvailable;
      if (currentSort === "expiry-asc") {
        return (a.earliestExpiry || "9999-12-31").localeCompare(b.earliestExpiry || "9999-12-31");
      }
      return a.name.localeCompare(b.name);
    });
    return list;
  };

  const renderTable = () => {
    const filtered = getFiltered();
    countLabel.textContent = `Showing ${filtered.length} of ${items.length} items`;

    if (filtered.length === 0) {
      tableWrap.innerHTML = `
        <div class="empty-state">
          <i data-lucide="package-x"></i>
          <h3>No matching food items</h3>
          <p>${
            items.length === 0
              ? "Your inventory is currently empty. Add a food item to get started."
              : "Try adjusting your search query or filters."
          }</p>
          ${
            items.length === 0
              ? `<button type="button" class="btn btn-primary btn-sm" id="empty-add-item-btn">Add Food Item</button>`
              : ""
          }
        </div>
      `;
      document.getElementById("empty-add-item-btn")?.addEventListener("click", () => modals.openItemForm());
      refreshIcons();
      return;
    }

    tableWrap.innerHTML = `
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Food Item</th>
              <th>Category &amp; Location</th>
              <th>Available</th>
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
                    <div class="cell-muted">Min: ${formatQty(item.minStock)} ${escapeHtml(item.unit)}</div>
                  </td>
                  <td>
                    <div>${escapeHtml(item.category)}</div>
                    <div class="cell-muted">${escapeHtml(item.storageLocation || "Main Pantry")}</div>
                  </td>
                  <td class="cell-strong">${formatQty(item.totalAvailable)} ${escapeHtml(item.unit)}</td>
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

  searchInput.addEventListener("input", () => { currentSearch = searchInput.value; renderTable(); });
  categoryFilter.addEventListener("change", () => { currentCategory = categoryFilter.value; renderTable(); });
  expiryFilter.addEventListener("change", () => { currentExpiryFilter = expiryFilter.value; renderTable(); });
  sortSelect.addEventListener("change", () => { currentSort = sortSelect.value; renderTable(); });

  document.getElementById("inv-export-csv-btn").addEventListener("click", () => {
    exportInventoryCsv(getFiltered());
    showToast("Exported inventory CSV.");
  });
  document.getElementById("inv-add-item-btn").addEventListener("click", () => modals.openItemForm());
  document.getElementById("inv-add-batch-btn").addEventListener("click", () => modals.openAddBatchForm());

  renderTable();
}
