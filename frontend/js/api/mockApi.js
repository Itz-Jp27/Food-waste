/**
 * FoodWise Demo Mode API (localStorage)
 * Mirrors the exact Flask REST API interface for offline / GitHub Pages use.
 */

import { offsetDateISO, offsetMonthDateISO } from "../utils/dateUtils.js";
import {
  enrichItems,
  sortBatchesFEFO,
  getExpiryStatus,
  computeDashboardData,
  computeReportsData,
  getRecipeEligibleIngredients,
} from "../utils/domainUtils.js";

const DEMO_STORAGE_KEY = "foodwise_demo_data_v1";

function buildSeedData() {
  const items = [
    { id: "item-1", name: "Chicken", category: "Meat & Poultry", unit: "kg", minStock: 8 },
    { id: "item-2", name: "Tomatoes", category: "Produce", unit: "kg", minStock: 6 },
    { id: "item-3", name: "Potatoes", category: "Produce", unit: "kg", minStock: 10 },
    { id: "item-4", name: "Milk", category: "Dairy & Eggs", unit: "litre", minStock: 12 },
    { id: "item-5", name: "Rice", category: "Grains & Dry Goods", unit: "kg", minStock: 15 },
    { id: "item-6", name: "Onions", category: "Produce", unit: "kg", minStock: 8 },
    { id: "item-7", name: "Bread", category: "Bakery", unit: "loaf", minStock: 10 },
    { id: "item-8", name: "Eggs", category: "Dairy & Eggs", unit: "dozen", minStock: 5 },
  ];

  const batches = [
    { id: "B-1001", itemId: "item-1", quantityReceived: 6, remainingQuantity: 3.5, receivedDate: offsetDateISO(-4), expiryDate: offsetDateISO(1) },
    { id: "B-1002", itemId: "item-1", quantityReceived: 8, remainingQuantity: 6.5, receivedDate: offsetDateISO(-1), expiryDate: offsetDateISO(6) },
    { id: "B-1003", itemId: "item-2", quantityReceived: 5, remainingQuantity: 1.5, receivedDate: offsetDateISO(-6), expiryDate: offsetDateISO(-1) },
    { id: "B-1004", itemId: "item-2", quantityReceived: 4, remainingQuantity: 3, receivedDate: offsetDateISO(-3), expiryDate: offsetDateISO(0) },
    { id: "B-1005", itemId: "item-3", quantityReceived: 12, remainingQuantity: 10, receivedDate: offsetDateISO(-5), expiryDate: offsetDateISO(14) },
    { id: "B-1006", itemId: "item-3", quantityReceived: 15, remainingQuantity: 12, receivedDate: offsetDateISO(-2), expiryDate: offsetDateISO(21) },
    { id: "B-1007", itemId: "item-4", quantityReceived: 10, remainingQuantity: 4, receivedDate: offsetDateISO(-3), expiryDate: offsetDateISO(2) },
    { id: "B-1008", itemId: "item-4", quantityReceived: 6, remainingQuantity: 5, receivedDate: offsetDateISO(-1), expiryDate: offsetDateISO(5) },
    { id: "B-1009", itemId: "item-5", quantityReceived: 25, remainingQuantity: 20, receivedDate: offsetDateISO(-20), expiryDate: offsetDateISO(90) },
    { id: "B-1010", itemId: "item-5", quantityReceived: 15, remainingQuantity: 15, receivedDate: offsetDateISO(-5), expiryDate: offsetDateISO(120) },
    { id: "B-1011", itemId: "item-6", quantityReceived: 5, remainingQuantity: 2, receivedDate: offsetDateISO(-10), expiryDate: offsetDateISO(3) },
    { id: "B-1012", itemId: "item-6", quantityReceived: 5, remainingQuantity: 4, receivedDate: offsetDateISO(-2), expiryDate: offsetDateISO(18) },
    { id: "B-1013", itemId: "item-7", quantityReceived: 6, remainingQuantity: 2, receivedDate: offsetDateISO(-5), expiryDate: offsetDateISO(-2) },
    { id: "B-1014", itemId: "item-7", quantityReceived: 8, remainingQuantity: 6, receivedDate: offsetDateISO(-2), expiryDate: offsetDateISO(0) },
    { id: "B-1015", itemId: "item-8", quantityReceived: 5, remainingQuantity: 3, receivedDate: offsetDateISO(-7), expiryDate: offsetDateISO(2) },
    { id: "B-1016", itemId: "item-8", quantityReceived: 6, remainingQuantity: 6, receivedDate: offsetDateISO(-1), expiryDate: offsetDateISO(12) },
  ];

  const usageHistory = [
    { id: "U-2001", itemId: "item-1", itemName: "Chicken", category: "Meat & Poultry", unit: "kg", batchId: "B-1001", type: "Consumed", quantity: 2.5, date: offsetDateISO(-2), notes: "Canteen lunch curry prep" },
    { id: "U-2002", itemId: "item-2", itemName: "Tomatoes", category: "Produce", unit: "kg", batchId: "B-1003", type: "Consumed", quantity: 2.5, date: offsetDateISO(-3), notes: "Salad and sauce prep" },
    { id: "U-2003", itemId: "item-2", itemName: "Tomatoes", category: "Produce", unit: "kg", batchId: "B-1003", type: "Discarded", quantity: 1, date: offsetDateISO(-1), notes: "Bruised / overripe units removed" },
    { id: "U-2004", itemId: "item-4", itemName: "Milk", category: "Dairy & Eggs", unit: "litre", batchId: "B-1007", type: "Consumed", quantity: 6, date: offsetDateISO(-1), notes: "Morning tea and coffee service" },
    { id: "U-2005", itemId: "item-7", itemName: "Bread", category: "Bakery", unit: "loaf", batchId: "B-1013", type: "Discarded", quantity: 1, date: offsetDateISO(-1), notes: "Past recorded expiry date" },
    { id: "U-2006", itemId: "item-5", itemName: "Rice", category: "Grains & Dry Goods", unit: "kg", batchId: "B-1009", type: "Consumed", quantity: 5, date: offsetMonthDateISO(-1, 18), notes: "Monthly bulk kitchen usage" },
    { id: "U-2007", itemId: "item-3", itemName: "Potatoes", category: "Produce", unit: "kg", batchId: "B-1005", type: "Consumed", quantity: 2, date: offsetMonthDateISO(-1, 22), notes: "Side dish preparation" },
    { id: "U-2008", itemId: "item-6", itemName: "Onions", category: "Produce", unit: "kg", batchId: "B-1011", type: "Discarded", quantity: 1.5, date: offsetMonthDateISO(-2, 14), notes: "Sprouted stock discarded" },
    { id: "U-2009", itemId: "item-8", itemName: "Eggs", category: "Dairy & Eggs", unit: "dozen", batchId: "B-1015", type: "Consumed", quantity: 2, date: offsetMonthDateISO(-2, 20), notes: "Breakfast service" },
  ];

  return {
    items,
    batches,
    usageHistory,
    settings: { expiryAlertDays: 3 },
    counters: { itemSeq: 9, batchSeq: 1017, usageSeq: 2010 },
  };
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
    };
    store.items.push(newItem);

    if (payload.initialBatch) {
      const qty = Number(payload.initialBatch.quantityReceived);
      if (Number.isNaN(qty) || qty <= 0) {
        throw new Error("Initial batch quantity must be greater than zero.");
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
        expiryStatus: getExpiryStatus(b.expiryDate, alertDays),
      };
    });
  },

  async createBatch(payload) {
    const store = loadStore();
    const item = store.items.find((i) => i.id === payload.itemId);
    if (!item) throw new Error("Selected food item does not exist.");

    const qty = Number(payload.quantityReceived);
    if (Number.isNaN(qty) || qty <= 0) {
      throw new Error("Quantity received must be greater than zero.");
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
    if (Number.isNaN(remaining) || remaining < 0) {
      throw new Error("Remaining quantity cannot be negative.");
    }

    store.batches[idx] = {
      ...store.batches[idx],
      remainingQuantity: remaining,
      receivedDate: payload.receivedDate || store.batches[idx].receivedDate,
      expiryDate: payload.expiryDate || store.batches[idx].expiryDate,
    };
    saveStore(store);
    return store.batches[idx];
  },

  async getUsageHistory() {
    const store = loadStore();
    return computeReportsData(store.items, store.usageHistory).usageHistory;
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
      notes: String(payload.notes || "").trim(),
    };
    store.usageHistory.push(entry);
    saveStore(store);
    return entry;
  },

  async getDashboard() {
    const store = loadStore();
    const alertDays = store.settings?.expiryAlertDays ?? 3;
    return computeDashboardData(store.items, store.batches, store.usageHistory, alertDays);
  },

  async getReports() {
    const store = loadStore();
    return computeReportsData(store.items, store.usageHistory);
  },

  async getRecipeSuggestions() {
    const store = loadStore();
    const alertDays = store.settings?.expiryAlertDays ?? 3;
    return {
      alertDays,
      ingredients: getRecipeEligibleIngredients(store.items, store.batches, alertDays),
    };
  },
};
