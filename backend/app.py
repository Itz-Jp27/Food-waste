"""
FoodWise Flask + SQLite REST API
"""

from datetime import date, datetime
from flask import Flask, jsonify, request
from flask_cors import CORS

from database import get_connection, init_db, next_id, reset_demo_data

app = Flask(__name__)
CORS(app)

# Initialize SQLite database and seed demo data on first run
init_db()


def get_alert_days(conn) -> int:
    row = conn.execute(
        "SELECT value FROM settings WHERE key = 'expiry_alert_days'"
    ).fetchone()
    try:
        return max(1, min(60, int(row["value"]))) if row else 3
    except (TypeError, ValueError):
        return 3


def compute_expiry_status(expiry_iso: str, alert_days: int) -> dict:
    if not expiry_iso:
        return {"code": "unknown", "label": "No Date", "badgeClass": "badge-neutral", "daysLeft": None}
    try:
        exp_date = date.fromisoformat(expiry_iso)
    except ValueError:
        return {"code": "unknown", "label": "Invalid Date", "badgeClass": "badge-neutral", "daysLeft": None}

    days_left = (exp_date - date.today()).days
    if days_left < 0:
        return {
            "code": "expired",
            "label": "Past Recorded Expiry Date",
            "badgeClass": "badge-expired",
            "daysLeft": days_left,
        }
    if days_left == 0:
        return {
            "code": "today",
            "label": "Expires Today",
            "badgeClass": "badge-today",
            "daysLeft": days_left,
        }
    if days_left <= alert_days:
        return {
            "code": "soon",
            "label": "Expiring Soon",
            "badgeClass": "badge-soon",
            "daysLeft": days_left,
        }
    return {
        "code": "normal",
        "label": "Normal",
        "badgeClass": "badge-normal",
        "daysLeft": days_left,
    }


def serialize_batch(row, alert_days: int, item_row=None) -> dict:
    data = {
        "id": row["id"],
        "itemId": row["item_id"],
        "quantityReceived": row["quantity_received"],
        "remainingQuantity": row["remaining_quantity"],
        "receivedDate": row["received_date"],
        "expiryDate": row["expiry_date"],
        "expiryStatus": compute_expiry_status(row["expiry_date"], alert_days),
    }
    if item_row is not None:
        data["itemName"] = item_row["name"]
        data["category"] = item_row["category"]
        data["unit"] = item_row["unit"]
    return data


def build_enriched_items(conn) -> list:
    alert_days = get_alert_days(conn)
    item_rows = conn.execute("SELECT * FROM items ORDER BY name COLLATE NOCASE ASC").fetchall()
    batch_rows = conn.execute(
        "SELECT * FROM batches ORDER BY expiry_date ASC, received_date ASC"
    ).fetchall()

    batches_by_item = {}
    for b in batch_rows:
        batches_by_item.setdefault(b["item_id"], []).append(
            serialize_batch(b, alert_days)
        )

    result = []
    for item in item_rows:
        item_batches = batches_by_item.get(item["id"], [])
        active_batches = [b for b in item_batches if float(b["remainingQuantity"]) > 0]
        total_available = round(
            sum(float(b["remainingQuantity"]) for b in active_batches), 3
        )
        earliest_batch = active_batches[0] if active_batches else None

        min_stock = float(item["min_stock"])
        if total_available <= 0:
            stock_status = {"code": "out", "label": "Out of Stock", "badgeClass": "badge-expired"}
        elif total_available <= min_stock:
            stock_status = {"code": "low", "label": "Low Stock", "badgeClass": "badge-low"}
        else:
            stock_status = {"code": "in_stock", "label": "In Stock", "badgeClass": "badge-normal"}

        result.append(
            {
                "id": item["id"],
                "name": item["name"],
                "category": item["category"],
                "unit": item["unit"],
                "minStock": min_stock,
                "batches": item_batches,
                "activeBatches": active_batches,
                "batchCount": len(active_batches),
                "totalAvailable": total_available,
                "earliestExpiry": earliest_batch["expiryDate"] if earliest_batch else None,
                "earliestExpiryStatus": earliest_batch["expiryStatus"] if earliest_batch else None,
                "stockStatus": stock_status,
            }
        )
    return result


# ---------------------------------------------------------------------------
# Health & Settings
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "backend": "flask-sqlite"})


