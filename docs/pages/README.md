# Frontend Pages

FoodWise is structured as a single-page ES module application (`../index.html`) with modular page renderers located in `../js/pages/`:

- `dashboard.js` — Summary cards, expiry overview, category breakdown, attention items, and recent activity.
- `inventory.js` — Searchable and filterable inventory table with CRUD and FEFO batch modal.
- `expiry.js` — Configurable expiry alerts, past-expiry batches, and low-stock monitoring.
- `recipes.js` — YouTube recipe search for eligible non-expired near-expiry ingredients.
- `reports.js` — Consumption, waste percentage, Chart.js monthly charts, and usage history.
- `settings.js` — Operating mode selector (Automatic, Demo Mode, Backend Mode), alert window, and Restore Demo Data.
