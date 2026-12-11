/**
 * Unified FoodWise 2.0 API Client
 * Routes all operations through either Demo Mode (mockApi) or Backend Mode (flaskApi),
 * and tracks the Last Updated timestamp for real data mutations & syncs.
 */

import { getActiveMode } from "./modeManager.js";
import { mockApi } from "./mockApi.js";
import { flaskApi } from "./flaskApi.js";

const LAST_UPDATED_KEY = "foodwise_last_updated_v1";

function driver() {
  return getActiveMode() === "backend" ? flaskApi : mockApi;
}

export function touchLastUpdated() {
  const iso = new Date().toISOString();
  localStorage.setItem(LAST_UPDATED_KEY, iso);
  window.dispatchEvent(new CustomEvent("foodwise:last-updated", { detail: iso }));
  return iso;
}

export function getLastUpdated() {
  return localStorage.getItem(LAST_UPDATED_KEY) || null;
}

async function mutate(fn) {
  const result = await fn();
  touchLastUpdated();
  return result;
}

export const apiClient = {
  getSettings: () => driver().getSettings(),
  updateSettings: (payload) => mutate(() => driver().updateSettings(payload)),
  resetDemoData: () => mutate(() => driver().resetDemoData()),

  exportBackup: () => driver().exportBackup(),
  restoreBackup: (obj, strategy = "replace") => mutate(() => driver().restoreBackup(obj, strategy)),
  clearAllData: () => mutate(() => mockApi.clearAllData()),

  getItems: () => driver().getItems(),
  createItem: (payload) => mutate(() => driver().createItem(payload)),
  updateItem: (id, payload) => mutate(() => driver().updateItem(id, payload)),
  deleteItem: (id) => mutate(() => driver().deleteItem(id)),

  getBatches: (itemId = null) => driver().getBatches(itemId),
  createBatch: (payload) => mutate(() => driver().createBatch(payload)),
  updateBatch: (id, payload) => mutate(() => driver().updateBatch(id, payload)),

  getUsageHistory: () => driver().getUsageHistory(),
  recordUsage: (payload) => mutate(() => driver().recordUsage(payload)),
  undoUsage: (id) => mutate(() => driver().undoUsage(id)),

  getDonations: () => driver().getDonations(),
  createDonation: (payload) => mutate(() => driver().createDonation(payload)),
  updateDonationStatus: (id, status) => mutate(() => driver().updateDonationStatus(id, status)),
  deleteDonation: (id) => mutate(() => driver().deleteDonation(id)),

  getShoppingList: () => driver().getShoppingList(),
  createShoppingItem: (payload) => mutate(() => driver().createShoppingItem(payload)),
  updateShoppingItem: (id, payload) => mutate(() => driver().updateShoppingItem(id, payload)),
  deleteShoppingItem: (id) => mutate(() => driver().deleteShoppingItem(id)),

  getDashboard: () => driver().getDashboard(),
  getReports: () => driver().getReports(),
  getRecipeSuggestions: () => driver().getRecipeSuggestions(),

  getRestockPlan: () => driver().getRestockPlan(),
  approveRestock: (payload) => mutate(() => driver().approveRestock(payload)),
  receiveRestock: (payload) => mutate(() => driver().receiveRestock(payload)),
};