@app.get("/api/settings")
def get_settings():
    conn = get_connection()
    try:
        return jsonify({"expiryAlertDays": get_alert_days(conn)})
    finally:
        conn.close()


@app.put("/api/settings")
def update_settings():
    payload = request.get_json(silent=True) or {}
    try:
        days = int(payload.get("expiryAlertDays", 3))
    except (TypeError, ValueError):
        return jsonify({"error": "expiryAlertDays must be an integer."}), 400
    if days < 1 or days > 60:
        return jsonify({"error": "expiryAlertDays must be between 1 and 60."}), 400

    conn = get_connection()
    try:
        conn.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('expiry_alert_days', ?)",
            (str(days),),
        )
        conn.commit()
        return jsonify({"expiryAlertDays": days})
    finally:
        conn.close()


@app.post("/api/reset-demo")
def reset_demo():
    reset_demo_data()
    return jsonify({"reset": True})


# ---------------------------------------------------------------------------
# Items CRUD
# ---------------------------------------------------------------------------

@app.get("/api/items")
def get_items():
    conn = get_connection()
    try:
        return jsonify(build_enriched_items(conn))
    finally:
        conn.close()


@app.post("/api/items")
def create_item():
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name", "")).strip()
    if not name:
        return jsonify({"error": "Food name is required."}), 400

    try:
        min_stock = float(payload.get("minStock", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Minimum stock level must be a valid number."}), 400
    if min_stock < 0:
        return jsonify({"error": "Minimum stock level must be 0 or greater."}), 400

    category = str(payload.get("category") or "Produce").strip()
    unit = str(payload.get("unit") or "kg").strip()

    conn = get_connection()
    try:
        item_id = next_id(conn, "item", "item-")
        conn.execute(
            "INSERT INTO items (id, name, category, unit, min_stock) VALUES (?, ?, ?, ?, ?)",
            (item_id, name, category, unit, min_stock),
        )

        initial_batch = payload.get("initialBatch")
        if initial_batch:
            try:
                qty = float(initial_batch.get("quantityReceived", 0))
            except (TypeError, ValueError):
                return jsonify({"error": "Initial batch quantity must be a valid number."}), 400
            if qty <= 0:
                return jsonify({"error": "Initial batch quantity must be greater than zero."}), 400

            received_date = initial_batch.get("receivedDate")
            expiry_date = initial_batch.get("expiryDate")
            if not received_date or not expiry_date:
                return jsonify({"error": "Received date and expiry date are required for the initial batch."}), 400

            batch_id = next_id(conn, "batch", "B-")
            conn.execute(
                """
                INSERT INTO batches (id, item_id, quantity_received, remaining_quantity, received_date, expiry_date)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (batch_id, item_id, qty, qty, received_date, expiry_date),
            )

        conn.commit()
        return jsonify({"id": item_id, "name": name, "category": category, "unit": unit, "minStock": min_stock}), 201
    finally:
        conn.close()


@app.put("/api/items/<item_id>")
def update_item(item_id):
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name", "")).strip()
    if not name:
        return jsonify({"error": "Food name is required."}), 400

    try:
        min_stock = float(payload.get("minStock", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Minimum stock level must be a valid number."}), 400
    if min_stock < 0:
        return jsonify({"error": "Minimum stock level must be 0 or greater."}), 400

    conn = get_connection()
    try:
        existing = conn.execute("SELECT * FROM items WHERE id = ?", (item_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Food item not found."}), 404

        category = str(payload.get("category") or existing["category"]).strip()
        unit = str(payload.get("unit") or existing["unit"]).strip()

        conn.execute(
            "UPDATE items SET name = ?, category = ?, unit = ?, min_stock = ? WHERE id = ?",
            (name, category, unit, min_stock, item_id),
        )
        conn.commit()
        return jsonify({"id": item_id, "name": name, "category": category, "unit": unit, "minStock": min_stock})
    finally:
        conn.close()


@app.delete("/api/items/<item_id>")
def delete_item(item_id):
    conn = get_connection()
    try:
        existing = conn.execute("SELECT id FROM items WHERE id = ?", (item_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Food item not found."}), 404
        conn.execute("DELETE FROM items WHERE id = ?", (item_id,))
        conn.commit()
        return jsonify({"deleted": True, "id": item_id})
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Batches
# ---------------------------------------------------------------------------

@app.get("/api/batches")
def get_batches():
    item_id = request.args.get("itemId")
    conn = get_connection()
    try:
        alert_days = get_alert_days(conn)
        items_map = {
            r["id"]: r for r in conn.execute("SELECT * FROM items").fetchall()
        }
        if item_id:
            rows = conn.execute(
                "SELECT * FROM batches WHERE item_id = ? ORDER BY expiry_date ASC, received_date ASC",
                (item_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM batches ORDER BY expiry_date ASC, received_date ASC"
            ).fetchall()

        return jsonify(
            [serialize_batch(r, alert_days, items_map.get(r["item_id"])) for r in rows]
        )
    finally:
        conn.close()


@app.post("/api/batches")
def create_batch():
    payload = request.get_json(silent=True) or {}
    item_id = payload.get("itemId")
    received_date = payload.get("receivedDate")
    expiry_date = payload.get("expiryDate")

    try:
        qty = float(payload.get("quantityReceived", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Quantity received must be a valid number."}), 400

    if qty <= 0:
        return jsonify({"error": "Quantity received must be greater than zero."}), 400
    if not received_date or not expiry_date:
        return jsonify({"error": "Received date and expiry date are required."}), 400

    conn = get_connection()
    try:
        item = conn.execute("SELECT * FROM items WHERE id = ?", (item_id,)).fetchone()
        if not item:
            return jsonify({"error": "Selected food item does not exist."}), 404

        batch_id = next_id(conn, "batch", "B-")
        conn.execute(
            """
            INSERT INTO batches (id, item_id, quantity_received, remaining_quantity, received_date, expiry_date)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (batch_id, item_id, qty, qty, received_date, expiry_date),
        )
        conn.commit()
        return jsonify({
            "id": batch_id,
            "itemId": item_id,
            "quantityReceived": qty,
            "remainingQuantity": qty,
            "receivedDate": received_date,
            "expiryDate": expiry_date,
        }), 201
    finally:
        conn.close()


@app.put("/api/batches/<batch_id>")
def update_batch(batch_id):
    payload = request.get_json(silent=True) or {}
    try:
        remaining = float(payload.get("remainingQuantity", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Remaining quantity must be a valid number."}), 400
    if remaining < 0:
        return jsonify({"error": "Remaining quantity cannot be negative."}), 400

    conn = get_connection()
    try:
        existing = conn.execute("SELECT * FROM batches WHERE id = ?", (batch_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Batch not found."}), 404

        received_date = payload.get("receivedDate") or existing["received_date"]
        expiry_date = payload.get("expiryDate") or existing["expiry_date"]

        conn.execute(
            """
            UPDATE batches
            SET remaining_quantity = ?, received_date = ?, expiry_date = ?
            WHERE id = ?
            """,
            (remaining, received_date, expiry_date, batch_id),
        )
        conn.commit()
        return jsonify({
            "id": batch_id,
            "itemId": existing["item_id"],
            "quantityReceived": existing["quantity_received"],
            "remainingQuantity": remaining,
            "receivedDate": received_date,
            "expiryDate": expiry_date,
        })
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Usage & Waste
# ---------------------------------------------------------------------------

@app.get("/api/usage")
def get_usage():
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM usage_history ORDER BY date DESC, id DESC"
        ).fetchall()
        return jsonify([
            {
                "id": r["id"],
                "itemId": r["item_id"],
                "itemName": r["item_name"],
                "category": r["category"],
                "unit": r["unit"],
                "batchId": r["batch_id"],
                "type": r["type"],
                "quantity": r["quantity"],
                "date": r["date"],
                "notes": r["notes"] or "",
            }
            for r in rows
        ])
    finally:
        conn.close()


@app.post("/api/usage")
def record_usage():
    payload = request.get_json(silent=True) or {}
    item_id = payload.get("itemId")
    batch_id = payload.get("batchId")
    usage_type = "Discarded" if payload.get("type") == "Discarded" else "Consumed"
    usage_date = payload.get("date") or date.today().isoformat()
    notes = str(payload.get("notes") or "").strip()

    try:
        qty = float(payload.get("quantity", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Quantity must be a valid number."}), 400

    if qty <= 0:
        return jsonify({"error": "Quantity must be greater than zero."}), 400

    conn = get_connection()
    try:
        batch = conn.execute("SELECT * FROM batches WHERE id = ?", (batch_id,)).fetchone()
        if not batch:
            return jsonify({"error": "Selected batch not found."}), 404
        if batch["item_id"] != item_id:
            return jsonify({"error": "Selected batch does not belong to the chosen food item."}), 400

        current_remaining = float(batch["remaining_quantity"])
        if qty > current_remaining:
            return jsonify({
                "error": f"Quantity ({qty}) cannot exceed the batch's remaining quantity ({current_remaining})."
            }), 400

        new_remaining = round(current_remaining - qty, 3)
        if new_remaining < 0:
            return jsonify({"error": "A batch cannot become negative."}), 400

        item = conn.execute("SELECT * FROM items WHERE id = ?", (item_id,)).fetchone()
        item_name = item["name"] if item else "Unknown Item"
        category = item["category"] if item else "Other"
        unit = item["unit"] if item else ""

        usage_id = next_id(conn, "usage", "U-")
        conn.execute(
            "UPDATE batches SET remaining_quantity = ? WHERE id = ?",
            (new_remaining, batch_id),
        )
        conn.execute(
            """
            INSERT INTO usage_history (id, item_id, item_name, category, unit, batch_id, type, quantity, date, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (usage_id, item_id, item_name, category, unit, batch_id, usage_type, qty, usage_date, notes),
        )
        conn.commit()
        return jsonify({
            "id": usage_id,
            "itemId": item_id,
            "itemName": item_name,
            "category": category,
            "unit": unit,
            "batchId": batch_id,
            "type": usage_type,
            "quantity": qty,
            "date": usage_date,
            "notes": notes,
        }), 201
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Dashboard, Reports & Recipes
# ---------------------------------------------------------------------------

@app.get("/api/dashboard")
def get_dashboard():
    conn = get_connection()
    try:
        alert_days = get_alert_days(conn)
        enriched_items = build_enriched_items(conn)
        items_map = {
            r["id"]: r for r in conn.execute("SELECT * FROM items").fetchall()
        }
        active_batch_rows = conn.execute(
            "SELECT * FROM batches WHERE remaining_quantity > 0 ORDER BY expiry_date ASC, received_date ASC"
        ).fetchall()
        active_batches = [
            serialize_batch(b, alert_days, items_map.get(b["item_id"]))
            for b in active_batch_rows
        ]

        expiring_soon = [b for b in active_batches if b["expiryStatus"]["code"] in ("soon", "today")]
        expired = [b for b in active_batches if b["expiryStatus"]["code"] == "expired"]
        normal = [b for b in active_batches if b["expiryStatus"]["code"] == "normal"]
        today_count = sum(1 for b in active_batches if b["expiryStatus"]["code"] == "today")
        soon_only = sum(1 for b in active_batches if b["expiryStatus"]["code"] == "soon")

        low_stock_items = [
            i for i in enriched_items if i["stockStatus"]["code"] in ("low", "out")
        ]
        total_available_qty = round(sum(i["totalAvailable"] for i in enriched_items), 2)

        discarded_row = conn.execute(
            "SELECT COALESCE(SUM(quantity), 0) AS total FROM usage_history WHERE type = 'Discarded'"
        ).fetchone()
        total_discarded_qty = round(float(discarded_row["total"]), 2)

        cat_map = {}
        for item in enriched_items:
            c = cat_map.setdefault(
                item["category"],
                {"category": item["category"], "itemCount": 0, "totalQty": 0.0},
            )
            c["itemCount"] += 1
            c["totalQty"] = round(c["totalQty"] + item["totalAvailable"], 2)

        category_stats = sorted(cat_map.values(), key=lambda x: x["totalQty"], reverse=True)

        recent_rows = conn.execute(
            "SELECT * FROM usage_history ORDER BY date DESC, id DESC LIMIT 6"
        ).fetchall()
        recent_activity = [
            {
                "id": r["id"],
                "itemId": r["item_id"],
                "itemName": r["item_name"],
                "unit": r["unit"],
                "batchId": r["batch_id"],
                "type": r["type"],
                "quantity": r["quantity"],
                "date": r["date"],
                "notes": r["notes"] or "",
            }
            for r in recent_rows
        ]

        return jsonify({
            "summary": {
                "totalItems": len(enriched_items),
                "totalAvailableQty": total_available_qty,
                "expiringSoonCount": len(expiring_soon),
                "expiredBatchesCount": len(expired),
                "lowStockCount": len(low_stock_items),
                "totalDiscardedQty": total_discarded_qty,
            },
            "expiryBreakdown": {
                "totalActiveBatches": len(active_batches),
                "normal": len(normal),
                "soon": soon_only,
                "today": today_count,
                "expired": len(expired),
            },
            "categoryStats": category_stats,
            "recentActivity": recent_activity,
            "attentionBatches": (expired + expiring_soon)[:6],
            "lowStockItems": low_stock_items[:5],
        })
    finally:
        conn.close()


@app.get("/api/reports")
def get_reports():
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM usage_history ORDER BY date DESC, id DESC"
        ).fetchall()

        total_consumed = 0.0
        total_discarded = 0.0
        cat_waste = {}
        monthly = {}
        history = []

        for r in rows:
            qty = float(r["quantity"])
            category = r["category"] or "Other"
            month_key = (r["date"] or "")[:7]

            if r["type"] == "Consumed":
                total_consumed += qty
            elif r["type"] == "Discarded":
                total_discarded += qty
                cat_waste[category] = round(cat_waste.get(category, 0.0) + qty, 2)

            if month_key:
                m = monthly.setdefault(
                    month_key, {"month": month_key, "consumed": 0.0, "discarded": 0.0}
                )
                if r["type"] == "Consumed":
                    m["consumed"] = round(m["consumed"] + qty, 2)
                else:
                    m["discarded"] = round(m["discarded"] + qty, 2)

            history.append({
                "id": r["id"],
                "itemId": r["item_id"],
                "itemName": r["item_name"],
                "category": category,
                "unit": r["unit"],
                "batchId": r["batch_id"],
                "type": r["type"],
                "quantity": qty,
                "date": r["date"],
                "notes": r["notes"] or "",
            })

        total_handled = total_consumed + total_discarded
        waste_pct = round((total_discarded / total_handled) * 100, 1) if total_handled > 0 else 0.0

        category_waste_list = sorted(
            [{"category": k, "quantity": v} for k, v in cat_waste.items()],
            key=lambda x: x["quantity"],
            reverse=True,
        )

        monthly_series = []
        for m_key in sorted(monthly.keys()):
            entry = monthly[m_key]
            try:
                label = datetime.strptime(m_key + "-01", "%Y-%m-%d").strftime("%b %y")
            except ValueError:
                label = m_key
            monthly_series.append({**entry, "label": label})

        return jsonify({
            "summary": {
                "totalConsumed": round(total_consumed, 2),
                "totalDiscarded": round(total_discarded, 2),
                "wastePercentage": waste_pct,
                "totalTransactions": len(history),
            },
            "categoryWaste": category_waste_list,
            "monthlySeries": monthly_series,
            "usageHistory": history,
        })
    finally:
        conn.close()


@app.get("/api/recipes")
def get_recipes():
    conn = get_connection()
    try:
        alert_days = get_alert_days(conn)
        items_map = {
            r["id"]: r for r in conn.execute("SELECT * FROM items").fetchall()
        }
        active_rows = conn.execute(
            "SELECT * FROM batches WHERE remaining_quantity > 0 ORDER BY expiry_date ASC, received_date ASC"
        ).fetchall()

        by_item = {}
        for b in active_rows:
            status = compute_expiry_status(b["expiry_date"], alert_days)
            if status["code"] not in ("soon", "today"):
                continue
            item = items_map.get(b["item_id"])
            if not item:
                continue

            if item["id"] not in by_item:
                by_item[item["id"]] = {
                    "itemId": item["id"],
                    "name": item["name"],
                    "category": item["category"],
                    "unit": item["unit"],
                    "remainingQuantity": 0.0,
                    "earliestExpiryDate": b["expiry_date"],
                    "earliestStatus": status,
                    "batchCount": 0,
                }
            entry = by_item[item["id"]]
            entry["remainingQuantity"] = round(
                entry["remainingQuantity"] + float(b["remaining_quantity"]), 3
            )
            entry["batchCount"] += 1

        ingredients = sorted(
            by_item.values(), key=lambda x: x["earliestExpiryDate"]
        )
        return jsonify({"alertDays": alert_days, "ingredients": ingredients})
    finally:
        conn.close()


if __name__ == "__main__":
    init_db()
    app.run(host="127.0.0.1", port=5000, debug=True)
