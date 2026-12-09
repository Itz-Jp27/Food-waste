"""
FoodWise SQLite Database Initialization & Seeding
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


def create_tables(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS items (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            unit TEXT NOT NULL,
            min_stock REAL NOT NULL DEFAULT 0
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


def seed_demo_data(conn: sqlite3.Connection) -> None:
    items = [
        ("item-1", "Chicken", "Meat & Poultry", "kg", 8),
        ("item-2", "Tomatoes", "Produce", "kg", 6),
        ("item-3", "Potatoes", "Produce", "kg", 10),
        ("item-4", "Milk", "Dairy & Eggs", "litre", 12),
        ("item-5", "Rice", "Grains & Dry Goods", "kg", 15),
        ("item-6", "Onions", "Produce", "kg", 8),
        ("item-7", "Bread", "Bakery", "loaf", 10),
        ("item-8", "Eggs", "Dairy & Eggs", "dozen", 5),
    ]

    batches = [
        # Chicken (10 kg total, min 8 -> In Stock; one expiring soon, one normal)
        ("B-1001", "item-1", 6, 3.5, _offset_date(-4), _offset_date(1)),
        ("B-1002", "item-1", 8, 6.5, _offset_date(-1), _offset_date(6)),
        # Tomatoes (4.5 kg total, min 6 -> Low Stock; one past expiry, one expires today)
        ("B-1003", "item-2", 5, 1.5, _offset_date(-6), _offset_date(-1)),
        ("B-1004", "item-2", 4, 3.0, _offset_date(-3), _offset_date(0)),
        # Potatoes (22 kg total, min 10 -> In Stock)
        ("B-1005", "item-3", 12, 10.0, _offset_date(-5), _offset_date(14)),
        ("B-1006", "item-3", 15, 12.0, _offset_date(-2), _offset_date(21)),
        # Milk (9 litre total, min 12 -> Low Stock)
        ("B-1007", "item-4", 10, 4.0, _offset_date(-3), _offset_date(2)),
        ("B-1008", "item-4", 6, 5.0, _offset_date(-1), _offset_date(5)),
        # Rice (35 kg total, min 15 -> In Stock)
        ("B-1009", "item-5", 25, 20.0, _offset_date(-20), _offset_date(90)),
        ("B-1010", "item-5", 15, 15.0, _offset_date(-5), _offset_date(120)),
        # Onions (6 kg total, min 8 -> Low Stock)
        ("B-1011", "item-6", 5, 2.0, _offset_date(-10), _offset_date(3)),
        ("B-1012", "item-6", 5, 4.0, _offset_date(-2), _offset_date(18)),
        # Bread (8 loaf total, min 10 -> Low Stock)
        ("B-1013", "item-7", 6, 2.0, _offset_date(-5), _offset_date(-2)),
        ("B-1014", "item-7", 8, 6.0, _offset_date(-2), _offset_date(0)),
        # Eggs (9 dozen total, min 5 -> In Stock)
        ("B-1015", "item-8", 5, 3.0, _offset_date(-7), _offset_date(2)),
        ("B-1016", "item-8", 6, 6.0, _offset_date(-1), _offset_date(12)),
    ]

    usage_history = [
        ("U-2001", "item-1", "Chicken", "Meat & Poultry", "kg", "B-1001", "Consumed", 2.5, _offset_date(-2), "Canteen lunch curry prep"),
        ("U-2002", "item-2", "Tomatoes", "Produce", "kg", "B-1003", "Consumed", 2.5, _offset_date(-3), "Salad and sauce prep"),
        ("U-2003", "item-2", "Tomatoes", "Produce", "kg", "B-1003", "Discarded", 1.0, _offset_date(-1), "Bruised / overripe units removed"),
        ("U-2004", "item-4", "Milk", "Dairy & Eggs", "litre", "B-1007", "Consumed", 6.0, _offset_date(-1), "Morning tea and coffee service"),
        ("U-2005", "item-7", "Bread", "Bakery", "loaf", "B-1013", "Discarded", 1.0, _offset_date(-1), "Past recorded expiry date"),
        ("U-2006", "item-5", "Rice", "Grains & Dry Goods", "kg", "B-1009", "Consumed", 5.0, _offset_month_date(-1, 18), "Monthly bulk kitchen usage"),
        ("U-2007", "item-3", "Potatoes", "Produce", "kg", "B-1005", "Consumed", 2.0, _offset_month_date(-1, 22), "Side dish preparation"),
        ("U-2008", "item-6", "Onions", "Produce", "kg", "B-1011", "Discarded", 1.5, _offset_month_date(-2, 14), "Sprouted stock discarded"),
        ("U-2009", "item-8", "Eggs", "Dairy & Eggs", "dozen", "B-1015", "Consumed", 2.0, _offset_month_date(-2, 20), "Breakfast service"),
    ]

    conn.executemany(
        "INSERT INTO items (id, name, category, unit, min_stock) VALUES (?, ?, ?, ?, ?)",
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
        INSERT INTO usage_history (id, item_id, item_name, category, unit, batch_id, type, quantity, date, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        usage_history,
    )
    conn.execute(
        "INSERT OR REPLACE INTO settings (key, value) VALUES ('expiry_alert_days', '3')"
    )
    conn.executemany(
        "INSERT OR REPLACE INTO counters (name, seq) VALUES (?, ?)",
        [("item", 9), ("batch", 1017), ("usage", 2010)],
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
