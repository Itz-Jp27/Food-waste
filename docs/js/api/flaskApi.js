/**
 * FoodWise 2.0 Flask REST API Client
 * Communicates with the Python Flask + SQLite backend.
 * Never falls back silently to localStorage on connection failure.
 */

import { FLASK_BASE_URL, setBackendError } from "./modeManager.js";

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(`${FLASK_BASE_URL}${path}`, {
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
    });
  } catch {
    const msg =
      "Backend connection lost: Unable to reach Flask server at http://127.0.0.1:5000.";
    setBackendError(msg);
    throw new Error(msg);
  }

  setBackendError(null);
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.error || `Request failed (${res.status})`);
  }
  return payload;
}

export const flaskApi = {
  getSettings: () => request("/api/settings"),
  updateSettings: (payload) =>
    request("/api/settings", { method: "PUT", body: JSON.stringify(payload) }),
  resetDemoData: () => request("/api/reset-demo", { method: "POST" }),

  getItems: () => request("/api/items"),
  createItem: (payload) =>
    request("/api/items", { method: "POST", body: JSON.stringify(payload) }),
  updateItem: (id, payload) =>
    request(`/api/items/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteItem: (id) =>
    request(`/api/items/${encodeURIComponent(id)}`, { method: "DELETE" }),

  getBatches: (itemId = null) => {
    const q = itemId ? `?itemId=${encodeURIComponent(itemId)}` : "";
    return request(`/api/batches${q}`);
  },
  createBatch: (payload) =>
    request("/api/batches", { method: "POST", body: JSON.stringify(payload) }),
  updateBatch: (id, payload) =>
    request(`/api/batches/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  getUsageHistory: () => request("/api/usage"),
  recordUsage: (payload) =>
    request("/api/usage", { method: "POST", body: JSON.stringify(payload) }),
  undoUsage: (id) =>
    request(`/api/usage/${encodeURIComponent(id)}/undo`, { method: "POST" }),

  getDonations: () => request("/api/donations"),
  createDonation: (payload) =>
    request("/api/donations", { method: "POST", body: JSON.stringify(payload) }),
  updateDonationStatus: (id, status) =>
    request(`/api/donations/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify({ status }),
    }),
  deleteDonation: (id) =>
    request(`/api/donations/${encodeURIComponent(id)}`, { method: "DELETE" }),

  exportBackup: () => request("/api/backup"),
  restoreBackup: (backup, strategy = "replace") =>
    request("/api/restore", {
      method: "POST",
      body: JSON.stringify({ backup, strategy }),
    }),

  getShoppingList: () => request("/api/shopping"),
  createShoppingItem: (payload) =>
    request("/api/shopping", { method: "POST", body: JSON.stringify(payload) }),
  updateShoppingItem: (id, payload) =>
    request(`/api/shopping/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteShoppingItem: (id) =>
    request(`/api/shopping/${encodeURIComponent(id)}`, { method: "DELETE" }),

  getDashboard: () => request("/api/dashboard"),
  getReports: () => request("/api/reports"),
  getRecipeSuggestions: () => request("/api/recipes"),

  getRestockPlan: () => request("/api/restock"),
  approveRestock: (payload) =>
    request("/api/restock/approve", { method: "POST", body: JSON.stringify(payload) }),
  receiveRestock: (payload) =>
    request("/api/restock/receive", { method: "POST", body: JSON.stringify(payload) }),
};
