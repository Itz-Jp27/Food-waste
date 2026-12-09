# FoodWise — Food Waste Reduction & Expiry Management System

FoodWise is a clean, beginner-friendly inventory, batch expiry, and food waste management web application designed for small grocery shops, food stores, and college canteens.

## Features

- **Dashboard**: Summary metrics (*Total Food Items*, *Total Available Qty*, *Expiring Soon*, *Expired Batches*, *Low-Stock Items*, *Total Discarded Qty*), expiry breakdown, category distribution, items needing attention, recent activity, and quick actions.
- **Inventory Management**: Searchable and filterable inventory table with Add, Edit, and Delete operations, optional initial batch creation, and FEFO (First Expire, First Out) batch details.
- **Batch-Wise Tracking**: Separate batches per expiry date (`Batch ID`, `Quantity Received`, `Remaining Quantity`, `Received Date`, `Expiry Date`) sorted earliest-expiry-first.
- **Expiry & Alerts**: Dynamic status calculation (`Normal`, `Expiring Soon`, `Expires Today`, `Past Recorded Expiry Date`), configurable alert window (default `3` days), and low-stock monitoring across all remaining batch quantities.
- **Recipe Suggestions**: Lists non-expired ingredients with positive remaining quantities approaching their recorded expiry date, with one-click YouTube recipe search and manual ingredient search.
- **Usage & Waste Tracking**: Record `Consumed` or `Discarded` quantities against specific batches with non-negative validation.
- **Reports & Offline Charts**: Total consumed, total discarded, waste percentage, category-wise waste, monthly consumption & waste charts (Chart.js bundled locally), and usage history.
- **Dual Operating Modes**:
  - **Automatic (Default)**: Checks for the local Flask server on startup; connects to Flask + SQLite if available, otherwise runs in Demo Mode.
  - **Demo Mode**: Uses `localStorage` with editable sample data and **Restore Demo Data** (works on GitHub Pages without a backend).
  - **Backend Mode**: Uses the Python Flask REST API and persistent SQLite database.

> **Food Safety Disclaimer:** FoodWise only tracks user-entered dates and calculates status from those recorded dates. It does not inspect food quality or establish that any item is safe to consume.

---

## Project Structure

```text
food-waste-reduction-system/
│
├── frontend/
│   ├── index.html
│   ├── pages/
│   ├── css/
│   │   └── styles.css
│   ├── js/
│   │   ├── api/
│   │   │   ├── apiClient.js
│   │   │   ├── flaskApi.js
│   │   │   ├── mockApi.js
│   │   │   └── modeManager.js
│   │   ├── components/
│   │   │   ├── charts.js
│   │   │   └── modals.js
│   │   ├── pages/
│   │   │   ├── dashboard.js
│   │   │   ├── expiry.js
│   │   │   ├── inventory.js
│   │   │   ├── recipes.js
│   │   │   ├── reports.js
│   │   │   └── settings.js
│   │   ├── utils/
│   │   │   ├── dateUtils.js
│   │   │   ├── domainUtils.js
│   │   │   └── formatUtils.js
│   │   └── app.js
│   └── vendor/
│       ├── chart.umd.min.js
│       └── lucide.min.js
│
├── backend/
│   ├── app.py
│   ├── database.py
│   └── requirements.txt
│
├── README.md
└── .gitignore
```

---

## Running Locally in VS Code

### 1. Start the Flask + SQLite Backend

Open a terminal in VS Code and run:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

*(On macOS/Linux, activate with `source .venv/bin/activate`.)*

The Flask API will start at `http://127.0.0.1:5000` and automatically initialize `backend/foodwise.db` with sample data on first run.

### 2. Start the Frontend

Open a second terminal in VS Code and run:

```powershell
cd frontend
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

- If the Flask backend is running, FoodWise automatically connects in **Backend Mode (Flask + SQLite)**.
- If the Flask backend is not running at startup, FoodWise starts in **Demo Mode (Local Storage)**.
- You can switch between **Automatic**, **Demo Mode**, and **Backend Mode** anytime under **Settings**.

---

## Publishing Frontend to GitHub Pages

The `frontend/` directory is self-contained (with `Chart.js` and `Lucide` bundled locally in `frontend/vendor/`) and runs in **Demo Mode** without a backend:

1. Push the repository to GitHub.
2. In GitHub **Settings → Pages**, configure deployment from the `/frontend` folder (or copy `frontend/` contents to your `gh-pages` branch).
3. Visitors on GitHub Pages will automatically use **Demo Mode** with persistent `localStorage` and **Restore Demo Data**.

---

## Planned & Implemented REST API Endpoints

- `GET /api/health`
- `GET /api/items`, `POST /api/items`, `PUT /api/items/:id`, `DELETE /api/items/:id`
- `GET /api/batches`, `POST /api/batches`, `PUT /api/batches/:id`
- `GET /api/usage`, `POST /api/usage`
- `GET /api/dashboard`
- `GET /api/reports`
- `GET /api/recipes`
- `GET /api/settings`, `PUT /api/settings`
- `POST /api/reset-demo`
