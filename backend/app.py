"""
FoodWise 2.0 Flask + SQLite REST API
"""

from datetime import date, datetime
from flask import Flask, jsonify, request
from flask_cors import CORS

from database import get_connection, init_db, next_id, reset_demo_data

app = Flask(__name__)
CORS(app)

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
        data["storageLocation"] = item_row["storage_location"]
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
                "storageLocation": item["storage_location"] or "Main Pantry",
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
    storage_location = str(payload.get("storageLocation") or "Main Pantry").strip()

    conn = get_connection()
    try:
        item_id = next_id(conn, "item", "item-")
        conn.execute(
            "INSERT INTO items (id, name, category, unit, min_stock, storage_location) VALUES (?, ?, ?, ?, ?, ?)",
            (item_id, name, category, unit, min_stock, storage_location),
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
        return jsonify({
            "id": item_id,
            "name": name,
            "category": category,
            "unit": unit,
            "minStock": min_stock,
            "storageLocation": storage_location,
        }), 201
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
        storage_location = str(payload.get("storageLocation") or existing["storage_location"] or "Main Pantry").strip()

        conn.execute(
            "UPDATE items SET name = ?, category = ?, unit = ?, min_stock = ?, storage_location = ? WHERE id = ?",
            (name, category, unit, min_stock, storage_location, item_id),
        )
        conn.commit()
        return jsonify({
            "id": item_id,
            "name": name,
            "category": category,
            "unit": unit,
            "minStock": min_stock,
            "storageLocation": storage_location,
        })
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
# Usage, Waste & Undo Audit Trail
# ---------------------------------------------------------------------------

def _serialize_usage(r) -> dict:
    return {
        "id": r["id"],
        "itemId": r["item_id"],
        "itemName": r["item_name"],
        "category": r["category"],
        "unit": r["unit"],
        "batchId": r["batch_id"],
        "type": r["type"],
        "quantity": r["quantity"],
        "date": r["date"],
        "reason": r["reason"] or "",
        "notes": r["notes"] or "",
        "undone": bool(r["undone"]),
        "undoneAt": r["undone_at"],
    }


@app.get("/api/usage")
def get_usage():
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM usage_history ORDER BY date DESC, id DESC"
        ).fetchall()
        return jsonify([_serialize_usage(r) for r in rows])
    finally:
        conn.close()


