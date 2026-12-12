/**
 * FoodWise 2.0 Application Entry Point
 */

import { apiClient } from "./api/apiClient.js";
import {
  resolveMode,
  getActiveMode,
  getBackendError,
} from "./api/modeManager.js";
import {
  getDemoSession,
  logoutDemo,
  getUserInitials,
} from "./auth/demoAuth.js";
import { ModalManager } from "./components/modals.js";
import { startExpoGuidedTour } from "./components/tour.js";
import { CommandPalette } from "./components/commandPalette.js";
import { init3DTilt, get3DFxMode, set3DFxMode, apply3DFxAttribute } from "./components/tilt3d.js";
import { destroyAllScenes } from "./components/scene3d.js";
import { renderAuthScreen } from "./pages/auth.js";
import { renderDashboardPage, getDynamicGreeting } from "./pages/dashboard.js";
import { renderPantry3DPage } from "./pages/pantry3d.js";
import { renderInventoryPage } from "./pages/inventory.js";
import { renderOperationsPage } from "./pages/operations.js";
import { renderExpiryPage } from "./pages/expiry.js";
import { renderRecipesPage } from "./pages/recipes.js";
import { renderRestockPage } from "./pages/restock.js";
import { renderQrScannerPage } from "./pages/qrScanner.js";
import { renderDonationsPage } from "./pages/donations.js";
import { renderShoppingPage } from "./pages/shopping.js";
import { renderReportsPage } from "./pages/reports.js";
import { renderWasteInsightsPage } from "./pages/wasteInsights.js";
import { renderForecastingPage } from "./pages/forecasting.js";
import { renderBackupPage } from "./pages/backup.js";
import { renderProfilePage } from "./pages/profile.js";
import { renderSettingsPage, getUiPrefs } from "./pages/settings.js";
import { escapeHtml } from "./utils/formatUtils.js";

const THEME_KEY = "foodwise_theme_v1";

const ROUTES = {
  dashboard: { title: "Dashboard", render: renderDashboardPage },
  pantry3d: { title: "3D Pantry Twin", render: renderPantry3DPage },
  inventory: { title: "Inventory", render: renderInventoryPage },
  operations: { title: "Operations", render: renderOperationsPage },
  expiry: { title: "Alerts & Expiry", render: renderExpiryPage },
  recipes: { title: "Recipes", render: renderRecipesPage },
  restock: { title: "Smart Restock Planner", render: renderRestockPage },
  qr: { title: "Demo QR Scanner", render: renderQrScannerPage },
  donations: { title: "Donations", render: renderDonationsPage },
  shopping: { title: "Shopping List", render: renderShoppingPage },
  reports: { title: "Analytics & Reports", render: renderReportsPage },
  waste: { title: "Waste Reason Intelligence", render: renderWasteInsightsPage },
  forecast: { title: "Consumption Forecasting", render: renderForecastingPage },
  backup: { title: "Backup & Restore", render: renderBackupPage },
  profile: { title: "Profile & Account", render: renderProfilePage },
  settings: { title: "Settings", render: renderSettingsPage },
};

let currentRoute = "dashboard";
let clockTimer = null;
let renderToken = 0;

const authShell = document.getElementById("auth-shell");
const authContainer = document.getElementById("auth-container");
const appShell = document.getElementById("app-shell");
const mainContent = document.getElementById("main-content");
const navAlertBadge = document.getElementById("nav-alert-badge");
const toastContainer = document.getElementById("toast-container");
const modeDot = document.getElementById("mode-dot");
const modeLabel = document.getElementById("mode-label");

const clockTimeEl = document.getElementById("clock-time");
const clockDateDayEl = document.getElementById("clock-date-day");
const mobileClockTimeEl = document.getElementById("mobile-clock-time");
const mobileClockDateEl = document.getElementById("mobile-clock-date");

const notifBtn = document.getElementById("notif-btn");
const notifDropdown = document.getElementById("notif-dropdown");
const notifList = document.getElementById("notif-list");
const notifCountBadge = document.getElementById("notif-count-badge");

