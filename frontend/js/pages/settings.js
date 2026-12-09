/**
 * FoodWise Settings Page
 * Allows selecting Automatic / Demo Mode / Backend Mode, configuring expiry alert days,
 * and restoring demo data.
 */

import { apiClient } from "../api/apiClient.js";
import {
  getActiveMode,
  getModePreference,
  setModePreference,
  resolveMode,
  getBackendError,
} from "../api/modeManager.js";
import { escapeHtml } from "../utils/formatUtils.js";

export async function renderSettingsPage(container, { modals, showToast, onDataChanged }) {
  const pref = getModePreference();
  const activeMode = getActiveMode();
  const backendError = getBackendError();

  let alertDays = 3;
  try {
    const settings = await apiClient.getSettings();
    alertDays = settings.expiryAlertDays ?? 3;
  } catch {
    // Backend may be disconnected in Backend Mode; error banner is shown by app shell
  }

  container.innerHTML = `
    <div class="grid-2">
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
                <div class="notice-banner" style="border-color:#fecaca;background:#fef2f2;color:#991b1b;margin-bottom:14px;">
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
                <strong>Automatic</strong> checks if the Flask server is running on startup and falls back to Demo Mode if unavailable. Demo Mode and Backend Mode keep their data completely separate.
              </span>
            </div>

            <button type="submit" class="btn btn-primary btn-sm">
              <i data-lucide="check"></i>
              <span>Apply Mode</span>
            </button>
          </form>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="sliders-horizontal"></i> Alert &amp; Demo Settings</h2>
            <p class="card-subtitle">Configure expiry threshold and demo dataset</p>
          </div>
        </div>
        <div class="card-body">
          <form id="settings-alert-form" style="margin-bottom:20px;">
            <div class="form-group" style="margin-bottom:12px;">
              <label class="form-label" for="settings-alert-days">Default Expiry Alert Window (days)</label>
              <input
                type="number"
                id="settings-alert-days"
                class="form-control"
                min="1"
                max="60"
                value="${alertDays}"
                style="max-width:140px;"
              />
              <span class="form-hint">Batches expiring within this many days trigger Expiring Soon alerts and recipe suggestions.</span>
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Save Alert Window</button>
          </form>

          <div style="padding-top:16px;border-top:1px solid #e2e8f0;">
            <strong style="display:block;font-size:13.5px;color:#111827;margin-bottom:4px;">Restore Demo Data</strong>
            <p class="cell-muted" style="margin:0 0 12px;">
              Restores the initial 8 sample items, batches, and usage history in the currently active mode.
            </p>
            <button type="button" class="btn btn-secondary btn-sm" id="settings-restore-btn">
              <i data-lucide="rotate-ccw"></i>
              <span>Restore Demo Data</span>
            </button>
          </div>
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
      showToast(
        `Switched to ${resolved === "backend" ? "Backend Mode (Flask + SQLite)" : "Demo Mode (Local Storage)"}.`
      );
    }
    await onDataChanged();
  });

  document.getElementById("settings-alert-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const val = Number(document.getElementById("settings-alert-days").value);
    if (Number.isNaN(val) || val < 1 || val > 60) {
      showToast("Alert days must be between 1 and 60.", "error");
      return;
    }
    try {
      await apiClient.updateSettings({ expiryAlertDays: val });
      showToast(`Expiry alert window updated to ${val} day${val === 1 ? "" : "s"}.`);
      await onDataChanged();
    } catch (err) {
      showToast(err.message || "Could not update settings.", "error");
    }
  });

  document.getElementById("settings-restore-btn").addEventListener("click", () => {
    modals.openConfirm({
      title: "Restore Demo Data",
      message: `Restore the initial sample data in ${
        getActiveMode() === "backend" ? "the SQLite database" : "Demo Mode (localStorage)"
      }? Any custom changes in this mode will be replaced.`,
      confirmLabel: "Restore Demo Data",
      danger: true,
      onConfirm: async () => {
        await apiClient.resetDemoData();
        showToast("Demo data restored.");
        await onDataChanged();
      },
    });
  });
}
