/**
 * FoodWise — Demo QR Scanner (Future Integration Preview)
 * Demonstrates how QR-based batch identification could work in a future version.
 * Does NOT modify actual inventory or database records.
 */

import { offsetDateISO, formatDateDisplay } from "../utils/dateUtils.js";

export async function renderQrScannerPage(container, { showToast, navigate }) {
  const sampleExpiry = formatDateDisplay(offsetDateISO(45));

  container.innerHTML = `
    <div class="page-enter">
      <div class="notice-banner info" role="note">
        <i data-lucide="info"></i>
        <div>
          <strong>Future Integration Preview (Demo Only):</strong> This interactive Demo QR Scanner illustrates how QR batch labels can identify stock in a future FoodWise release. Scanning here displays sample data and does not modify your inventory.
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="qr-code"></i> Demo QR Scanner</h2>
              <p class="card-subtitle">Click &ldquo;Scan Demo QR&rdquo; to simulate scanning a batch label</p>
            </div>
            <span class="badge badge-neutral">Preview</span>
          </div>
          <div class="card-body" style="text-align:center;">
            <div class="qr-scanner-frame" id="qr-frame">
              <div class="qr-laser" aria-hidden="true"></div>
              <!-- Sample QR SVG -->
              <svg width="168" height="168" viewBox="0 0 21 21" fill="#0f172a" aria-label="Sample Demo QR Code">
                <rect width="21" height="21" fill="#ffffff"/>
                <path d="M1,1 h7 v7 h-7 z M2,2 v5 h5 v-5 z M3,3 h3 v3 h-3 z"/>
                <path d="M13,1 h7 v7 h-7 z M14,2 v5 h5 v-5 z M15,3 h3 v3 h-3 z"/>
                <path d="M1,13 h7 v7 h-7 z M2,14 v5 h5 v-5 z M3,15 h3 v3 h-3 z"/>
                <rect x="9" y="2" width="1" height="1"/><rect x="11" y="2" width="1" height="2"/>
                <rect x="9" y="5" width="2" height="1"/><rect x="10" y="7" width="1" height="2"/>
                <rect x="2" y="9" width="2" height="1"/><rect x="5" y="9" width="3" height="1"/>
                <rect x="9" y="9" width="3" height="3"/><rect x="13" y="9" width="2" height="1"/>
                <rect x="17" y="9" width="2" height="2"/><rect x="9" y="13" width="2" height="2"/>
                <rect x="12" y="13" width="3" height="1"/><rect x="16" y="13" width="3" height="2"/>
                <rect x="10" y="16" width="2" height="2"/><rect x="13" y="17" width="2" height="2"/>
                <rect x="17" y="17" width="2" height="2"/>
              </svg>
            </div>

            <button type="button" class="btn btn-primary" id="scan-demo-qr-btn">
              <i data-lucide="scan-line"></i>
              <span>Scan Demo QR</span>
            </button>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title"><i data-lucide="package-check"></i> Scanned Batch Result</h2>
              <p class="card-subtitle">Sample batch details decoded from the demo QR label</p>
            </div>
          </div>
          <div class="card-body" id="qr-result-body">
            <div class="empty-state">
              <i data-lucide="scan"></i>
              <h3>Ready to Scan</h3>
              <p>Click <strong>Scan Demo QR</strong> on the left to preview how batch details appear.</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  `;

  const frame = document.getElementById("qr-frame");
  const btn = document.getElementById("scan-demo-qr-btn");
  const resultBody = document.getElementById("qr-result-body");

  btn.addEventListener("click", () => {
    btn.disabled = true;
    btn.innerHTML = `<span>Scanning...</span>`;
    frame.classList.add("scanning");

    setTimeout(() => {
      frame.classList.remove("scanning");
      btn.disabled = false;
      btn.innerHTML = `<i data-lucide="scan-line"></i><span>Scan Demo QR Again</span>`;

      resultBody.innerHTML = `
        <div class="page-enter">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
            <div>
              <div class="cell-muted">Sample Batch Identified</div>
              <h3 style="margin:2px 0 0;font-size:18px;">Rice</h3>
            </div>
            <span class="badge badge-normal">Normal (Sample Data)</span>
          </div>

          <div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:12px;padding:14px;background:var(--bg-subtle);border:1px solid var(--border-color);border-radius:8px;margin-bottom:14px;">
            <div><div class="cell-muted">Batch ID</div><div class="cell-strong">DEMO-RICE-001</div></div>
            <div><div class="cell-muted">Quantity</div><div class="cell-strong">20 kg</div></div>
            <div><div class="cell-muted">Recorded Expiry</div><div class="cell-strong">${sampleExpiry}</div></div>
            <div><div class="cell-muted">Storage Location</div><div class="cell-strong">Dry Pantry</div></div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="qr-goto-inv">Open Real Inventory</button>
          </div>
        </div>
      `;

      document.getElementById("qr-goto-inv")?.addEventListener("click", () => navigate("inventory"));
      if (window.lucide?.createIcons) window.lucide.createIcons();
      showToast("Demo QR scanned: Rice (DEMO-RICE-001).");
    }, 950);
  });
}