const profileBtn = document.getElementById("header-profile-btn");
const profileDropdown = document.getElementById("profile-dropdown");

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

function showToast(message, type = "success") {
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <i data-lucide="${type === "error" ? "alert-circle" : "check-circle-2"}"></i>
    <span>${escapeHtml(message)}</span>
  `;
  toastContainer.appendChild(toast);
  refreshIcons();
  setTimeout(() => toast.remove(), 4000);
}

function getTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function applyTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem(THEME_KEY, next);
  const iconEl = document.getElementById("theme-toggle-icon");
  if (iconEl) {
    iconEl.setAttribute("data-lucide", next === "dark" ? "sun" : "moon");
    refreshIcons();
  }
}

function toggleTheme() {
  applyTheme(getTheme() === "dark" ? "light" : "dark");
  if (currentRoute === "profile" || currentRoute === "settings" || currentRoute === "pantry3d") {
    renderCurrentView();
  }
}

function updateFxButtonUi() {
  const mode = apply3DFxAttribute();
  const btn = document.getElementById("fx-toggle-btn");
  const label = document.getElementById("fx-toggle-label");
  if (label) {
    label.textContent = mode === "full" ? "3D: Full" : mode === "subtle" ? "3D: Subtle" : "3D: Off";
  }
  if (btn) {
    btn.classList.toggle("active", mode !== "off");
  }
}

function cycle3DFx() {
  const cur = get3DFxMode();
  const next = cur === "full" ? "subtle" : cur === "subtle" ? "off" : "full";
  set3DFxMode(next);
  updateFxButtonUi();
  showToast(`3D Animations: ${next.toUpperCase()}`);
  renderCurrentView();
}

// Live Glassmorphism Clock & Dynamic Greeting Sync
function updateClock() {
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const dayStr = now.toLocaleDateString("en-US", { weekday: "short" });
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  const dateDayStr = `${dayStr}, ${dd}/${mm}/${yyyy}`;

  if (clockTimeEl) clockTimeEl.textContent = timeStr;
  if (clockDateDayEl) clockDateDayEl.textContent = dateDayStr;
  if (mobileClockTimeEl) mobileClockTimeEl.textContent = timeStr;
  if (mobileClockDateEl) mobileClockDateEl.textContent = dateDayStr;

  const greetingEl = document.getElementById("dashboard-greeting");
  if (greetingEl) {
    const session = getDemoSession();
    greetingEl.textContent = getDynamicGreeting(session?.name);
  }
}

function startClock() {
  if (clockTimer) clearInterval(clockTimer);
  updateClock();
  clockTimer = setInterval(updateClock, 1000);
}

function updateHeaderUser(session) {
  const name = session?.name || "Demo User";
  const email = session?.email || "demo@foodwise.local";
  const initials = getUserInitials(name);

  document.getElementById("header-user-name").textContent = name;
  document.getElementById("header-user-initials").textContent = initials;
  document.getElementById("dropdown-user-name").textContent = name;
  document.getElementById("dropdown-user-email").textContent = email;
}

function updateModeIndicator() {
  const mode = getActiveMode();
  const err = getBackendError();
  const restoreBtn = document.getElementById("menu-restore-btn");
  modeDot.className = "status-dot";
  if (err) {
    modeDot.classList.add("error");
    modeLabel.textContent = "Backend Error";
  } else if (mode === "backend") {
    modeLabel.textContent = "Flask + SQLite";
    if (restoreBtn) {
      restoreBtn.disabled = true;
      restoreBtn.style.opacity = "0.5";
      restoreBtn.title = "Reset Demo Data is disabled in Backend Mode";
    }
  } else {
    modeDot.classList.add("demo");
    modeLabel.textContent = "Demo Mode (Sample)";
    if (restoreBtn) {
      restoreBtn.disabled = false;
      restoreBtn.style.opacity = "1";
      restoreBtn.title = "Reset Demo Data";
    }
  }
}

async function updateNotificationsAndBadges() {
  try {
    const dash = await apiClient.getDashboard();
    const prefs = getUiPrefs();
    const alerts = [];

    if (prefs.notifyExpiry) {
      for (const b of dash.attentionBatches || []) {
        alerts.push({
          title: `${b.itemName} (${b.id})`,
          sub: b.expiryStatus.label,
          badgeClass: b.expiryStatus.badgeClass,
          route: "expiry",
        });
      }
    }
    if (prefs.notifyLowStock) {
      for (const item of dash.lowStockItems || []) {
        alerts.push({
          title: `${item.name} — ${item.totalAvailable} ${item.unit}`,
          sub: item.stockStatus.label,
          badgeClass: item.stockStatus.badgeClass,
          route: "restock",
        });
      }
    }

    const expiryAlertCount =
      dash.summary.expiringSoonCount + dash.summary.expiredBatchesCount;
    if (expiryAlertCount > 0) {
      navAlertBadge.textContent = String(expiryAlertCount);
      navAlertBadge.hidden = false;
    } else {
      navAlertBadge.hidden = true;
    }

    if (alerts.length > 0) {
      notifCountBadge.textContent = String(alerts.length);
      notifCountBadge.hidden = false;
      notifList.innerHTML = alerts
        .map(
          (a) => `
          <div class="notif-item" data-notif-route="${a.route}">
            <div style="flex:1;min-width:0;">
              <div class="cell-strong" style="font-size:13px;">${escapeHtml(a.title)}</div>
              <div class="cell-muted">${escapeHtml(a.sub)}</div>
            </div>
            <span class="badge ${a.badgeClass}">${a.route === "expiry" ? "Expiry" : "Restock"}</span>
          </div>
        `
        )
        .join("");

      notifList.querySelectorAll("[data-notif-route]").forEach((el) => {
        el.addEventListener("click", () => {
          notifDropdown.hidden = true;
          navigate(el.dataset.notifRoute);
        });
      });
    } else {
      notifCountBadge.hidden = true;
      notifList.innerHTML = `<div class="empty-state" style="padding:20px;"><p style="margin:0;">No active alerts right now.</p></div>`;
    }
  } catch {
    navAlertBadge.hidden = true;
    notifCountBadge.hidden = true;
  }
}

function showLoadingSkeleton(routeKey) {
  const label = ROUTES[routeKey]?.title || "FoodWise";
  mainContent.innerHTML = `
    <div class="food-loader-wrap" aria-busy="true" aria-label="Loading ${escapeHtml(label)}">
      <div class="food-loader-banner">
        <span class="food-loader-leaf"><i data-lucide="leaf"></i></span>
        <span>Loading ${escapeHtml(label)}...</span>
      </div>
      <div class="kpi-grid-4">
        ${Array(4)
          .fill(`<div class="stat-card"><div class="skeleton-line" style="width:55%;"></div><div class="skeleton-line" style="height:24px;width:40%;"></div></div>`)
          .join("")}
      </div>
      <div class="card" style="padding:20px;display:flex;flex-direction:column;gap:12px;">
        <div class="skeleton-line" style="width:35%;"></div>
        <div class="skeleton-line" style="height:140px;width:100%;"></div>
      </div>
    </div>
  `;
  refreshIcons();
}

async function renderCurrentView() {
  const token = ++renderToken;
  const route = ROUTES[currentRoute] || ROUTES.dashboard;
  document.title = `${route.title} | FoodWise`;

  document.querySelectorAll(".nav-item[data-nav]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.nav === currentRoute);
  });

  updateModeIndicator();
  destroyAllScenes();

  // Only show skeleton if async fetch takes > 75ms (no artificial delay)
  let skeletonTimer = setTimeout(() => {
    if (token === renderToken) showLoadingSkeleton(currentRoute);
  }, 75);

  try {
    await route.render(mainContent, {
      modals,
      showToast,
      navigate,
      onDataChanged,
      refreshIcons,
      toggleTheme,
      getTheme,
      onLogout: handleLogout,
      onProfileUpdated: (session) => {
        updateHeaderUser(session);
        renderCurrentView();
      },
    });
    clearTimeout(skeletonTimer);
    if (token !== renderToken) return;
  } catch (err) {
    clearTimeout(skeletonTimer);
    if (token !== renderToken) return;
    updateModeIndicator();
    mainContent.innerHTML = `
      <div class="notice-banner danger" role="alert">
        <i data-lucide="alert-circle"></i>
        <div>
          <strong>Connection Error:</strong> ${escapeHtml(err.message || "Unable to load data.")}
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="err-retry-btn">Retry</button>
            <button type="button" class="btn btn-primary btn-sm" id="err-settings-btn">Open Settings</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById("err-retry-btn")?.addEventListener("click", () => renderCurrentView());
    document.getElementById("err-settings-btn")?.addEventListener("click", () => navigate("settings"));
  }

  if (token !== renderToken) return;
  await updateNotificationsAndBadges();
  updateModeIndicator();
  refreshIcons();
  init3DTilt(mainContent);
}

