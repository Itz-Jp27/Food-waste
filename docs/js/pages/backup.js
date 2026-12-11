/**
 * FoodWise — Backup & Restore Module
 * Supports full JSON backup, per-dataset CSV exports, JSON validation, record preview,
 * and Replace/Merge confirmation while keeping Demo Mode & Backend Mode strictly separate.
 */

import { apiClient } from "../api/apiClient.js";
import { getActiveMode } from "../api/modeManager.js";
import { escapeHtml } from "../utils/formatUtils.js";

function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toCsv(headers, rows) {
  return [headers, ...rows]
    .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

function validateBackupJson(obj) {
  if (!obj || typeof obj !== "object") {
    return { valid: false, error: "File does not contain a valid JSON object." };
  }
  if (!Array.isArray(obj.items) || !Array.isArray(obj.batches)) {
    return { valid: false, error: "Incompatible backup: missing required 'items' or 'batches' arrays." };
  }
  for (const it of obj.items) {
    if (!it.id || !it.name || !it.unit) {
      return { valid: false, error: "Corrupted item record found (missing id, name, or unit)." };
    }
  }
  for (const b of obj.batches) {
    if (!b.id || !b.itemId || b.remainingQuantity === undefined) {
      return { valid: false, error: "Corrupted batch record found (missing id, itemId, or remainingQuantity)." };
    }
  }
  return { valid: true };
}

export async function renderBackupPage(container, { modals, showToast, onDataChanged }) {
  const activeMode = getActiveMode();
  let pendingBackup = null;

  container.innerHTML = `
    <div class="page-enter">
      <div class="notice-banner info" role="note">
        <i data-lucide="shield"></i>
        <div>
          <strong>Mode Storage Boundary:</strong> You are currently in <strong>${activeMode === "backend" ? "Backend Mode (Local SQLite)" : "Demo Mode (Browser localStorage)"}</strong>.
          ${activeMode === "demo" ? "localStorage backups protect your browser Demo Mode data only and do not modify any hosted SQLite database." : "Backups here export and restore your connected SQLite database."}
        </div>
      </div>

      <div class="grid-2">
        <!-- Export Backup -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="download"></i> Export Full &amp; CSV Backups</h2>
              <p class="card-subtitle">Download complete JSON snapshot or individual CSV datasets</p>
            </div>
          </div>
          <div class="card-body" style="display:flex;flex-direction:column;gap:12px;">
            <button type="button" class="btn btn-primary" id="bk-json-btn">
              <i data-lucide="file-json"></i>
              <span>Download Full JSON Backup (with Metadata)</span>
            </button>

            <div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm bk-csv-btn" data-ds="items">Export Items CSV</button>
              <button type="button" class="btn btn-secondary btn-sm bk-csv-btn" data-ds="batches">Export Batches CSV</button>
              <button type="button" class="btn btn-secondary btn-sm bk-csv-btn" data-ds="usage">Export Usage/Waste CSV</button>
              <button type="button" class="btn btn-secondary btn-sm bk-csv-btn" data-ds="donations">Export Donations CSV</button>
              <button type="button" class="btn btn-secondary btn-sm bk-csv-btn" data-ds="shopping">Export Shopping List CSV</button>
            </div>
          </div>
        </section>

        <!-- Restore Backup -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="upload"></i> Validate &amp; Restore JSON Backup</h2>
              <p class="card-subtitle">Upload a previously exported FoodWise JSON backup to preview before restoring</p>
            </div>
          </div>
          <div class="card-body">
            <label class="btn btn-secondary" style="width:100%;cursor:pointer;margin-bottom:14px;">
              <i data-lucide="folder-open"></i>
              <span>Select JSON Backup File</span>
              <input type="file" id="bk-upload-input" accept=".json,application/json" hidden />
            </label>

            <div id="bk-preview-area">
              <div class="empty-state" style="padding:22px;">
                <p style="margin:0;">Select a FoodWise <code>.json</code> backup file to inspect its contents before restoring.</p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  `;

  document.getElementById("bk-json-btn").addEventListener("click", async () => {
    try {
      const data = await apiClient.exportBackup();
      const stamp = new Date().toISOString().slice(0, 10);
      downloadFile(JSON.stringify(data, null, 2), `foodwise-backup-${activeMode}-${stamp}.json`, "application/json");
      showToast("Full JSON backup downloaded.");
    } catch (err) {
      showToast(err.message || "Backup export failed.", "error");
    }
  });

  container.querySelectorAll(".bk-csv-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        const data = await apiClient.exportBackup();
        const ds = btn.dataset.ds;
        if (ds === "items") {
          downloadFile(
            toCsv(["ID", "Name", "Category", "Unit", "Min Stock", "Location"], (data.items || []).map((i) => [i.id, i.name, i.category, i.unit, i.minStock, i.storageLocation || ""])),
            "foodwise-items.csv",
            "text/csv"
          );
        } else if (ds === "batches") {
          downloadFile(
            toCsv(["Batch ID", "Item ID", "Received Qty", "Remaining Qty", "Received Date", "Expiry Date"], (data.batches || []).map((b) => [b.id, b.itemId, b.quantityReceived, b.remainingQuantity, b.receivedDate, b.expiryDate])),
            "foodwise-batches.csv",
            "text/csv"
          );
        } else if (ds === "usage") {
          downloadFile(
            toCsv(["ID", "Item", "Batch", "Type", "Qty", "Unit", "Date", "Reason", "Notes", "Undone"], (data.usageHistory || []).map((u) => [u.id, u.itemName, u.batchId, u.type, u.quantity, u.unit, u.date, u.reason, u.notes, u.undone])),
            "foodwise-usage-history.csv",
            "text/csv"
          );
        } else if (ds === "donations") {
          downloadFile(
            toCsv(["ID", "Item", "Batch", "Qty", "Unit", "Recipient", "Date", "Status", "Notes"], (data.donations || []).map((d) => [d.id, d.itemName, d.batchId, d.quantity, d.unit, d.recipientOrg, d.donationDate, d.status, d.notes])),
            "foodwise-donations.csv",
            "text/csv"
          );
        } else if (ds === "shopping") {
          downloadFile(
            toCsv(["ID", "Name", "Qty", "Unit", "Category", "Purchased", "Notes"], (data.shoppingList || []).map((s) => [s.id, s.name, s.quantity, s.unit, s.category, s.purchased, s.notes])),
            "foodwise-shopping-list.csv",
            "text/csv"
          );
        }
        showToast(`Exported ${ds} CSV.`);
      } catch (err) {
        showToast(err.message || "CSV export failed.", "error");
      }
    });
  });

  document.getElementById("bk-upload-input").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    const previewArea = document.getElementById("bk-preview-area");
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const check = validateBackupJson(parsed);
      if (!check.valid) {
        pendingBackup = null;
        previewArea.innerHTML = `<div class="notice-banner danger" style="margin:0;"><i data-lucide="alert-circle"></i><div>${escapeHtml(check.error)}</div></div>`;
        if (window.lucide?.createIcons) window.lucide.createIcons();
        return;
      }

      pendingBackup = parsed;
      previewArea.innerHTML = `
        <div style="padding:12px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border-color);margin-bottom:12px;font-size:13px;">
          <div class="cell-strong" style="margin-bottom:6px;">Backup Preview (${escapeHtml(file.name)})</div>
          <div>Exported: <strong>${escapeHtml(parsed.exportedAt || "Unknown")}</strong> • Version: <strong>${escapeHtml(parsed.version || "1.0")}</strong></div>
          <div style="margin-top:6px;">
            Items: <strong>${parsed.items.length}</strong> &bull;
            Batches: <strong>${parsed.batches.length}</strong> &bull;
            Usage: <strong>${(parsed.usageHistory || []).length}</strong> &bull;
            Donations: <strong>${(parsed.donations || []).length}</strong> &bull;
            Shopping: <strong>${(parsed.shoppingList || []).length}</strong>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="bk-restore-merge">Merge with Existing</button>
          <button type="button" class="btn btn-danger btn-sm" id="bk-restore-replace">Replace Existing Data</button>
        </div>
      `;

      document.getElementById("bk-restore-merge").addEventListener("click", () => {
        modals.openConfirm({
          title: "Confirm Merge Restore",
          message: "Merge records from this backup into your current active mode? Matching IDs will be updated.",
          confirmLabel: "Merge Backup",
          danger: false,
          onConfirm: async () => {
            await apiClient.restoreBackup(pendingBackup, "merge");
            showToast("Backup merged successfully.");
            await onDataChanged();
          },
        });
      });

      document.getElementById("bk-restore-replace").addEventListener("click", () => {
        modals.openConfirm({
          title: "Confirm Full Replace",
          message: "Replace all current records in your active mode with this backup? This cannot be undone.",
          confirmLabel: "Replace All Data",
          danger: true,
          onConfirm: async () => {
            await apiClient.restoreBackup(pendingBackup, "replace");
            showToast("Backup restored (replaced existing data).");
            await onDataChanged();
          },
        });
      });
    } catch {
      pendingBackup = null;
      previewArea.innerHTML = `<div class="notice-banner danger" style="margin:0;"><i data-lucide="alert-circle"></i><div>Could not parse JSON file. Ensure it is a valid FoodWise backup.</div></div>`;
      if (window.lucide?.createIcons) window.lucide.createIcons();
    }
  });
}