@app.post("/api/usage")
def record_usage():
    payload = request.get_json(silent=True) or {}
    item_id = payload.get("itemId")
    batch_id = payload.get("batchId")
    usage_type = "Discarded" if payload.get("type") == "Discarded" else "Consumed"
    usage_date = payload.get("date") or date.today().isoformat()
    reason = str(payload.get("reason") or "").strip()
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
            INSERT INTO usage_history (id, item_id, item_name, category, unit, batch_id, type, quantity, date, reason, notes, undone, undone_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL)
            """,
            (usage_id, item_id, item_name, category, unit, batch_id, usage_type, qty, usage_date, reason, notes),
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
            "reason": reason,
            "notes": notes,
            "undone": False,
            "undoneAt": None,
        }), 201
    finally:
        conn.close()


@app.post("/api/usage/<usage_id>/undo")
def undo_usage(usage_id):
    conn = get_connection()
    try:
        entry = conn.execute("SELECT * FROM usage_history WHERE id = ?", (usage_id,)).fetchone()
        if not entry:
            return jsonify({"error": "Usage record not found."}), 404
        if entry["undone"]:
            return jsonify({"error": "This usage record has already been undone."}), 400

        batch = conn.execute("SELECT * FROM batches WHERE id = ?", (entry["batch_id"],)).fetchone()
        if batch:
            restored = round(float(batch["remaining_quantity"]) + float(entry["quantity"]), 3)
            conn.execute(
                "UPDATE batches SET remaining_quantity = ? WHERE id = ?",
                (restored, entry["batch_id"]),
            )

        undone_at = datetime.now().isoformat(timespec="seconds")
        conn.execute(
            "UPDATE usage_history SET undone = 1, undone_at = ? WHERE id = ?",
            (undone_at, usage_id),
        )
        conn.commit()
        return jsonify({"undone": True, "id": usage_id, "undoneAt": undone_at})
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Donations
# ---------------------------------------------------------------------------

@app.get("/api/donations")
def get_donations():
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM donations ORDER BY donation_date DESC, id DESC"
        ).fetchall()
        return jsonify([
            {
                "id": r["id"],
                "itemName": r["item_name"],
                "category": r["category"],
                "quantity": r["quantity"],
                "unit": r["unit"],
                "recipientOrg": r["recipient_org"],
                "donationDate": r["donation_date"],
                "status": r["status"],
                "notes": r["notes"] or "",
            }
            for r in rows
        ])
    finally:
        conn.close()


@app.post("/api/donations")
def create_donation():
    payload = request.get_json(silent=True) or {}
    item_name = str(payload.get("itemName", "")).strip()
    recipient_org = str(payload.get("recipientOrg", "")).strip()
    if not item_name or not recipient_org:
        return jsonify({"error": "Item name and recipient organization are required."}), 400

    try:
        qty = float(payload.get("quantity", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Donation quantity must be a valid number."}), 400
    if qty <= 0:
        return jsonify({"error": "Donation quantity must be greater than zero."}), 400

    category = str(payload.get("category") or "Produce").strip()
    unit = str(payload.get("unit") or "kg").strip()
    donation_date = payload.get("donationDate") or date.today().isoformat()
    status = str(payload.get("status") or "Completed").strip()
    notes = str(payload.get("notes") or "").strip()

    conn = get_connection()
    try:
        don_id = next_id(conn, "donation", "D-")
        conn.execute(
            """
            INSERT INTO donations (id, item_name, category, quantity, unit, recipient_org, donation_date, status, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (don_id, item_name, category, qty, unit, recipient_org, donation_date, status, notes),
        )
        conn.commit()
        return jsonify({
            "id": don_id,
            "itemName": item_name,
            "category": category,
            "quantity": qty,
            "unit": unit,
            "recipientOrg": recipient_org,
            "donationDate": donation_date,
            "status": status,
            "notes": notes,
        }), 201
    finally:
        conn.close()


