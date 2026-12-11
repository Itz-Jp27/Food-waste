/**
 * FoodWise 2.0 Demo Mode API (localStorage)
 * Mirrors the exact Flask REST API interface for offline / GitHub Pages use.
 */

import { offsetDateISO } from "../utils/dateUtils.js";
import { buildReconciledDemoSeed } from "./demoSeed.js";
import {
  enrichItems,
  sortBatchesFEFO,
  getExpiryStatus,
  computeDashboardData,
  computeReportsData,
  getRecipeEligibleIngredients,
  computeRestockPlan,
} from "../utils/domainUtils.js";

const DEMO_STORAGE_KEY = "foodwise_demo_data_v2";

function buildSeedData() {
  return buildReconciledDemoSeed();
}

function loadStore() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedData();
      saveStore(seed);
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items) || !Array.isArray(parsed.batches)) {
      const seed = buildSeedData();
      saveStore(seed);
      return seed;
    }
    // Safe additive defaults for existing v1 localStorage users
    if (!Array.isArray(parsed.donations)) parsed.donations = [];
    if (!Array.isArray(parsed.shoppingList)) parsed.shoppingList = [];
    if (!Array.isArray(parsed.restockHistory)) parsed.restockHistory = [];
    if (!parsed.counters) parsed.counters = { itemSeq: 50, batchSeq: 1100, usageSeq: 2100, donationSeq: 3100, shoppingSeq: 4100, restockSeq: 5100 };
    if (!parsed.counters.donationSeq) parsed.counters.donationSeq = 3100;
    if (!parsed.counters.shoppingSeq) parsed.counters.shoppingSeq = 4100;
    if (!parsed.counters.restockSeq) parsed.counters.restockSeq = 5100;
    return parsed;
  } catch {
    const seed = buildSeedData();
    saveStore(seed);
    return seed;
  }
}

function saveStore(data) {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(data));
}