async function onDataChanged() {
  await renderCurrentView();
}

function navigate(routeKey) {
  if (!ROUTES[routeKey]) return;
  currentRoute = routeKey;
  if (window.location.hash !== `#${routeKey}`) {
    history.replaceState(null, "", `#${routeKey}`);
  }
  appShell.classList.remove("mobile-sidebar-open");
  window.scrollTo({ top: 0, behavior: "instant" });
  renderCurrentView();
}

function handleLogout() {
  logoutDemo();
  currentRoute = "dashboard";
  history.replaceState(null, "", "#dashboard");
  profileDropdown.hidden = true;
  showToast("Signed out of demo session.");
  showAuthGate();
}

function showAuthGate() {
  appShell.hidden = true;
  authShell.hidden = false;
  document.title = "Sign In | FoodWise";
  renderAuthScreen(authContainer, {
    showToast,
    refreshIcons,
    onAuthenticated: async (session) => {
      await enterAuthenticatedApp(session);
    },
  });
}

async function enterAuthenticatedApp(session) {
  authShell.hidden = true;
  appShell.hidden = false;
  updateHeaderUser(session);
  startClock();
  await resolveMode();
  await renderCurrentView();
}

const modals = new ModalManager({
  onDataChanged,
  showToast,
  refreshIcons,
});

