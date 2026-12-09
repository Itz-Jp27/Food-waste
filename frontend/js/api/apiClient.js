/**
 * Unified FoodWise API Client
 * Routes all operations through either Demo Mode (mockApi) or Backend Mode (flaskApi)
 * based on the active mode resolved by modeManager.
 */

import { getActiveMode } from "./modeManager.js";
import { mockApi } from "./mockApi.js";
import { flaskApi } from "./flaskApi.js";

function driver() {
  return getActiveMode() === "backend" ? flaskApi : mockApi;
}

export const apiClient = {
  getSettings: () => driver().getSettings(),
  updateSettings: (payload) => driver().updateSettings(payload),
  resetDemoData: () => driver().resetDemoData(),

  getItems: () => driver().getItems(),
  createItem: (payload) => driver().createItem(payload),
  updateItem: (id, payload) => driver().updateItem(id, payload),
  deleteItem: (id) => driver().deleteItem(id),

  getBatches: (itemId = null) => driver().getBatches(itemId),
  createBatch: (payload) => driver().createBatch(payload),
  updateBatch: (id, payload) => driver().updateBatch(id, payload),

  getUsageHistory: () => driver().getUsageHistory(),
  recordUsage: (payload) => driver().recordUsage(payload),

  getDashboard: () => driver().getDashboard(),
  getReports: () => driver().getReports(),
  getRecipeSuggestions: () => driver().getRecipeSuggestions(),
};
