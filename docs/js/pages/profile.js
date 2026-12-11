/**
 * FoodWise 2.0 — Demo Profile & Account Settings Page
 */

import {
  getDemoSession,
  updateDemoProfile,
  getUserInitials,
} from "../auth/demoAuth.js";
import { escapeHtml } from "../utils/formatUtils.js";

export async function renderProfilePage(container, { showToast, onLogout, toggleTheme, getTheme, onProfileUpdated }) {
  const session = getDemoSession();
  const initials = getUserInitials(session?.name);
  const currentTheme = getTheme();

  container.innerHTML = `
    <div class="notice-banner info">
      <i data-lucide="shield-alert"></i>
      <div>
        <strong>Demo Account Notice:</strong> Profile settings apply to your local demonstration session only. Real server-side authentication and per-user database isolation are planned for a future phase.
      </div>
    </div>

    <div class="grid-2">
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="user-circle"></i> Profile Information</h2>
            <p class="card-subtitle">Manage your demonstration profile details</p>
          </div>
          <span class="badge badge-neutral">${session?.isQuickDemo ? "Quick Demo" : "Demo User"}</span>
        </div>
        <div class="card-body">
          <div style="display:flex;align-items:center;gap:14px;margin-bottom:20px;">
            <div class="avatar-circle" style="width:52px;height:52px;font-size:18px;">${escapeHtml(initials)}</div>
            <div>
              <div class="cell-strong" style="font-size:16px;">${escapeHtml(session?.name || "Demo User")}</div>
              <div class="cell-muted">${escapeHtml(session?.email || "demo@foodwise.local")}</div>
            </div>
          </div>

          <form id="profile-edit-form" novalidate>
            <div class="form-group" style="margin-bottom:12px;">
              <label class="form-label" for="prof-name">Display Name</label>
              <input class="form-control" id="prof-name" type="text" value="${escapeHtml(session?.name || "")}" required />
            </div>
            <div class="form-group" style="margin-bottom:14px;">
              <label class="form-label" for="prof-email">Email Address</label>
              <input class="form-control" id="prof-email" type="email" value="${escapeHtml(session?.email || "")}" required />
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Save Profile</button>
          </form>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="sliders-horizontal"></i> Account &amp; Appearance</h2>
            <p class="card-subtitle">Theme preferences and session controls</p>
          </div>
        </div>
        <div class="card-body" style="display:flex;flex-direction:column;gap:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
            <div>
              <div class="cell-strong">Interface Theme</div>
              <div class="cell-muted">Current: ${currentTheme === "dark" ? "Dark Mode" : "Light Mode"}</div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="prof-theme-btn">
              <i data-lucide="${currentTheme === "dark" ? "sun" : "moon"}"></i>
              <span>Switch to ${currentTheme === "dark" ? "Light" : "Dark"}</span>
            </button>
          </div>

          <div style="padding-top:16px;border-top:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;gap:12px;">
            <div>
              <div class="cell-strong">Demo Session</div>
              <div class="cell-muted">Sign out and return to the login screen</div>
            </div>
            <button type="button" class="btn btn-danger btn-sm" id="prof-logout-btn">
              <i data-lucide="log-out"></i>
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  `;

  document.getElementById("profile-edit-form").addEventListener("submit", (e) => {
    e.preventDefault();
    try {
      const updated = updateDemoProfile({
        name: document.getElementById("prof-name").value,
        email: document.getElementById("prof-email").value,
      });
      showToast(`Profile updated for ${updated.name}.`);
      onProfileUpdated(updated);
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("prof-theme-btn").addEventListener("click", () => {
    toggleTheme();
  });

  document.getElementById("prof-logout-btn").addEventListener("click", () => {
    onLogout();
  });
}
