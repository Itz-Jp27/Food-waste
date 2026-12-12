/**
 * FoodWise — 1-Click Expo Guided Tour
 * Walks Expo judges through the 8-step FoodWise workflow cleanly.
 */

const TOUR_STEPS = [
  {
    route: "dashboard",
    title: "1. 3D Dashboard Overview",
    desc: "Interactive 3D Eco-Globe, 3D perspective tilt KPI cards, Waste Analytics, Quick Actions, Priority Alerts, and 3D Flip Recipe Cards.",
  },
  {
    route: "pantry3d",
    title: "2. 3D Pantry & Storage Twin",
    desc: "Orbit and zoom your storage racks in 3D, spot expiring crates by color, and consume or inspect FEFO batches directly.",
  },
  {
    route: "inventory",
    title: "3. Inventory & FEFO Batches",
    desc: "Manage food items, storage locations, search/sort/filter, CSV export, and inspect FEFO-sorted batches per item.",
  },
  {
    route: "expiry",
    title: "4. Smart Expiry & Calendar",
    desc: "Track Today, Tomorrow, 3-day, 7-day, and past-expiry batches with a visual Expiry Calendar and configurable alert window.",
  },
  {
    route: "restock",
    title: "5. Smart Restock Planner",
    desc: "Transparent rule-based restock calculations comparing usable stock, minimum stock, pending purchases, and consumption history.",
  },
  {
    route: "recipes",
    title: "6. 3D Near-Expiry Recipe Cards",
    desc: "3D flip cards for near-expiry ingredients with zero-waste prep checklists, favorites, and YouTube recipe search.",
  },
  {
    route: "donations",
    title: "7. Food Donations & Rescue",
    desc: "Record surplus food donations, recipient organizations, pickup status, and donation history.",
  },
  {
    route: "qr",
    title: "8. 3D QR Label Studio",
    desc: "Generate 3D hologram QR labels for any batch, simulate scanning, and jump straight to FEFO inspection or usage logging.",
  },
  {
    route: "reports",
    title: "9. Before & After Waste Analytics",
    desc: "Compare two date periods to measure waste reduction, view category charts, export CSV/PDF, or undo usage entries.",
  },
];

export function startExpoGuidedTour({ modals, navigate }) {
  let stepIdx = 0;

  const renderStep = () => {
    const step = TOUR_STEPS[stepIdx];
    navigate(step.route);

    modals.open({
      title: `Expo Guided Tour (${stepIdx + 1} / ${TOUR_STEPS.length})`,
      html: `
        <div class="page-enter">
          <div style="display:flex;gap:4px;margin-bottom:14px;">
            ${TOUR_STEPS.map(
              (_, i) =>
                `<div style="flex:1;height:5px;border-radius:3px;background:${
                  i <= stepIdx ? "#1b5e3a" : "var(--bg-subtle)"
                };"></div>`
            ).join("")}
          </div>
          <h3 style="margin:0 0 8px;font-size:17px;">${step.title}</h3>
          <p style="margin:0 0 18px;color:var(--text-secondary);">${step.desc}</p>
          <div class="form-actions" style="justify-content:space-between;">
            <button type="button" class="btn btn-secondary btn-sm" id="tour-prev-btn" ${stepIdx === 0 ? "disabled" : ""}>
              Previous
            </button>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-ghost btn-sm" id="tour-close-btn">End Tour</button>
              <button type="button" class="btn btn-primary btn-sm" id="tour-next-btn">
                ${stepIdx === TOUR_STEPS.length - 1 ? "Finish Tour" : "Next Step"}
              </button>
            </div>
          </div>
        </div>
      `,
    });

    document.getElementById("tour-close-btn").addEventListener("click", () => modals.close());
    document.getElementById("tour-prev-btn").addEventListener("click", () => {
      if (stepIdx > 0) {
        stepIdx -= 1;
        renderStep();
      }
    });
    document.getElementById("tour-next-btn").addEventListener("click", () => {
      if (stepIdx < TOUR_STEPS.length - 1) {
        stepIdx += 1;
        renderStep();
      } else {
        modals.close();
      }
    });
  };

  renderStep();
}
