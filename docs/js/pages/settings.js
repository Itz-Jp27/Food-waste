/**
 * FoodWise 2.0 Settings Page
 * Mode Selection (Auto / Demo / Backend), Expiry Alert Window, Theme, Unit & Notification Preferences,
 * JSON Data Backup & Restore, Clear Data, and Restore Demo Data.
 */

import { apiClient } from "../api/apiClient.js";
import {
  getActiveMode,
  getModePreference,
  setModePreference,
  resolveMode,
  getBackendError,
} from "../api/modeManager.js";
import { UNITS } from "../utils/domainUtils.js";
import { get3DFxMode, set3DFxMode } from "../components/tilt3d.js";
import { escapeHtml } from "../utils/formatUtils.js";

const PREFS_KEY = "foodwise_ui_prefs_v1";

export function getUiPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : { defaultUnit: "kg", notifyExpiry: true, notifyLowStock: true };
  } catch {
    return { defaultUnit: "kg", notifyExpiry: true, notifyLowStock: true };
  }
}

export function saveUiPrefs(prefs) {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

export async function renderSettingsPage(container, { modals, showToast, onDataChanged, toggleTheme, getTheme }) {
  const pref = getModePreference();
  const activeMode = getActiveMode();
  const backendError = getBackendError();
  const uiPrefs = getUiPrefs();
  const theme = getTheme();
  const fxMode = get3DFxMode();

  let alertDays = 3;
  try {
    const settings = await apiClient.getSettings();
    alertDays = settings.expiryAlertDays ?? 3;
  } catch {
    // Backend may be disconnected in Backend Mode
  }

  const unitOptions = UNITS.map(
    (u) => `<option value="${escapeHtml(u)}" ${uiPrefs.defaultUnit === u ? "selected" : ""}>${escapeHtml(u)}</option>`
  ).join("");

  container.innerHTML = `
    <div class="page-enter">
      <div class="grid-2">
        <!-- Operating Mode -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="server"></i> Application Operating Mode</h2>
              <p class="card-subtitle">Choose how FoodWise stores and retrieves inventory data</p>
            </div>
            <span class="badge ${activeMode === "backend" ? "badge-normal" : "badge-neutral"}">
              Active: ${activeMode === "backend" ? "Backend Mode" : "Demo Mode"}
            </span>
          </div>
          <div class="card-body">
            ${
              backendError
                ? `
                  <div class="notice-banner danger" style="margin-bottom:14px;">
                    <i data-lucide="alert-circle"></i>
                    <div>${escapeHtml(backendError)}</div>
                  </div>
                `
                : ""
            }
            <form id="mode-settings-form">
              <div class="form-group" style="margin-bottom:14px;">
                <label class="form-label" for="mode-pref-select">Mode Selection</label>
                <select class="form-control" id="mode-pref-select">
                  <option value="auto" ${pref === "auto" ? "selected" : ""}>Automatic (Recommended)</option>
                  <option value="demo" ${pref === "demo" ? "selected" : ""}>Demo Mode (Browser localStorage)</option>
                  <option value="backend" ${pref === "backend" ? "selected" : ""}>Backend Mode (Flask + SQLite)</option>
                </select>
                <span class="form-hint">
                  Demo Mode and Backend Mode keep their data completely separate.
                </span>
              </div>
              <button type="submit" class="btn btn-primary btn-sm">Apply Mode</button>
            </form>
          </div>
        </section>

        <!-- Theme, Units & Notifications -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="sliders-horizontal"></i> Preferences &amp; Alerts</h2>
              <p class="card-subtitle">Theme, measurement units, and notification settings</p>
            </div>
          </div>
          <div class="card-body">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid var(--border-color);">
              <div>
                <div class="cell-strong">Theme Appearance</div>
                <div class="cell-muted">Current: ${theme === "dark" ? "Dark Mode" : "Light Mode"}</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" id="set-theme-btn">
                <i data-lucide="${theme === "dark" ? "sun" : "moon"}"></i>
                <span>Toggle Theme</span>
              </button>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid var(--border-color);gap:10px;flex-wrap:wrap;">
              <div>
                <div class="cell-strong">3D Animations &amp; Visual Depth</div>
                <div class="cell-muted">Control 3D Eco-Globe, 3D Pantry Twin, perspective tilt &amp; flip cards</div>
              </div>
              <select class="form-control" id="set-3d-fx-select" style="width:auto;min-width:140px;" aria-label="3D Animation Intensity">
                <option value="full" ${fxMode === "full" ? "selected" : ""}>Full 3D</option>
                <option value="subtle" ${fxMode === "subtle" ? "selected" : ""}>Subtle 3D</option>
                <option value="off" ${fxMode === "off" ? "selected" : ""}>Off (2D)</option>
              </select>
            </div>

            <form id="settings-prefs-form">
              <div class="form-grid" style="margin-bottom:12px;">
                <div class="form-group">
                  <label class="form-label" for="settings-alert-days">Expiry Alert Window (days)</label>
                  <input type="number" id="settings-alert-days" class="form-control" min="1" max="60" value="${alertDays}" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="settings-default-unit">Preferred Default Unit</label>
                  <select class="form-control" id="settings-default-unit">${unitOptions}</select>
                </div>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
                <label class="checkbox-row">
                  <input type="checkbox" id="pref-notify-expiry" ${uiPrefs.notifyExpiry ? "checked" : ""} />
                  <span>Show expiry alerts in Notification Center</span>
                </label>
                <label class="checkbox-row">
                  <input type="checkbox" id="pref-notify-low" ${uiPrefs.notifyLowStock ? "checked" : ""} />
                  <span>Show low-stock alerts in Notification Center</span>
                </label>
              </div>
              <button type="submit" class="btn btn-primary btn-sm">Save Preferences</button>
            </form>
          </div>
        </section>
      </div>

      <!-- Data Backup, Restore & Reset -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="database"></i> Data Backup, Restore &amp; Reset</h2>
            <p class="card-subtitle">Export or import Demo Mode JSON backups, restore sample data, or clear records</p>
          </div>
        </div>
        <div class="card-body" style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
          <button type="button" class="btn btn-secondary btn-sm" id="set-backup-btn">
            <i data-lucide="download"></i>
            <span>Download Demo Backup (JSON)</span>
          </button>

          <label class="btn btn-secondary btn-sm" style="margin:0;cursor:pointer;">
            <i data-lucide="upload"></i>
            <span>Restore from JSON Backup</span>
            <input type="file" id="set-restore-file" accept=".json" hidden />
          </label>

          ${
            activeMode === "demo"
              ? `
                <button type="button" class="btn btn-secondary btn-sm" id="settings-restore-btn">
                  <i data-lucide="rotate-ccw"></i>
                  <span>Reset Demo Data</span>
                </button>
                <button type="button" class="btn btn-danger btn-sm" id="set-clear-btn">
                  <i data-lucide="trash-2"></i>
                  <span>Clear Demo Data</span>
                </button>
              `
              : `
                <button type="button" class="btn btn-secondary btn-sm" disabled title="Disabled in Backend Mode">
                  <i data-lucide="lock"></i>
                  <span>Reset Demo Data (Disabled in Backend Mode)</span>
                </button>
                <span class="cell-muted">Reset Demo Data is disabled in Backend Mode so your SQLite database records are never accidentally wiped.</span>
              `
          }
        </div>
      </section>
    </div>
  `;

  document.getElementById("mode-settings-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const chosen = document.getElementById("mode-pref-select").value;
    setModePreference(chosen);
    const resolved = await resolveMode();
    const err = getBackendError();
    if (err) {
      showToast(err, "error");
    } else {
      showToast(`Switched to ${resolved === "backend" ? "Backend Mode (Flask + SQLite)" : "Demo Mode (Local Storage)"}.`);
    }
    await onDataChanged();
  });

  document.getElementById("set-theme-btn").addEventListener("click", () => toggleTheme());

  document.getElementById("set-3d-fx-select")?.addEventListener("change", async (e) => {
    const next = set3DFxMode(e.target.value);
    window.dispatchEvent(new CustomEvent("foodwise:3dfx-changed", { detail: next }));
    showToast(`3D Animations set to: ${next.toUpperCase()}`);
    await onDataChanged();
  });

  document.getElementById("settings-prefs-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const val = Number(document.getElementById("settings-alert-days").value);
    if (Number.isNaN(val) || val < 1 || val > 60) {
      showToast("Alert days must be between 1 and 60.", "error");
      return;
    }
    saveUiPrefs({
      defaultUnit: document.getElementById("settings-default-unit").value,
      notifyExpiry: document.getElementById("pref-notify-expiry").checked,
      notifyLowStock: document.getElementById("pref-notify-low").checked,
    });
    try {
      await apiClient.updateSettings({ expiryAlertDays: val });
      showToast("Preferences saved.");
      await onDataChanged();
    } catch (err) {
      showToast(err.message || "Could not update alert window.", "error");
    }
  });

  document.getElementById("set-backup-btn").addEventListener("click", async () => {
    const data = await apiClient.exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "foodwise-demo-backup.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Demo backup downloaded.");
  });

  document.getElementById("set-restore-file").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await apiClient.restoreBackup(parsed);
      showToast("Demo backup restored.");
      await onDataChanged();
    } catch (err) {
      showToast(err.message || "Invalid JSON backup file.", "error");
    }
  });

  document.getElementById("settings-restore-btn")?.addEventListener("click", () => {
    modals.openConfirm({
      title: "Reset Demo Data",
      message: "Restore the original 40-ingredient demo dataset in Demo Mode (localStorage)? Any custom demo changes will be replaced. Backend Mode SQLite records are not affected.",
      confirmLabel: "Reset Demo Data",
      danger: true,
      onConfirm: async () => {
        await apiClient.resetDemoData();
        showToast("Demo data has been reset.");
        await onDataChanged();
      },
    });
  });

  document.getElementById("set-clear-btn")?.addEventListener("click", () => {
    modals.openConfirm({
      title: "Clear All Demo Data",
      message: "Remove all items, batches, usage history, donations, and shopping list items from Demo Mode?",
      confirmLabel: "Clear All Data",
      danger: true,
      onConfirm: async () => {
        await apiClient.clearAllData();
        showToast("Demo data cleared.");
        await onDataChanged();
      },
    });
  });
}
