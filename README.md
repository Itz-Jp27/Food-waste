# FoodWise 2.0 — Food Waste Reduction & Expiry Management System

FoodWise 2.0 is a complete, responsive food inventory, batch expiry, donation, and waste analytics web application built for grocery shops, food stores, and college canteens.

**Live Demo (GitHub Pages):** `https://itz-jp27.github.io/Food-waste/` (`main` branch → `/docs`)

## Key Features

- **Demo Authentication System (Client-Side Demo Only):**
  - **Quick Demo Login (`Explore Demo`)** for instant Expo walkthroughs without credentials.
  - **Demo Registration & Login** with password visibility toggles, password strength indicator, simulated Forgot Password flow, and Profile & Account Settings.
  - Kept strictly isolated from future Flask backend authentication (`frontend/js/auth/demoAuth.js`).
- **Dashboard & Live Widgets:**
  - Animated summary counters, Expiry Overview, Category-Wise Analytics, Monthly Waste Trend (Chart.js), Recent Activity, Priority Attention Queue (FEFO), Real-Time Clock, `Last Updated` timestamp, Notification Center, and Dark/Light Theme toggle.
- **Inventory & FEFO Batch Management:**
  - Add/Edit/Delete items with storage locations, multiple batches per item, search, category/expiry filters, sorting, and CSV export.
- **Smart Expiry Tracking & Calendar:**
  - Today, Tomorrow, 3-day, 7-day, and Past Recorded Expiry Date buckets, visual **Expiry Calendar**, configurable alert window, and zero-quantity batch exclusion.
- **Usage, Waste & Audit Trail:**
  - Record `Consumed` or `Discarded` quantities against specific batches with waste reasons, date filters, and **Undo** with audit trail.
- **Recipe Suggestions:**
  - Prioritizes non-expired near-expiry ingredients with categories, estimated prep time, prep checklist, favorites, and YouTube / Allrecipes search links.
- **Waste Reason Intelligence (`wasteInsights.js`):** Tracks discard reasons (`Expired`, `Overstocking`, `Damaged`, `Spoiled or rejected`, `Poor storage`, `Other`), distribution charts, monthly trends, and transparent rule-based recommendations.
- **Consumption Forecasting (`forecasting.js`):** Transparent rule-based daily consumption rate, estimated days remaining, 7-day demand projection, and overstock/run-out alerts.
- **Backup & Restore (`backup.js`):** Full JSON backup (with metadata & version), per-dataset CSV exports, JSON validation, record preview, and Merge/Replace confirmation (Demo Mode and Backend Mode kept separate).
- **Food Rescue Management (`donations.js`):** Surplus batch selection, quantity validation, 5 statuses (`Available`, `Reserved`, `Pending collection`, `Completed`, `Cancelled`), atomic inventory deduction & cancellation restoration, and monthly rescue trends.
- **Advanced Reporting & PDF Export (`reports.js`):** 5 report categories (Inventory, Food Waste & Before/After, Consumption, Donation, Sustainability Impact with SDG 12.3), full filters, CSV export, and Print-to-PDF.
- **Smart Restock Planner & Demo QR Scanner (`restock.js`, `qrScanner.js`):** Transparent restock formulas and interactive Demo QR batch preview.

> **Food Safety Disclaimer:** FoodWise only tracks user-entered dates and calculates status from those recorded dates. It does not inspect food quality or establish that any item is safe to consume.

---

## Project Structure

```text
food-waste-reduction-system/
│
├── docs/                       # GitHub Pages deployment mirror (main -> /docs)
├── frontend/                   # Local development frontend (synced to docs/)
│   ├── index.html
│   ├── 404.html
│   ├── css/styles.css
│   ├── js/
│   │   ├── api/                # apiClient.js, flaskApi.js, mockApi.js, modeManager.js
│   │   ├── auth/               # demoAuth.js (isolated demo auth)
│   │   ├── components/         # charts.js, modals.js
│   │   ├── pages/              # auth, dashboard, inventory, expiry, recipes, donations, shopping, reports, profile, settings
│   │   ├── utils/              # dateUtils.js, domainUtils.js, formatUtils.js
│   │   └── app.js
│   └── vendor/                 # chart.umd.min.js, lucide.min.js (offline-ready)
│
├── backend/
│   ├── app.py                  # Flask REST API
│   ├── database.py             # SQLite schema, safe migrations & demo seeding
│   └── requirements.txt
│
├── README.md
└── .gitignore
```

---

## Running Locally in VS Code

### 1. Start the Flask + SQLite Backend (Terminal 1)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

Flask starts at `http://127.0.0.1:5000` and initializes `backend/foodwise.db`.

### 2. Start the Frontend (Terminal 2)

```powershell
cd frontend
python -m http.server 8000
```

Open `http://localhost:8000` in your browser.
- **Automatic Mode (Default):** Connects to Flask + SQLite if running at startup; otherwise runs in **Demo Mode (`localStorage`)**.
- Switch anytime in **Settings** between **Automatic**, **Demo Mode**, and **Backend Mode**.

---

## Deploying to GitHub Pages (`main` → `/docs`)

1. Ensure `docs/` is synced with `frontend/` (already synchronized in this repo).
2. Commit and push to `main`:
   ```powershell
   git add .
   git commit -m "Upgrade to FoodWise 2.0"
   git push origin main
   ```
3. In GitHub **Settings → Pages**, keep Source set to **Deploy from a branch** → `main` → `/docs`.
