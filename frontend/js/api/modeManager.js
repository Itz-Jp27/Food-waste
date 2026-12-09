/**
 * FoodWise Mode Manager
 * Handles Automatic, Demo Mode (localStorage), and Backend Mode (Flask + SQLite).
 * Keeps Demo Mode and Backend Mode storage completely separate.
 */

const MODE_PREF_KEY = "foodwise_mode_preference_v1";
export const FLASK_BASE_URL = "http://127.0.0.1:5000";

let activeMode = "demo"; // 'demo' | 'backend'
let backendError = null;

export function getModePreference() {
  const saved = localStorage.getItem(MODE_PREF_KEY);
  if (saved === "auto" || saved === "demo" || saved === "backend") {
    return saved;
  }
  return "auto";
}

export function setModePreference(pref) {
  if (pref !== "auto" && pref !== "demo" && pref !== "backend") {
    throw new Error("Invalid mode preference.");
  }
  localStorage.setItem(MODE_PREF_KEY, pref);
}

export function getActiveMode() {
  return activeMode;
}

export function getBackendError() {
  return backendError;
}

export function setBackendError(errMessage) {
  backendError = errMessage;
}

export async function checkBackendHealth(timeoutMs = 1500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${FLASK_BASE_URL}/api/health`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return Boolean(data && data.status === "ok");
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolves the active mode on startup or when the user changes mode in Settings.
 * - 'demo': always Demo Mode (localStorage)
 * - 'backend': always Backend Mode (Flask + SQLite); if unreachable, records error
 * - 'auto': checks Flask health once at startup; connects if up, otherwise uses Demo Mode
 */
export async function resolveMode() {
  const pref = getModePreference();
  backendError = null;

  if (pref === "demo") {
    activeMode = "demo";
    return activeMode;
  }

  const healthy = await checkBackendHealth();
  if (pref === "backend") {
    activeMode = "backend";
    if (!healthy) {
      backendError =
        "Cannot reach the Flask backend at http://127.0.0.1:5000. Start backend/app.py or switch to Demo Mode in Settings.";
    }
    return activeMode;
  }

  // Automatic mode
  if (healthy) {
    activeMode = "backend";
  } else {
    activeMode = "demo";
  }
  return activeMode;
}
