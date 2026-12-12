/**
 * FoodWise 3D — Global Command Palette (Ctrl+K / Cmd+K)
 * Instant search across Pages, Live Inventory Items, and Quick Actions.
 */

import { apiClient } from "../api/apiClient.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

const NAV_COMMANDS = [
  { id: "nav-dashboard", label: "Dashboard", sub: "Overview, 3D Eco-Globe & alerts", icon: "home", route: "dashboard" },
  { id: "nav-pantry3d", label: "3D Pantry Twin", sub: "Interactive 3D storage racks & shelves", icon: "box", route: "pantry3d" },
  { id: "nav-inventory", label: "Inventory", sub: "Food items, FEFO batches & CSV export", icon: "package", route: "inventory" },
  { id: "nav-operations", label: "Operations", sub: "Record Consumed / Discarded & audit log", icon: "clipboard-check", route: "operations" },
  { id: "nav-recipes", label: "Recipes", sub: "3D Flip cards for near-expiry ingredients", icon: "chef-hat", route: "recipes" },
  { id: "nav-reports", label: "Analytics & Reports", sub: "Before/After impact, SDG 12.3 & PDF", icon: "bar-chart-3", route: "reports" },
  { id: "nav-waste", label: "Waste Insights", sub: "Discard reasons & recommendations", icon: "brain-circuit", route: "waste" },
  { id: "nav-forecast", label: "Forecasting", sub: "7-day demand & run-out predictions", icon: "trending-up", route: "forecast" },
  { id: "nav-expiry", label: "Alerts & Expiry Calendar", sub: "Expiry buckets & monthly calendar", icon: "bell", route: "expiry" },
  { id: "nav-restock", label: "Smart Planner", sub: "Rule-based restock orders", icon: "calendar-check-2", route: "restock" },
  { id: "nav-qr", label: "3D QR Label Studio", sub: "Generate & scan batch QR codes", icon: "qr-code", route: "qr" },
  { id: "nav-donations", label: "Food Rescue", sub: "Surplus donations & handovers", icon: "heart-handshake", route: "donations" },
  { id: "nav-shopping", label: "Shopping List", sub: "Pending restock & custom purchases", icon: "shopping-cart", route: "shopping" },
  { id: "nav-backup", label: "Backup & Restore", sub: "JSON / CSV export & restore", icon: "database-backup", route: "backup" },
  { id: "nav-settings", label: "Settings", sub: "Mode, 3D FX, theme & alerts", icon: "settings", route: "settings" },
];

