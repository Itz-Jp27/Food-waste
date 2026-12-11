/**
 * FoodWise 2.0 Application Entry Point
 */

import { apiClient, getLastUpdated } from "./api/apiClient.js";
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
import { renderAuthScreen } from "./pages/auth.js";
import { renderDashboardPage } from "./pages/dashboard.js";
import { renderInventoryPage } from "./pages/inventory.js";
import { renderExpiryPage } from "./pages/expiry.js";
import { renderRecipesPage } from "./pages/recipes.js";
import { renderDonationsPage } from "./pages/donations.js";
import { renderShoppingPage } from "./pages/shopping.js";
import { renderReportsPage } from "./pages/reports.js";
import { renderProfilePage } from "./pages/profile.js";
import { renderSettingsPage, getUiPrefs } from "./pages/settings.js";
import { escapeHtml } from "./utils/formatUtils.js";

const THEME_KEY = "foodwise_theme_v1";

const ROUTES = {
  dashboard: {
    title: "Dashboard",
    subtitle: "Overview of inventory, batch expiry, and waste tracking",
    render: renderDashboardPage,
  },
  inventory: {
    title: "Inventory",
    subtitle: "Search, filter, sort, and manage food items and FEFO batches",
    render: renderInventoryPage,
  },
  expiry: {
    title: "Expiry & Alerts",
    subtitle: "Monitor expiring batches, calendar, and low-stock alerts",
    render: renderExpiryPage,
  },
  recipes: {
    title: "Recipe Suggestions",
    subtitle: "Find recipe ideas for ingredients approaching their recorded expiry date",
    render: renderRecipesPage,
  },
  donations: {
    title: "Food Donations",
    subtitle: "Record surplus food donations and view pickup history",
    render: renderDonationsPage,
  },
  shopping: {
    title: "Smart Shopping List",
    subtitle: "Plan replenishment purchases and avoid duplicate orders",
    render: renderShoppingPage,
  },
  reports: {
    title: "Analytics & Reports",
    subtitle: "Track consumption, waste trends, estimated impact, and audit trail",
    render: renderReportsPage,
  },
  profile: {
    title: "Profile & Account",
    subtitle: "Manage your demonstration profile and session",
    render: renderProfilePage,
  },
  settings: {
    title: "Settings",
    subtitle: "Configure operating mode, preferences, and data backup",
    render: renderSettingsPage,
  },
};

let currentRoute = "dashboard";
let clockTimer = null;

const authShell = document.getElementById("auth-shell");
const authContainer = document.getElementById("auth-container");
const appShell = document.getElementById("app-shell");
const mainContent = document.getElementById("main-content");
const pageTitleEl = document.getElementById("page-title");
const pageSubtitleEl = document.getElementById("page-subtitle");
const navAlertBadge = document.getElementById("nav-alert-badge");
const toastContainer = document.getElementById("toast-container");
const modeDot = document.getElementById("mode-dot");
const modeLabel = document.getElementById("mode-label");

const clockTimeEl = document.getElementById("clock-time");
const clockDateEl = document.getElementById("clock-date");
const lastUpdatedEl = document.getElementById("last-updated-value");

const notifBtn = document.getElementById("notif-btn");
const notifDropdown = document.getElementById("notif-dropdown");
const notifList = document.getElementById("notif-list");
const notifCountBadge = document.getElementById("notif-count-badge");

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

// Theme Management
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
  if (currentRoute === "profile" || currentRoute === "settings") {
    renderCurrentView();
  }
}

// Real-Time Clock & Last Updated
function updateClock() {
  const now = new Date();
  clockTimeEl.textContent = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  clockDateEl.textContent = `${dd}/${mm}/${yyyy}`;
}

function updateLastUpdatedDisplay() {
  const iso = getLastUpdated();
  if (!iso) {
    lastUpdatedEl.textContent = "No edits yet";
    return;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    lastUpdatedEl.textContent = "Just now";
    return;
  }
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  lastUpdatedEl.textContent = `${dd}/${mm} ${time}`;
}

function startClock() {
  if (clockTimer) clearInterval(clockTimer);
  updateClock();
  updateLastUpdatedDisplay();
  clockTimer = setInterval(updateClock, 1000);
}

window.addEventListener("foodwise:last-updated", updateLastUpdatedDisplay);

function updateSidebarUser(session) {
  document.getElementById("sidebar-user-name").textContent = session?.name || "Demo User";
  document.getElementById("sidebar-user-email").textContent = session?.email || "demo@foodwise.local";
  document.getElementById("sidebar-user-initials").textContent = getUserInitials(session?.name);
}

function updateModeIndicator() {
  const mode = getActiveMode();
  const err = getBackendError();
  modeDot.className = "status-dot";
  if (err) {
    modeDot.classList.add("error");
    modeLabel.textContent = "Backend Error";
  } else if (mode === "backend") {
    modeLabel.textContent = "Flask + SQLite";
  } else {
    modeDot.classList.add("demo");
    modeLabel.textContent = "Demo Mode";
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
          route: "inventory",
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
            <span class="badge ${a.badgeClass}">${a.route === "expiry" ? "Expiry" : "Stock"}</span>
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

async function renderCurrentView() {
  const route = ROUTES[currentRoute] || ROUTES.dashboard;
  pageTitleEl.textContent = route.title;
  pageSubtitleEl.textContent = route.subtitle;
  document.title = `${route.title} | FoodWise`;

  document.querySelectorAll(".nav-item[data-nav]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.nav === currentRoute);
  });

  updateModeIndicator();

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
        updateSidebarUser(session);
        renderCurrentView();
      },
    });
  } catch (err) {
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

  await updateNotificationsAndBadges();
  updateModeIndicator();
  refreshIcons();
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
  renderCurrentView();
}

function handleLogout() {
  logoutDemo();
  currentRoute = "dashboard";
  history.replaceState(null, "", "#dashboard");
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
  updateSidebarUser(session);
  startClock();
  await resolveMode();
  await renderCurrentView();
}

const modals = new ModalManager({
  onDataChanged,
  showToast,
  refreshIcons,
});

// Global Event Listeners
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
document.getElementById("sidebar-user-btn").addEventListener("click", () => navigate("profile"));
document.getElementById("sidebar-logout-btn").addEventListener("click", handleLogout);

document.getElementById("topbar-add-item-btn").addEventListener("click", () => modals.openItemForm());
document.getElementById("topbar-usage-btn").addEventListener("click", () => modals.openRecordUsageForm());
document.getElementById("theme-toggle-btn").addEventListener("click", toggleTheme);

// Notification dropdown toggle
notifBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  notifDropdown.hidden = !notifDropdown.hidden;
});
document.addEventListener("click", (e) => {
  if (!notifDropdown.hidden && !notifDropdown.contains(e.target) && e.target !== notifBtn) {
    notifDropdown.hidden = true;
  }
});
document.getElementById("notif-view-all-btn").addEventListener("click", () => {
  notifDropdown.hidden = true;
  navigate("expiry");
});

document.getElementById("reset-demo-btn").addEventListener("click", () => {
  modals.openConfirm({
    title: "Restore Demo Data",
    message: `Restore the initial sample data in ${
      getActiveMode() === "backend" ? "the SQLite database" : "Demo Mode (localStorage)"
    }? Any custom changes in this mode will be replaced.`,
    confirmLabel: "Restore Demo Data",
    danger: true,
    onConfirm: async () => {
      await apiClient.resetDemoData();
      showToast("Demo data has been restored.");
      await onDataChanged();
    },
  });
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

// Scroll Progress Bar & Back-to-Top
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