@app.delete("/api/donations/<donation_id>")
def delete_donation(donation_id):
    conn = get_connection()
    try:
        existing = conn.execute("SELECT id FROM donations WHERE id = ?", (donation_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Donation record not found."}), 404
        conn.execute("DELETE FROM donations WHERE id = ?", (donation_id,))
        conn.commit()
        return jsonify({"deleted": True, "id": donation_id})
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Smart Shopping List
# ---------------------------------------------------------------------------

@app.get("/api/shopping")
def get_shopping():
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM shopping_list ORDER BY purchased ASC, id DESC"
        ).fetchall()
        return jsonify([
            {
                "id": r["id"],
                "name": r["name"],
                "quantity": r["quantity"],
                "unit": r["unit"],
                "category": r["category"],
                "purchased": bool(r["purchased"]),
                "notes": r["notes"] or "",
            }
            for r in rows
        ])
    finally:
        conn.close()


@app.post("/api/shopping")
def create_shopping_item():
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name", "")).strip()
    if not name:
        return jsonify({"error": "Grocery item name is required."}), 400

    try:
        qty = float(payload.get("quantity", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Quantity must be a valid number."}), 400
    if qty <= 0:
        return jsonify({"error": "Quantity must be greater than zero."}), 400

    unit = str(payload.get("unit") or "kg").strip()
    category = str(payload.get("category") or "Produce").strip()
    notes = str(payload.get("notes") or "").strip()

    conn = get_connection()
    try:
        dup = conn.execute(
            "SELECT id FROM shopping_list WHERE LOWER(name) = LOWER(?) AND purchased = 0",
            (name,),
        ).fetchone()
        if dup:
            return jsonify({"error": f'"{name}" is already on your active shopping list.'}), 400

        shop_id = next_id(conn, "shopping", "S-")
        conn.execute(
            """
            INSERT INTO shopping_list (id, name, quantity, unit, category, purchased, notes)
            VALUES (?, ?, ?, ?, ?, 0, ?)
            """,
            (shop_id, name, qty, unit, category, notes),
        )
        conn.commit()
        return jsonify({
            "id": shop_id,
            "name": name,
            "quantity": qty,
            "unit": unit,
            "category": category,
            "purchased": False,
            "notes": notes,
        }), 201
    finally:
        conn.close()


@app.put("/api/shopping/<shop_id>")
def update_shopping_item(shop_id):
    payload = request.get_json(silent=True) or {}
    conn = get_connection()
    try:
        existing = conn.execute("SELECT * FROM shopping_list WHERE id = ?", (shop_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Shopping list item not found."}), 404

        name = str(payload.get("name", existing["name"])).strip()
        if not name:
            return jsonify({"error": "Item name cannot be empty."}), 400

        try:
            qty = float(payload.get("quantity", existing["quantity"]))
        except (TypeError, ValueError):
            return jsonify({"error": "Quantity must be a valid number."}), 400
        if qty <= 0:
            return jsonify({"error": "Quantity must be greater than zero."}), 400

        unit = str(payload.get("unit", existing["unit"])).strip()
        category = str(payload.get("category", existing["category"])).strip()
        purchased = 1 if payload.get("purchased", existing["purchased"]) else 0
        notes = str(payload.get("notes", existing["notes"] or "")).strip()

        conn.execute(
            """
            UPDATE shopping_list
            SET name = ?, quantity = ?, unit = ?, category = ?, purchased = ?, notes = ?
            WHERE id = ?
            """,
            (name, qty, unit, category, purchased, notes, shop_id),
        )
        conn.commit()
        return jsonify({
            "id": shop_id,
            "name": name,
            "quantity": qty,
            "unit": unit,
            "category": category,
            "purchased": bool(purchased),
            "notes": notes,
        })
    finally:
        conn.close()


@app.delete("/api/shopping/<shop_id>")
def delete_shopping_item(shop_id):
    conn = get_connection()
    try:
        existing = conn.execute("SELECT id FROM shopping_list WHERE id = ?", (shop_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Shopping list item not found."}), 404
        conn.execute("DELETE FROM shopping_list WHERE id = ?", (shop_id,))
        conn.commit()
        return jsonify({"deleted": True, "id": shop_id})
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
        items_map = {r["id"]: r for r in conn.execute("SELECT * FROM items").fetchall()}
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

        consumed_row = conn.execute(
            "SELECT COALESCE(SUM(quantity), 0) AS total FROM usage_history WHERE type = 'Consumed' AND undone = 0"
        ).fetchone()
        discarded_row = conn.execute(
            "SELECT COALESCE(SUM(quantity), 0) AS total FROM usage_history WHERE type = 'Discarded' AND undone = 0"
        ).fetchone()
        donated_row = conn.execute(
            "SELECT COALESCE(SUM(quantity), 0) AS total FROM donations"
        ).fetchone()

        total_consumed_qty = round(float(consumed_row["total"]), 2)
        total_discarded_qty = round(float(discarded_row["total"]), 2)
        total_donated_qty = round(float(donated_row["total"]), 2)
        total_handled = total_consumed_qty + total_discarded_qty
        waste_reduction_pct = (
            round((total_consumed_qty / total_handled) * 100, 1) if total_handled > 0 else 100.0
        )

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
        recent_activity = [_serialize_usage(r) for r in recent_rows]

        return jsonify({
            "summary": {
                "totalItems": len(enriched_items),
                "totalAvailableQty": total_available_qty,
                "expiringSoonCount": len(expiring_soon),
                "expiredBatchesCount": len(expired),
                "lowStockCount": len(low_stock_items),
                "totalConsumedQty": total_consumed_qty,
                "totalDiscardedQty": total_discarded_qty,
                "totalDonatedQty": total_donated_qty,
                "wasteReductionRate": waste_reduction_pct,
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
        donated_row = conn.execute(
            "SELECT COALESCE(SUM(quantity), 0) AS total FROM donations"
        ).fetchone()
        total_donated = round(float(donated_row["total"]), 2)

        total_consumed = 0.0
        total_discarded = 0.0
        cat_waste = {}
        monthly = {}
        daily = {}
        weekly = {}
        history = []

        for r in rows:
            history.append(_serialize_usage(r))
            if r["undone"]:
                continue

            qty = float(r["quantity"])
            category = r["category"] or "Other"
            d_str = r["date"] or ""
            month_key = d_str[:7]

            if r["type"] == "Consumed":
                total_consumed += qty
            elif r["type"] == "Discarded":
                total_discarded += qty
                cat_waste[category] = round(cat_waste.get(category, 0.0) + qty, 2)

            if month_key:
                m = monthly.setdefault(month_key, {"key": month_key, "consumed": 0.0, "discarded": 0.0})
                if r["type"] == "Consumed":
                    m["consumed"] = round(m["consumed"] + qty, 2)
                else:
                    m["discarded"] = round(m["discarded"] + qty, 2)

            if d_str:
                d_entry = daily.setdefault(d_str, {"key": d_str, "consumed": 0.0, "discarded": 0.0})
                if r["type"] == "Consumed":
                    d_entry["consumed"] = round(d_entry["consumed"] + qty, 2)
                else:
                    d_entry["discarded"] = round(d_entry["discarded"] + qty, 2)

                try:
                    dt = date.fromisoformat(d_str)
                    iso_year, iso_week, _ = dt.isocalendar()
                    w_key = f"{iso_year}-W{iso_week:02d}"
                    w_entry = weekly.setdefault(w_key, {"key": w_key, "consumed": 0.0, "discarded": 0.0})
                    if r["type"] == "Consumed":
                        w_entry["consumed"] = round(w_entry["consumed"] + qty, 2)
                    else:
                        w_entry["discarded"] = round(w_entry["discarded"] + qty, 2)
                except ValueError:
                    pass

        total_handled = total_consumed + total_discarded
        waste_pct = round((total_discarded / total_handled) * 100, 1) if total_handled > 0 else 0.0

        # Estimated impact based on saved units (consumed + donated)
        saved_units = total_consumed + total_donated
        estimated_money_saved = round(saved_units * 120.0, 2)
        estimated_co2_avoided = round(saved_units * 2.5, 2)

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

        daily_series = [
            {**daily[k], "label": k[8:10] + "/" + k[5:7]}
            for k in sorted(daily.keys())[-10:]
        ]

        weekly_series = [
            {**weekly[k], "label": k}
            for k in sorted(weekly.keys())[-8:]
        ]

        return jsonify({
            "summary": {
                "totalConsumed": round(total_consumed, 2),
                "totalDiscarded": round(total_discarded, 2),
                "totalDonated": total_donated,
                "wastePercentage": waste_pct,
                "totalTransactions": len(history),
                "estimatedMoneySaved": estimated_money_saved,
                "estimatedCo2AvoidedKg": estimated_co2_avoided,
            },
            "categoryWaste": category_waste_list,
            "monthlySeries": monthly_series,
            "dailySeries": daily_series,
            "weeklySeries": weekly_series,
            "usageHistory": history,
        })
    finally:
        conn.close()


@app.get("/api/recipes")
def get_recipes():
    conn = get_connection()
    try:
        alert_days = get_alert_days(conn)
        items_map = {r["id"]: r for r in conn.execute("SELECT * FROM items").fetchall()}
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

        ingredients = sorted(by_item.values(), key=lambda x: x["earliestExpiryDate"])
        return jsonify({"alertDays": alert_days, "ingredients": ingredients})
    finally:
        conn.close()


if __name__ == "__main__":
    init_db()
    app.run(host="127.0.0.1", port=5000, debug=True)