export class CommandPalette {
  constructor({ navigate, modals, toggleTheme, toggle3DFx, startTour, refreshIcons }) {
    this.navigate = navigate;
    this.modals = modals;
    this.toggleTheme = toggleTheme;
    this.toggle3DFx = toggle3DFx;
    this.startTour = startTour;
    this.refreshIcons = refreshIcons;

    this.backdrop = document.getElementById("cmd-backdrop");
    this.input = document.getElementById("cmd-input");
    this.resultsEl = document.getElementById("cmd-results");

    this.itemsCache = [];
    this.flatCommands = [];
    this.selectedIndex = 0;

    if (!this.backdrop || !this.input || !this.resultsEl) return;

    this.backdrop.addEventListener("click", (e) => {
      if (e.target === this.backdrop) this.close();
    });

    this.input.addEventListener("input", () => {
      this.selectedIndex = 0;
      this.renderResults();
    });

    this.input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        this.close();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (this.flatCommands.length > 0) {
          this.selectedIndex = (this.selectedIndex + 1) % this.flatCommands.length;
          this.highlightSelected();
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (this.flatCommands.length > 0) {
          this.selectedIndex =
            (this.selectedIndex - 1 + this.flatCommands.length) % this.flatCommands.length;
          this.highlightSelected();
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        const cmd = this.flatCommands[this.selectedIndex];
        if (cmd) this.execute(cmd);
      }
    });

    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (this.backdrop.hidden) this.open();
        else this.close();
      }
    });
  }

  async open(initialQuery = "") {
    if (!this.backdrop) return;
    this.backdrop.hidden = false;
    this.input.value = initialQuery;
    this.selectedIndex = 0;
    try {
      this.itemsCache = await apiClient.getItems();
    } catch {
      this.itemsCache = [];
    }
    this.renderResults();
    setTimeout(() => this.input.focus(), 20);
  }

  close() {
    if (!this.backdrop) return;
    this.backdrop.hidden = true;
  }

  execute(cmd) {
    this.close();
    cmd.action();
  }

  highlightSelected() {
    const btns = this.resultsEl.querySelectorAll(".cmd-item");
    btns.forEach((btn, idx) => {
      btn.classList.toggle("selected", idx === this.selectedIndex);
      if (idx === this.selectedIndex) {
        btn.scrollIntoView({ block: "nearest" });
      }
    });
  }

  renderResults() {
    const q = this.input.value.trim().toLowerCase();

    const quickActions = [
      {
        id: "qa-add",
        label: "Add New Food Item",
        sub: "Open item creation modal",
        icon: "plus-circle",
        badge: "Action",
        action: () => this.modals.openItemForm(),
      },
      {
        id: "qa-usage",
        label: "Record Consumed / Discarded",
        sub: "Log FEFO usage or food waste",
        icon: "clipboard-check",
        badge: "Action",
        action: () => this.modals.openRecordUsageForm(),
      },
      {
        id: "qa-theme",
        label: "Toggle Dark / Light Theme",
        sub: "Switch color appearance",
        icon: "sun-moon",
        badge: "Theme",
        action: () => this.toggleTheme(),
      },
      {
        id: "qa-3d",
        label: "Cycle 3D Animations Mode",
        sub: "Switch between Full 3D, Subtle 3D, or Off",
        icon: "cuboid",
        badge: "3D FX",
        action: () => this.toggle3DFx(),
      },
      {
        id: "qa-tour",
        label: "Start Expo Guided Tour",
        sub: "Walk through FoodWise features",
        icon: "compass",
        badge: "Guide",
        action: () => this.startTour(),
      },
    ];

    const matchingActions = quickActions.filter(
      (a) => !q || a.label.toLowerCase().includes(q) || a.sub.toLowerCase().includes(q)
    );

    const matchingPages = NAV_COMMANDS.filter(
      (n) => !q || n.label.toLowerCase().includes(q) || n.sub.toLowerCase().includes(q)
    ).map((n) => ({
      ...n,
      badge: "Page",
      action: () => this.navigate(n.route),
    }));

    const matchingItems = this.itemsCache
      .filter(
        (i) =>
          !q ||
          i.name.toLowerCase().includes(q) ||
          (i.category || "").toLowerCase().includes(q) ||
          (i.storageLocation || "").toLowerCase().includes(q)
      )
      .slice(0, q ? 8 : 4)
      .map((i) => ({
        id: `item-${i.id}`,
        label: i.name,
        sub: `${formatQty(i.totalAvailable)} ${i.unit} • ${i.storageLocation || "Main Pantry"}`,
        icon: "package",
        badge: i.stockStatus?.label || "Item",
        action: () => this.modals.openItemDetails(i.id),
      }));

    this.flatCommands = [...matchingActions, ...matchingItems, ...matchingPages];

    if (this.flatCommands.length === 0) {
      this.resultsEl.innerHTML = `<div class="empty-state" style="padding:26px;"><p>No matching pages, actions, or food items.</p></div>`;
      return;
    }

    let runningIdx = 0;
    const renderGroup = (title, list) => {
      if (!list.length) return "";
      const rows = list
        .map((c) => {
          const idx = runningIdx++;
          return `
            <button type="button" class="cmd-item ${idx === this.selectedIndex ? "selected" : ""}" data-cmd-idx="${idx}">
              <div class="cmd-item-left">
                <i data-lucide="${escapeHtml(c.icon)}"></i>
                <div style="min-width:0;">
                  <div class="cell-strong" style="font-size:13.5px;">${escapeHtml(c.label)}</div>
                  <div class="cell-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.sub)}</div>
                </div>
              </div>
              <span class="badge badge-neutral">${escapeHtml(c.badge)}</span>
            </button>
          `;
        })
        .join("");
      return `<div class="cmd-group-label">${escapeHtml(title)}</div>${rows}`;
    };

    this.resultsEl.innerHTML =
      renderGroup("Quick Actions", matchingActions) +
      renderGroup("Inventory Items", matchingItems) +
      renderGroup("Pages", matchingPages);

    this.resultsEl.querySelectorAll("[data-cmd-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cmd = this.flatCommands[Number(btn.dataset.cmdIdx)];
        if (cmd) this.execute(cmd);
      });
    });

    this.refreshIcons();
  }
}
