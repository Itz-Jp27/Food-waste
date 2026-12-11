"""
FoodWise SQLite Database Initialization, Safe Migrations & Seeding
"""

import calendar
import os
import sqlite3
from datetime import date, timedelta

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "foodwise.db")


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def _offset_date(days: int) -> str:
    return (date.today() + timedelta(days=days)).isoformat()


def _offset_month_date(months_offset: int, day_of_month: int = 15) -> str:
    today = date.today()
    year = today.year
    month = today.month + months_offset
    while month <= 0:
        month += 12
        year -= 1
    while month > 12:
        month -= 12
        year += 1
    max_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(day_of_month, max_day)).isoformat()


def _column_exists(conn: sqlite3.Connection, table: str, column: str) -> bool:
    cols = conn.execute(f"PRAGMA table_info({table})").fetchall()
    return any(c["name"] == column for c in cols)


def create_tables(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS items (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            unit TEXT NOT NULL,
            min_stock REAL NOT NULL DEFAULT 0,
            storage_location TEXT NOT NULL DEFAULT 'Main Pantry'
        );

        CREATE TABLE IF NOT EXISTS batches (
            id TEXT PRIMARY KEY,
            item_id TEXT NOT NULL,
            quantity_received REAL NOT NULL,
            remaining_quantity REAL NOT NULL,
            received_date TEXT NOT NULL,
            expiry_date TEXT NOT NULL,
            FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS usage_history (
            id TEXT PRIMARY KEY,
            item_id TEXT NOT NULL,
            item_name TEXT NOT NULL,
            category TEXT NOT NULL,
            unit TEXT NOT NULL,
            batch_id TEXT NOT NULL,
            type TEXT NOT NULL CHECK (type IN ('Consumed', 'Discarded')),
            quantity REAL NOT NULL,
            date TEXT NOT NULL,
            reason TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            undone INTEGER NOT NULL DEFAULT 0,
            undone_at TEXT DEFAULT NULL
        );

        CREATE TABLE IF NOT EXISTS donations (
            id TEXT PRIMARY KEY,
            item_id TEXT DEFAULT '',
            batch_id TEXT DEFAULT '',
            item_name TEXT NOT NULL,
            category TEXT NOT NULL,
            quantity REAL NOT NULL,
            unit TEXT NOT NULL,
            recipient_org TEXT NOT NULL,
            contact_details TEXT DEFAULT '',
            donation_date TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Completed',
            inventory_deducted INTEGER NOT NULL DEFAULT 0,
            notes TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS shopping_list (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            quantity REAL NOT NULL,
            unit TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Produce',
            purchased INTEGER NOT NULL DEFAULT 0,
            notes TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS restock_history (
            id TEXT PRIMARY KEY,
            item_id TEXT NOT NULL,
            item_name TEXT NOT NULL,
            quantity REAL NOT NULL,
            unit TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Approved',
            date TEXT NOT NULL,
            notes TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS counters (
            name TEXT PRIMARY KEY,
            seq INTEGER NOT NULL
        );
        """
    )

    # Safe additive migrations for existing databases
    if not _column_exists(conn, "items", "storage_location"):
        conn.execute("ALTER TABLE items ADD COLUMN storage_location TEXT NOT NULL DEFAULT 'Main Pantry'")
    if not _column_exists(conn, "usage_history", "reason"):
        conn.execute("ALTER TABLE usage_history ADD COLUMN reason TEXT DEFAULT ''")
    if not _column_exists(conn, "usage_history", "undone"):
        conn.execute("ALTER TABLE usage_history ADD COLUMN undone INTEGER NOT NULL DEFAULT 0")
    if not _column_exists(conn, "usage_history", "undone_at"):
        conn.execute("ALTER TABLE usage_history ADD COLUMN undone_at TEXT DEFAULT NULL")
    if not _column_exists(conn, "donations", "item_id"):
        conn.execute("ALTER TABLE donations ADD COLUMN item_id TEXT DEFAULT ''")
    if not _column_exists(conn, "donations", "batch_id"):
        conn.execute("ALTER TABLE donations ADD COLUMN batch_id TEXT DEFAULT ''")
    if not _column_exists(conn, "donations", "contact_details"):
        conn.execute("ALTER TABLE donations ADD COLUMN contact_details TEXT DEFAULT ''")
    if not _column_exists(conn, "donations", "inventory_deducted"):
        conn.execute("ALTER TABLE donations ADD COLUMN inventory_deducted INTEGER NOT NULL DEFAULT 0")


def seed_demo_data(conn: sqlite3.Connection) -> None:
    items = [
        ("item-1", "Chicken", "Meat & Poultry", "kg", 8, "Walk-in Freezer"),
        ("item-2", "Tomatoes", "Produce", "kg", 6, "Produce Chiller"),
        ("item-3", "Potatoes", "Produce", "kg", 10, "Dry Vegetable Rack"),
        ("item-4", "Milk", "Dairy & Eggs", "litre", 12, "Dairy Fridge"),
        ("item-5", "Rice", "Grains & Dry Goods", "kg", 15, "Dry Pantry"),
        ("item-6", "Onions", "Produce", "kg", 8, "Dry Vegetable Rack"),
        ("item-7", "Bread", "Bakery", "loaf", 10, "Bakery Shelf"),
        ("item-8", "Eggs", "Dairy & Eggs", "dozen", 5, "Dairy Fridge"),
    ]

    batches = [
        ("B-1001", "item-1", 6, 3.5, _offset_date(-4), _offset_date(1)),
        ("B-1002", "item-1", 8, 6.5, _offset_date(-1), _offset_date(6)),
        ("B-1003", "item-2", 5, 1.5, _offset_date(-6), _offset_date(-1)),
        ("B-1004", "item-2", 4, 3.0, _offset_date(-3), _offset_date(0)),
        ("B-1005", "item-3", 12, 10.0, _offset_date(-5), _offset_date(14)),
        ("B-1006", "item-3", 15, 12.0, _offset_date(-2), _offset_date(21)),
        ("B-1007", "item-4", 10, 4.0, _offset_date(-3), _offset_date(2)),
        ("B-1008", "item-4", 6, 5.0, _offset_date(-1), _offset_date(5)),
        ("B-1009", "item-5", 25, 20.0, _offset_date(-20), _offset_date(90)),
        ("B-1010", "item-5", 15, 15.0, _offset_date(-5), _offset_date(120)),
        ("B-1011", "item-6", 5, 2.0, _offset_date(-10), _offset_date(3)),
        ("B-1012", "item-6", 5, 4.0, _offset_date(-2), _offset_date(18)),
        ("B-1013", "item-7", 6, 2.0, _offset_date(-5), _offset_date(-2)),
        ("B-1014", "item-7", 8, 6.0, _offset_date(-2), _offset_date(0)),
        ("B-1015", "item-8", 5, 3.0, _offset_date(-7), _offset_date(2)),
        ("B-1016", "item-8", 6, 6.0, _offset_date(-1), _offset_date(12)),
    ]

    usage_history = [
        ("U-2001", "item-1", "Chicken", "Meat & Poultry", "kg", "B-1001", "Consumed", 2.5, _offset_date(-2), "Kitchen Prep", "Canteen lunch curry prep", 0, None),
        ("U-2002", "item-2", "Tomatoes", "Produce", "kg", "B-1003", "Consumed", 2.5, _offset_date(-3), "Kitchen Prep", "Salad and sauce prep", 0, None),
        ("U-2003", "item-2", "Tomatoes", "Produce", "kg", "B-1003", "Discarded", 1.0, _offset_date(-1), "Spoiled or rejected", "Bruised / overripe units removed", 0, None),
        ("U-2004", "item-4", "Milk", "Dairy & Eggs", "litre", "B-1007", "Consumed", 6.0, _offset_date(-1), "Beverage Service", "Morning tea and coffee service", 0, None),
        ("U-2005", "item-7", "Bread", "Bakery", "loaf", "B-1013", "Discarded", 1.0, _offset_date(-1), "Expired", "Past recorded expiry date", 0, None),
        ("U-2006", "item-5", "Rice", "Grains & Dry Goods", "kg", "B-1009", "Consumed", 5.0, _offset_month_date(-1, 18), "Kitchen Prep", "Monthly bulk kitchen usage", 0, None),
        ("U-2007", "item-3", "Potatoes", "Produce", "kg", "B-1005", "Consumed", 2.0, _offset_month_date(-1, 22), "Kitchen Prep", "Side dish preparation", 0, None),
        ("U-2008", "item-6", "Onions", "Produce", "kg", "B-1011", "Discarded", 1.5, _offset_month_date(-2, 14), "Poor storage", "Sprouted stock discarded", 0, None),
        ("U-2009", "item-8", "Eggs", "Dairy & Eggs", "dozen", "B-1015", "Consumed", 2.0, _offset_month_date(-2, 20), "Breakfast Service", "Breakfast service", 0, None),
    ]

    donations = [
        ("D-3001", "item-5", "B-1009", "Rice", "Grains & Dry Goods", 5.0, "kg", "Campus Community Kitchen (Demo)", "demo-contact@example.com", _offset_date(-4), "Completed", 0, "Surplus unopened pack"),
        ("D-3002", "item-3", "B-1005", "Potatoes", "Produce", 4.0, "kg", "City Food Share Trust (Demo)", "555-0142 (Demo)", _offset_date(-1), "Pending collection", 0, "Afternoon pickup"),
    ]

    shopping_list = [
        ("S-4001", "Milk", 10, "litre", "Dairy & Eggs", 0, "Low-stock replenishment"),
        ("S-4002", "Tomatoes", 8, "kg", "Produce", 0, "Weekly canteen order"),
    ]

    conn.executemany(
        "INSERT INTO items (id, name, category, unit, min_stock, storage_location) VALUES (?, ?, ?, ?, ?, ?)",
        items,
    )
    conn.executemany(
        """
        INSERT INTO batches (id, item_id, quantity_received, remaining_quantity, received_date, expiry_date)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        batches,
    )
    conn.executemany(
        """
        INSERT INTO usage_history (id, item_id, item_name, category, unit, batch_id, type, quantity, date, reason, notes, undone, undone_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        usage_history,
    )
    conn.executemany(
        """
        INSERT INTO donations (id, item_id, batch_id, item_name, category, quantity, unit, recipient_org, contact_details, donation_date, status, inventory_deducted, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        donations,
    )
    conn.executemany(
        """
        INSERT INTO shopping_list (id, name, quantity, unit, category, purchased, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        shopping_list,
    )
    conn.execute(
        "INSERT OR REPLACE INTO settings (key, value) VALUES ('expiry_alert_days', '3')"
    )
    conn.executemany(
        "INSERT OR REPLACE INTO counters (name, seq) VALUES (?, ?)",
        [("item", 9), ("batch", 1017), ("usage", 2010), ("donation", 3003), ("shopping", 4003), ("restock", 5001)],
    )


def init_db() -> None:
    conn = get_connection()
    try:
        create_tables(conn)
        count = conn.execute("SELECT COUNT(*) FROM items").fetchone()[0]
        if count == 0:
            seed_demo_data(conn)
        conn.commit()
    finally:
        conn.close()


def reset_demo_data() -> None:
    conn = get_connection()
    try:
        create_tables(conn)
        conn.execute("DELETE FROM batches")
        conn.execute("DELETE FROM items")
        conn.execute("DELETE FROM usage_history")
        conn.execute("DELETE FROM donations")
        conn.execute("DELETE FROM shopping_list")
        conn.execute("DELETE FROM settings")
        conn.execute("DELETE FROM counters")
        seed_demo_data(conn)
        conn.commit()
    finally:
        conn.close()


def next_id(conn: sqlite3.Connection, counter_name: str, prefix: str) -> str:
    row = conn.execute(
        "SELECT seq FROM counters WHERE name = ?", (counter_name,)
    ).fetchone()
    seq = row["seq"] if row else 1
    conn.execute(
        "INSERT OR REPLACE INTO counters (name, seq) VALUES (?, ?)",
        (counter_name, seq + 1),
    )
    return f"{prefix}{seq}"