// Sidebar & Nav
document.querySelectorAll("[data-nav]").forEach((el) => {
  el.addEventListener("click", (e) => {
    e.preventDefault();
    const target = el.dataset.nav;
    if (
      target === "dashboard" &&
      appShell.classList.contains("sidebar-collapsed") &&
      el.classList.contains("brand")
    ) {
      appShell.classList.remove("sidebar-collapsed");
      return;
    }
    navigate(target);
  });
});

document.getElementById("sidebar-collapse-btn").addEventListener("click", () => {
  appShell.classList.toggle("sidebar-collapsed");
});
document.getElementById("mobile-menu-btn").addEventListener("click", () => {
  appShell.classList.toggle("mobile-sidebar-open");
});
document.getElementById("sidebar-backdrop").addEventListener("click", () => {
  appShell.classList.remove("mobile-sidebar-open");
});

// Header Controls
document.getElementById("topbar-add-item-btn").addEventListener("click", () => modals.openItemForm());
document.getElementById("expo-tour-btn").addEventListener("click", () => startExpoGuidedTour({ modals, navigate }));
document.getElementById("theme-toggle-btn").addEventListener("click", toggleTheme);
document.getElementById("fx-toggle-btn")?.addEventListener("click", cycle3DFx);
window.addEventListener("foodwise:3dfx-changed", () => updateFxButtonUi());

const commandPalette = new CommandPalette({
  navigate,
  modals,
  toggleTheme,
  toggle3DFx: cycle3DFx,
  startTour: () => startExpoGuidedTour({ modals, navigate }),
  refreshIcons,
});
window.addEventListener("foodwise:open-cmd", () => commandPalette.open());

