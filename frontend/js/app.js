/**
 * FoodWise Frontend Application Entry Point
 */

import { apiClient } from "./api/apiClient.js";
import {
  resolveMode,
  getActiveMode,
  getBackendError,
} from "./api/modeManager.js";
import { ModalManager } from "./components/modals.js";
import { renderDashboardPage } from "./pages/dashboard.js";
import { renderInventoryPage } from "./pages/inventory.js";
import { renderExpiryPage } from "./pages/expiry.js";
import { renderRecipesPage } from "./pages/recipes.js";
import { renderReportsPage } from "./pages/reports.js";
import { renderSettingsPage } from "./pages/settings.js";
import { escapeHtml } from "./utils/formatUtils.js";

const ROUTES = {
  dashboard: {
    title: "Dashboard",
    subtitle: "Overview of inventory, batch expiry, and waste tracking",
    render: renderDashboardPage,
  },
  inventory: {
    title: "Inventory",
    subtitle: "Search, filter, and manage food items and FEFO batches",
    render: renderInventoryPage,
  },
  expiry: {
    title: "Expiry & Alerts",
    subtitle: "Monitor expiring batches, expired items, and low-stock alerts",
    render: renderExpiryPage,
  },
  recipes: {
    title: "Recipe Suggestions",
    subtitle: "Find recipe ideas for ingredients approaching their recorded expiry date",
    render: renderRecipesPage,
  },
  reports: {
    title: "Reports",
    subtitle: "Track consumption, food waste percentage, and monthly trends",
    render: renderReportsPage,
  },
  settings: {
    title: "Settings",
    subtitle: "Configure operating mode, expiry alert window, and demo data",
    render: renderSettingsPage,
  },
};

let currentRoute = "dashboard";

const appShell = document.getElementById("app-shell");
const mainContent = document.getElementById("main-content");
const pageTitleEl = document.getElementById("page-title");
const pageSubtitleEl = document.getElementById("page-subtitle");
const navAlertBadge = document.getElementById("nav-alert-badge");
const toastContainer = document.getElementById("toast-container");
const modeDot = document.getElementById("mode-dot");
const modeLabel = document.getElementById("mode-label");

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

async function updateAlertBadge() {
  try {
    const dash = await apiClient.getDashboard();
    const alertCount =
      dash.summary.expiringSoonCount + dash.summary.expiredBatchesCount;
    if (alertCount > 0) {
      navAlertBadge.textContent = String(alertCount);
      navAlertBadge.hidden = false;
    } else {
      navAlertBadge.hidden = true;
    }
  } catch {
    navAlertBadge.hidden = true;
  }
}

async function renderCurrentView() {
  const route = ROUTES[currentRoute] || ROUTES.dashboard;
  pageTitleEl.textContent = route.title;
  pageSubtitleEl.textContent = route.subtitle;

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

  await updateAlertBadge();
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

const modals = new ModalManager({
  onDataChanged,
  showToast,
  refreshIcons,
});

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

document.getElementById("topbar-add-item-btn").addEventListener("click", () => {
  modals.openItemForm();
});
document.getElementById("topbar-usage-btn").addEventListener("click", () => {
  modals.openRecordUsageForm();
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

async function bootstrap() {
  const initialHash = window.location.hash.replace("#", "");
  if (ROUTES[initialHash]) {
    currentRoute = initialHash;
  }
  await resolveMode();
  await renderCurrentView();
}

bootstrap();