export const mockApi = {
  async getSettings() {
    const store = loadStore();
    return store.settings || { expiryAlertDays: 3 };
  },

  async updateSettings(newSettings) {
    const store = loadStore();
    const days = Number(newSettings.expiryAlertDays);
    if (!Number.isInteger(days) || days < 1 || days > 60) {
      throw new Error("Alert days must be between 1 and 60.");
    }
    store.settings = { ...store.settings, expiryAlertDays: days };
    saveStore(store);
    return store.settings;
  },

  async resetDemoData() {
    const seed = buildSeedData();
    saveStore(seed);
    return { reset: true };
  },

  async exportBackup() {
    const store = loadStore();
    return {
      app: "FoodWise",
      version: "2.1",
      mode: "demo-localstorage",
      exportedAt: new Date().toISOString(),
      ...store,
    };
  },

  async restoreBackup(backupObj, strategy = "replace") {
    if (!backupObj || !Array.isArray(backupObj.items) || !Array.isArray(backupObj.batches)) {
      throw new Error("Invalid backup file format: items and batches arrays are required.");
    }
    if (strategy === "merge") {
      const current = loadStore();
      const mergeById = (arrA, arrB) => {
        const map = new Map(arrA.map((x) => [x.id, x]));
        for (const item of arrB || []) map.set(item.id, item);
        return Array.from(map.values());
      };
      const merged = {
        ...current,
        items: mergeById(current.items, backupObj.items),
        batches: mergeById(current.batches, backupObj.batches),
        usageHistory: mergeById(current.usageHistory, backupObj.usageHistory || []),
        donations: mergeById(current.donations || [], backupObj.donations || []),
        shoppingList: mergeById(current.shoppingList || [], backupObj.shoppingList || []),
        restockHistory: mergeById(current.restockHistory || [], backupObj.restockHistory || []),
      };
      saveStore(merged);
      return { restored: true, strategy: "merge" };
    }
    saveStore({
      items: backupObj.items || [],
      batches: backupObj.batches || [],
      usageHistory: backupObj.usageHistory || [],
      donations: backupObj.donations || [],
      shoppingList: backupObj.shoppingList || [],
      restockHistory: backupObj.restockHistory || [],
      settings: backupObj.settings || { expiryAlertDays: 3 },
      counters: backupObj.counters || { itemSeq: 100, batchSeq: 1200, usageSeq: 2200, donationSeq: 3200, shoppingSeq: 4200, restockSeq: 5200 },
    });
    return { restored: true, strategy: "replace" };
  },

  async clearAllData() {
    const empty = {
      items: [],
      batches: [],
      usageHistory: [],
      donations: [],
      shoppingList: [],
      settings: { expiryAlertDays: 3 },
      counters: { itemSeq: 1, batchSeq: 1001, usageSeq: 2001, donationSeq: 3001, shoppingSeq: 4001 },
    };
    saveStore(empty);
    return { cleared: true };
  },

  async getItems() {
    const store = loadStore();
    const alertDays = store.settings?.expiryAlertDays ?? 3;
    return enrichItems(store.items, store.batches, alertDays);
  },

  async createItem(payload) {
    const store = loadStore();
    const name = String(payload.name || "").trim();
    if (!name) throw new Error("Food name is required.");

    const minStock = Number(payload.minStock);
    if (Number.isNaN(minStock) || minStock < 0) {
      throw new Error("Minimum stock level must be 0 or greater.");
    }

    const itemId = `item-${store.counters.itemSeq++}`;
    const newItem = {
      id: itemId,
      name,
      category: payload.category || "Produce",
      unit: payload.unit || "kg",
      minStock,
      storageLocation: String(payload.storageLocation || "Main Pantry").trim(),
    };
    store.items.push(newItem);

    if (payload.initialBatch) {
      const qty = Number(payload.initialBatch.quantityReceived);
      const purchasePrice = Number(payload.initialBatch.purchasePrice || 0);
      if (Number.isNaN(qty) || qty <= 0) {
        throw new Error("Initial batch quantity must be greater than zero.");
      }
      if (Number.isNaN(purchasePrice) || purchasePrice < 0) {
        throw new Error("Purchase price cannot be negative.");
      }
      if (!payload.initialBatch.receivedDate || !payload.initialBatch.expiryDate) {
        throw new Error("Received date and expiry date are required for the initial batch.");
      }
      const batchId = `B-${store.counters.batchSeq++}`;
      store.batches.push({
        id: batchId,
        itemId,
        quantityReceived: qty,
        remainingQuantity: qty,
        receivedDate: payload.initialBatch.receivedDate,
        expiryDate: payload.initialBatch.expiryDate,
        purchasePrice,
        supplier: String(payload.initialBatch.supplier || "").trim(),
      });
    }

    saveStore(store);
    return newItem;
  },

  async updateItem(id, payload) {
    const store = loadStore();
    const idx = store.items.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error("Food item not found.");

    const name = String(payload.name || "").trim();
    if (!name) throw new Error("Food name is required.");
    const minStock = Number(payload.minStock);
    if (Number.isNaN(minStock) || minStock < 0) {
      throw new Error("Minimum stock level must be 0 or greater.");
    }

    store.items[idx] = {
      ...store.items[idx],
      name,
      category: payload.category || store.items[idx].category,
      unit: payload.unit || store.items[idx].unit,
      minStock,
      storageLocation: String(payload.storageLocation || store.items[idx].storageLocation || "Main Pantry").trim(),
    };
    saveStore(store);
    return store.items[idx];
  },

  async deleteItem(id) {
    const store = loadStore();
    if (!store.items.some((i) => i.id === id)) throw new Error("Food item not found.");
    store.items = store.items.filter((i) => i.id !== id);
    store.batches = store.batches.filter((b) => b.itemId !== id);
    saveStore(store);
    return { deleted: true, id };
  },

  async getBatches(itemId = null) {
    const store = loadStore();
    const alertDays = store.settings?.expiryAlertDays ?? 3;
    const list = itemId
      ? store.batches.filter((b) => b.itemId === itemId)
      : store.batches;

    return sortBatchesFEFO(list).map((b) => {
      const item = store.items.find((i) => i.id === b.itemId);
      return {
        ...b,
        itemName: item ? item.name : "Unknown Item",
        category: item ? item.category : "Uncategorized",
        unit: item ? item.unit : "",
        storageLocation: item ? (item.storageLocation || "Main Pantry") : "Main Pantry",
        expiryStatus: getExpiryStatus(b.expiryDate, alertDays),
      };
    });
  },

  async createBatch(payload) {
    const store = loadStore();
    const item = store.items.find((i) => i.id === payload.itemId);
    if (!item) throw new Error("Selected food item does not exist.");

    const qty = Number(payload.quantityReceived);
    const purchasePrice = Number(payload.purchasePrice || 0);
    if (Number.isNaN(qty) || qty <= 0) {
      throw new Error("Quantity received must be greater than zero.");
    }
    if (Number.isNaN(purchasePrice) || purchasePrice < 0) {
      throw new Error("Purchase price cannot be negative.");
    }
    if (!payload.receivedDate || !payload.expiryDate) {
      throw new Error("Received date and expiry date are required.");
    }

    const newBatch = {
      id: `B-${store.counters.batchSeq++}`,
      itemId: item.id,
      quantityReceived: qty,
      remainingQuantity: qty,
      receivedDate: payload.receivedDate,
      expiryDate: payload.expiryDate,
      purchasePrice,
      supplier: String(payload.supplier || "").trim(),
    };
    store.batches.push(newBatch);
    saveStore(store);
    return newBatch;
  },

  async updateBatch(id, payload) {
    const store = loadStore();
    const idx = store.batches.findIndex((b) => b.id === id);
    if (idx === -1) throw new Error("Batch not found.");

    const remaining = Number(payload.remainingQuantity);
    const purchasePrice = Number(payload.purchasePrice ?? store.batches[idx].purchasePrice ?? 0);
    if (Number.isNaN(remaining) || remaining < 0) {
      throw new Error("Remaining quantity cannot be negative.");
    }
    if (Number.isNaN(purchasePrice) || purchasePrice < 0) {
      throw new Error("Purchase price cannot be negative.");
    }

    store.batches[idx] = {
      ...store.batches[idx],
      remainingQuantity: remaining,
      receivedDate: payload.receivedDate || store.batches[idx].receivedDate,
      expiryDate: payload.expiryDate || store.batches[idx].expiryDate,
      purchasePrice,
      supplier: payload.supplier !== undefined ? String(payload.supplier).trim() : (store.batches[idx].supplier || ""),
    };
    saveStore(store);
    return store.batches[idx];
  },

  async getUsageHistory() {
    const store = loadStore();
    return computeReportsData(store.items, store.usageHistory, store.donations, store.batches).usageHistory;
  },

  async recordUsage(payload) {
    const store = loadStore();
    const batchIdx = store.batches.findIndex((b) => b.id === payload.batchId);
    if (batchIdx === -1) throw new Error("Selected batch not found.");

    const batch = store.batches[batchIdx];
    if (batch.itemId !== payload.itemId) {
      throw new Error("Selected batch does not belong to the chosen food item.");
    }

    const qty = Number(payload.quantity);
    if (Number.isNaN(qty) || qty <= 0) {
      throw new Error("Quantity must be greater than zero.");
    }

    const currentRemaining = Number(batch.remainingQuantity);
    if (qty > currentRemaining) {
      throw new Error(
        `Quantity (${qty}) cannot exceed the batch's remaining quantity (${currentRemaining}).`
      );
    }

    const type = payload.type === "Discarded" ? "Discarded" : "Consumed";
    const newRemaining = Number((currentRemaining - qty).toFixed(3));
    if (newRemaining < 0) throw new Error("A batch cannot become negative.");

    const item = store.items.find((i) => i.id === payload.itemId);
    store.batches[batchIdx] = { ...batch, remainingQuantity: newRemaining };

    const entry = {
      id: `U-${store.counters.usageSeq++}`,
      itemId: payload.itemId,
      itemName: item ? item.name : "Unknown Item",
      category: item ? item.category : "Other",
      unit: item ? item.unit : "",
      batchId: payload.batchId,
      type,
      quantity: qty,
      date: payload.date,
      reason: String(payload.reason || "").trim(),
      notes: String(payload.notes || "").trim(),
      undone: false,
      undoneAt: null,
    };
    store.usageHistory.push(entry);
    saveStore(store);
    return entry;
  },

  async undoUsage(usageId) {
    const store = loadStore();
    const idx = store.usageHistory.findIndex((u) => u.id === usageId);
    if (idx === -1) throw new Error("Usage record not found.");
    const entry = store.usageHistory[idx];
    if (entry.undone) throw new Error("This usage record has already been undone.");

    const batchIdx = store.batches.findIndex((b) => b.id === entry.batchId);
    if (batchIdx !== -1) {
      store.batches[batchIdx] = {
        ...store.batches[batchIdx],
        remainingQuantity: Number(
          (Number(store.batches[batchIdx].remainingQuantity) + Number(entry.quantity)).toFixed(3)
        ),
      };
    }

    const undoneAt = new Date().toISOString();
    store.usageHistory[idx] = { ...entry, undone: true, undoneAt };
    saveStore(store);
    return { undone: true, id: usageId, undoneAt };
  },

  async getDonations() {
    const store = loadStore();
    return [...(store.donations || [])].sort((a, b) =>
      (b.donationDate || "").localeCompare(a.donationDate || "") || b.id.localeCompare(a.id)
    );
  },

  async createDonation(payload) {
    const store = loadStore();
    const itemId = String(payload.itemId || "").trim();
    const batchId = String(payload.batchId || "").trim();
    const itemName = String(payload.itemName || "").trim();
    const recipientOrg = String(payload.recipientOrg || "").trim();
    if (!itemName || !recipientOrg) {
      throw new Error("Item name and recipient organization are required.");
    }
    const quantity = Number(payload.quantity);
    if (Number.isNaN(quantity) || quantity <= 0) {
      throw new Error("Donation quantity must be greater than zero.");
    }

    const status = payload.status || "Completed";
    const shouldDeduct = payload.deductInventory !== false && Boolean(batchId) && status !== "Cancelled";
    let inventoryDeducted = false;

    if (batchId) {
      const bIdx = store.batches.findIndex((b) => b.id === batchId);
      if (bIdx === -1) throw new Error("Selected batch not found.");
      const remaining = Number(store.batches[bIdx].remainingQuantity);
      if (quantity > remaining) {
        throw new Error(`Donation quantity (${quantity}) exceeds batch remaining quantity (${remaining}).`);
      }
      if (shouldDeduct) {
        store.batches[bIdx] = {
          ...store.batches[bIdx],
          remainingQuantity: Number((remaining - quantity).toFixed(3)),
        };
        inventoryDeducted = true;
      }
    }

    const entry = {
      id: `D-${store.counters.donationSeq++}`,
      itemId,
      batchId,
      itemName,
      category: payload.category || "Produce",
      quantity,
      unit: payload.unit || "kg",
      recipientOrg,
      contactDetails: String(payload.contactDetails || "").trim(),
      donationDate: payload.donationDate,
      status,
      inventoryDeducted,
      notes: String(payload.notes || "").trim(),
    };
    store.donations.push(entry);
    saveStore(store);
    return entry;
  },

  async updateDonationStatus(id, status) {
    const store = loadStore();
    const idx = (store.donations || []).findIndex((d) => d.id === id);
    if (idx === -1) throw new Error("Donation record not found.");
    const existing = store.donations[idx];
    let invDeducted = Boolean(existing.inventoryDeducted);

    if (status === "Cancelled" && invDeducted && existing.batchId) {
      const bIdx = store.batches.findIndex((b) => b.id === existing.batchId);
      if (bIdx !== -1) {
        store.batches[bIdx] = {
          ...store.batches[bIdx],
          remainingQuantity: Number(
            (Number(store.batches[bIdx].remainingQuantity) + Number(existing.quantity)).toFixed(3)
          ),
        };
      }
      invDeducted = false;
    }

    store.donations[idx] = { ...existing, status, inventoryDeducted: invDeducted };
    saveStore(store);
    return store.donations[idx];
  },

  async deleteDonation(id) {
    const store = loadStore();
    const existing = (store.donations || []).find((d) => d.id === id);
    if (existing && existing.inventoryDeducted && existing.batchId && existing.status !== "Cancelled") {
      const bIdx = store.batches.findIndex((b) => b.id === existing.batchId);
      if (bIdx !== -1) {
        store.batches[bIdx] = {
          ...store.batches[bIdx],
          remainingQuantity: Number(
            (Number(store.batches[bIdx].remainingQuantity) + Number(existing.quantity)).toFixed(3)
          ),
        };
      }
    }
    store.donations = (store.donations || []).filter((d) => d.id !== id);
    saveStore(store);
    return { deleted: true, id };
  },

  async getShoppingList() {
    const store = loadStore();
    return [...(store.shoppingList || [])].sort(
      (a, b) => Number(a.purchased) - Number(b.purchased) || b.id.localeCompare(a.id)
    );
  },

  async createShoppingItem(payload) {
    const store = loadStore();
    const name = String(payload.name || "").trim();
    if (!name) throw new Error("Grocery item name is required.");
    const quantity = Number(payload.quantity);
    if (Number.isNaN(quantity) || quantity <= 0) {
      throw new Error("Quantity must be greater than zero.");
    }

    const dup = (store.shoppingList || []).find(
      (s) => !s.purchased && s.name.toLowerCase() === name.toLowerCase()
    );
    if (dup) {
      throw new Error(`"${name}" is already on your active shopping list.`);
    }

    const entry = {
      id: `S-${store.counters.shoppingSeq++}`,
      name,
      quantity,
      unit: payload.unit || "kg",
      category: payload.category || "Produce",
      purchased: false,
      notes: String(payload.notes || "").trim(),
    };
    store.shoppingList.push(entry);
    saveStore(store);
    return entry;
  },

  async updateShoppingItem(id, payload) {
    const store = loadStore();
    const idx = (store.shoppingList || []).findIndex((s) => s.id === id);
    if (idx === -1) throw new Error("Shopping list item not found.");

    const existing = store.shoppingList[idx];
    const name = String(payload.name ?? existing.name).trim();
    if (!name) throw new Error("Item name cannot be empty.");
    const quantity = Number(payload.quantity ?? existing.quantity);
    if (Number.isNaN(quantity) || quantity <= 0) {
      throw new Error("Quantity must be greater than zero.");
    }

    store.shoppingList[idx] = {
      ...existing,
      name,
      quantity,
      unit: payload.unit ?? existing.unit,
      category: payload.category ?? existing.category,
      purchased: payload.purchased !== undefined ? Boolean(payload.purchased) : existing.purchased,
      notes: payload.notes !== undefined ? String(payload.notes).trim() : existing.notes,
    };
    saveStore(store);
    return store.shoppingList[idx];
  },

  async deleteShoppingItem(id) {
    const store = loadStore();
    store.shoppingList = (store.shoppingList || []).filter((s) => s.id !== id);
    saveStore(store);
    return { deleted: true, id };
  },

  async getDashboard() {
    const store = loadStore();
    const alertDays = store.settings?.expiryAlertDays ?? 3;
    return computeDashboardData(
      store.items,
      store.batches,
      store.usageHistory,
      store.donations || [],
      alertDays
    );
  },

  async getReports() {
    const store = loadStore();
    return computeReportsData(store.items, store.usageHistory, store.donations || [], store.batches || []);
  },

  async getRecipeSuggestions() {
    const store = loadStore();
    const alertDays = store.settings?.expiryAlertDays ?? 3;
    return {
      alertDays,
      ingredients: getRecipeEligibleIngredients(store.items, store.batches, alertDays),
    };
  },

  async getRestockPlan() {
    const store = loadStore();
    return computeRestockPlan(
      store.items,
      store.batches,
      store.shoppingList || [],
      store.usageHistory || [],
      store.restockHistory || []
    );
  },

  async approveRestock({ itemId, quantity }) {
    const store = loadStore();
    const item = store.items.find((i) => i.id === itemId);
    if (!item) throw new Error("Food item not found.");
    const qty = Number(quantity);
    if (Number.isNaN(qty) || qty <= 0) throw new Error("Approved quantity must be greater than zero.");

    const dup = (store.shoppingList || []).find(
      (s) => !s.purchased && s.name.toLowerCase() === item.name.toLowerCase()
    );
    if (dup) {
      throw new Error(`"${item.name}" already has a pending purchase on the Shopping List.`);
    }

    const shopId = `S-${store.counters.shoppingSeq++}`;
    store.shoppingList.push({
      id: shopId,
      name: item.name,
      quantity: qty,
      unit: item.unit,
      category: item.category,
      purchased: false,
      notes: "Approved from Restock Planner",
    });

    const restockId = `R-${store.counters.restockSeq++}`;
    store.restockHistory.unshift({
      id: restockId,
      itemId: item.id,
      itemName: item.name,
      quantity: qty,
      unit: item.unit,
      status: "Approved -> Shopping List",
      date: offsetDateISO(0),
      notes: "Added to pending purchases",
    });
    saveStore(store);
    return { approved: true, shoppingId: shopId, restockId };
  },

  async receiveRestock({ itemId, quantity, receivedDate, expiryDate }) {
    const store = loadStore();
    const item = store.items.find((i) => i.id === itemId);
    if (!item) throw new Error("Food item not found.");
    const qty = Number(quantity);
    if (Number.isNaN(qty) || qty <= 0) throw new Error("Received quantity must be greater than zero.");
    if (!expiryDate) throw new Error("Expiry date is required for the new batch.");

    const recDate = receivedDate || offsetDateISO(0);
    const batchId = `B-${store.counters.batchSeq++}`;
    store.batches.push({
      id: batchId,
      itemId: item.id,
      quantityReceived: qty,
      remainingQuantity: qty,
      receivedDate: recDate,
      expiryDate,
    });

    for (const s of store.shoppingList || []) {
      if (!s.purchased && s.name.toLowerCase() === item.name.toLowerCase()) {
        s.purchased = true;
      }
    }

    const restockId = `R-${store.counters.restockSeq++}`;
    store.restockHistory.unshift({
      id: restockId,
      itemId: item.id,
      itemName: item.name,
      quantity: qty,
      unit: item.unit,
      status: "Received -> Inventory",
      date: recDate,
      notes: `Created batch ${batchId}`,
    });
    saveStore(store);
    return { received: true, batchId, restockId };
  },
};