// Header Search
document.getElementById("header-search-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = document.getElementById("header-search-input").value.trim();
  if (!q) return;
  navigate("inventory");
  setTimeout(() => {
    const invSearch = document.getElementById("inv-search-input");
    if (invSearch) {
      invSearch.value = q;
      invSearch.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }, 120);
});

// Profile Dropdown
profileBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  notifDropdown.hidden = true;
  const nextHidden = !profileDropdown.hidden;
  profileDropdown.hidden = nextHidden;
  profileBtn.setAttribute("aria-expanded", String(!nextHidden));
});
document.getElementById("menu-profile-btn").addEventListener("click", () => {
  profileDropdown.hidden = true;
  navigate("profile");
});
document.getElementById("menu-settings-btn").addEventListener("click", () => {
  profileDropdown.hidden = true;
  navigate("settings");
});
document.getElementById("menu-restore-btn").addEventListener("click", () => {
  profileDropdown.hidden = true;
  if (getActiveMode() === "backend") {
    showToast("Reset Demo Data is disabled in Backend Mode to protect SQLite records.", "error");
    return;
  }
  modals.openConfirm({
    title: "Reset Demo Data",
    message: "Restore the initial 40-ingredient sample dataset in Demo Mode (localStorage)? Backend SQLite records are not affected.",
    confirmLabel: "Reset Demo Data",
    danger: true,
    onConfirm: async () => {
      await apiClient.resetDemoData();
      showToast("Demo data has been reset.");
      await onDataChanged();
    },
  });
});
document.getElementById("menu-logout-btn").addEventListener("click", handleLogout);

// Notification Dropdown
notifBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  profileDropdown.hidden = true;
  notifDropdown.hidden = !notifDropdown.hidden;
});
document.addEventListener("click", (e) => {
  if (!notifDropdown.hidden && !notifDropdown.contains(e.target) && e.target !== notifBtn) {
    notifDropdown.hidden = true;
  }
  if (!profileDropdown.hidden && !profileDropdown.contains(e.target) && !profileBtn.contains(e.target)) {
    profileDropdown.hidden = true;
    profileBtn.setAttribute("aria-expanded", "false");
  }
});
document.getElementById("notif-view-all-btn").addEventListener("click", () => {
  notifDropdown.hidden = true;
  navigate("expiry");
});

// Help / FAQ & Safety modals
document.getElementById("floating-help-btn").addEventListener("click", () => modals.openFaqModal());
document.getElementById("footer-faq-btn").addEventListener("click", () => modals.openFaqModal());
document.getElementById("footer-safety-btn").addEventListener("click", () => {
  modals.open({
    title: "Date Tracking & Food Safety Disclaimer",
    html: `
      <p style="margin:0 0 12px;color:var(--text-secondary);">
        FoodWise only tracks user-entered purchase and expiry dates and computes status indicators from those dates.
      </p>
      <p style="margin:0;color:var(--text-secondary);">
        FoodWise does not inspect food quality or establish whether any food item is safe to consume. Always follow standard kitchen and food safety practices.
      </p>
    `,
  });
});

// Scroll Progress & Back-to-Top
const scrollProgress = document.getElementById("scroll-progress");
const backToTopBtn = document.getElementById("back-to-top-btn");
window.addEventListener("scroll", () => {
  const scrollTop = window.scrollY;
  const docH = document.documentElement.scrollHeight - window.innerHeight;
  const pct = docH > 0 ? Math.min(100, Math.round((scrollTop / docH) * 100)) : 0;
  scrollProgress.style.width = `${pct}%`;
  backToTopBtn.hidden = scrollTop < 260;
});
backToTopBtn.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// Bootstrap
async function bootstrap() {
  applyTheme(localStorage.getItem(THEME_KEY) || "light");
  updateFxButtonUi();
  const initialHash = window.location.hash.replace("#", "");
  if (ROUTES[initialHash]) {
    currentRoute = initialHash;
  }

  const session = getDemoSession();
  if (!session) {
    showAuthGate();
    return;
  }
  await enterAuthenticatedApp(session);
}

bootstrap();
