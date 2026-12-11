"""
FoodWise SQLite Database Initialization, Safe Migrations & 40-Ingredient Reconciled Seeding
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
            purchase_price REAL NOT NULL DEFAULT 0,
            supplier TEXT NOT NULL DEFAULT '',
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
    if not _column_exists(conn, "batches", "purchase_price"):
        conn.execute("ALTER TABLE batches ADD COLUMN purchase_price REAL NOT NULL DEFAULT 0")
    if not _column_exists(conn, "batches", "supplier"):
        conn.execute("ALTER TABLE batches ADD COLUMN supplier TEXT NOT NULL DEFAULT ''")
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
    # 40 Realistic Ingredients across 7 categories
    items = [
        # Vegetables (10)
        ("item-1", "Tomato", "Produce", "kg", 8, "Produce Chiller"),
        ("item-2", "Onion", "Produce", "kg", 10, "Dry Vegetable Rack"),
        ("item-3", "Potato", "Produce", "kg", 15, "Dry Vegetable Rack"),
        ("item-4", "Carrot", "Produce", "kg", 6, "Produce Chiller"),
        ("item-5", "Cabbage", "Produce", "kg", 5, "Produce Chiller"),
        ("item-6", "Spinach", "Produce", "kg", 4, "Produce Chiller"),
        ("item-7", "Capsicum", "Produce", "kg", 4, "Produce Chiller"),
        ("item-8", "Cucumber", "Produce", "kg", 5, "Produce Chiller"),
        ("item-9", "Cauliflower", "Produce", "kg", 5, "Produce Chiller"),
        ("item-10", "Green Peas", "Produce", "kg", 4, "Walk-in Freezer"),
        # Fruits (6)
        ("item-11", "Apple", "Produce", "kg", 6, "Fruit Chiller"),
        ("item-12", "Banana", "Produce", "dozen", 5, "Fruit Rack"),
        ("item-13", "Orange", "Produce", "kg", 5, "Fruit Chiller"),
        ("item-14", "Mango", "Produce", "kg", 4, "Fruit Rack"),
        ("item-15", "Grapes", "Produce", "kg", 3, "Fruit Chiller"),
        ("item-16", "Papaya", "Produce", "kg", 4, "Fruit Rack"),
        # Dairy & Eggs (6)
        ("item-17", "Milk", "Dairy & Eggs", "litre", 15, "Dairy Fridge"),
        ("item-18", "Curd", "Dairy & Eggs", "kg", 8, "Dairy Fridge"),
        ("item-19", "Paneer", "Dairy & Eggs", "kg", 5, "Dairy Fridge"),
        ("item-20", "Butter", "Dairy & Eggs", "kg", 3, "Dairy Fridge"),
        ("item-21", "Cheese", "Dairy & Eggs", "kg", 3, "Dairy Fridge"),
        ("item-22", "Eggs", "Dairy & Eggs", "dozen", 8, "Dairy Fridge"),
        # Grains & Pulses (6)
        ("item-23", "Rice", "Grains & Dry Goods", "kg", 20, "Dry Pantry"),
        ("item-24", "Wheat Flour", "Grains & Dry Goods", "kg", 15, "Dry Pantry"),
        ("item-25", "Toor Dal", "Grains & Dry Goods", "kg", 10, "Dry Pantry"),
        ("item-26", "Chickpeas", "Grains & Dry Goods", "kg", 8, "Dry Pantry"),
        ("item-27", "Oats", "Grains & Dry Goods", "kg", 5, "Dry Pantry"),
        ("item-28", "Poha", "Grains & Dry Goods", "kg", 6, "Dry Pantry"),
        # Meat & Poultry (3)
        ("item-29", "Chicken", "Meat & Poultry", "kg", 10, "Walk-in Freezer"),
        ("item-30", "Fish", "Meat & Poultry", "kg", 6, "Walk-in Freezer"),
        ("item-31", "Mutton", "Meat & Poultry", "kg", 5, "Walk-in Freezer"),
        # Bakery & Beverages (4)
        ("item-32", "Bread", "Bakery", "loaf", 12, "Bakery Shelf"),
        ("item-33", "Buns", "Bakery", "packet", 8, "Bakery Shelf"),
        ("item-34", "Orange Juice", "Beverages", "litre", 6, "Beverage Chiller"),
        ("item-35", "Coffee Powder", "Beverages", "kg", 3, "Dry Pantry"),
        # Cooking Essentials & Spices (5)
        ("item-36", "Cooking Oil", "Condiments & Spices", "litre", 10, "Dry Pantry"),
        ("item-37", "Sugar", "Condiments & Spices", "kg", 10, "Dry Pantry"),
        ("item-38", "Salt", "Condiments & Spices", "kg", 5, "Dry Pantry"),
        ("item-39", "Turmeric Powder", "Condiments & Spices", "kg", 2, "Spice Rack"),
        ("item-40", "Garam Masala", "Condiments & Spices", "kg", 2, "Spice Rack"),
    ]

    item_lookup = {it[0]: it for it in items}

    # Batches: (id, item_id, qty_received, received_date, expiry_date, purchase_price_per_unit, supplier)
    # Remaining quantity will be computed strictly from: qty_received - (consumed + discarded + active_donated)
    raw_batches = [
        # Tomato (near-expiry + expired + fresh)
        ("B-1001", "item-1", 10, _offset_date(-8), _offset_date(-2), 40, "FreshFarm Co."),
        ("B-1002", "item-1", 12, _offset_date(-3), _offset_date(1), 42, "FreshFarm Co."),
        ("B-1003", "item-1", 8, _offset_date(-1), _offset_date(5), 45, "GreenValley Farms"),
        # Onion
        ("B-1004", "item-2", 15, _offset_date(-22), _offset_date(3), 36, "AgriWholesale"),
        ("B-1005", "item-2", 12, _offset_date(-4), _offset_date(20), 38, "AgriWholesale"),
        # Potato
        ("B-1006", "item-3", 25, _offset_date(-18), _offset_date(12), 30, "AgriWholesale"),
        ("B-1007", "item-3", 20, _offset_date(-3), _offset_date(28), 32, "GreenValley Farms"),
        # Carrot
        ("B-1008", "item-4", 8, _offset_date(-6), _offset_date(2), 50, "FreshFarm Co."),
        ("B-1009", "item-4", 6, _offset_date(-1), _offset_date(9), 52, "FreshFarm Co."),
        # Cabbage (historical zero-remaining + active)
        ("B-1010", "item-5", 6, _offset_date(-15), _offset_date(-5), 28, "GreenValley Farms"),
        ("B-1011", "item-5", 7, _offset_date(-2), _offset_date(6), 30, "GreenValley Farms"),
        # Spinach (low stock, expires today)
        ("B-1012", "item-6", 5, _offset_date(-3), _offset_date(0), 60, "OrganicRoots"),
        # Capsicum
        ("B-1013", "item-7", 6, _offset_date(-4), _offset_date(2), 75, "FreshFarm Co."),
        ("B-1014", "item-7", 5, _offset_date(-1), _offset_date(8), 78, "FreshFarm Co."),
        # Cucumber
        ("B-1015", "item-8", 8, _offset_date(-3), _offset_date(3), 40, "GreenValley Farms"),
        # Cauliflower (low stock)
        ("B-1016", "item-9", 6, _offset_date(-4), _offset_date(4), 45, "FreshFarm Co."),
        # Green Peas
        ("B-1017", "item-10", 10, _offset_date(-12), _offset_date(45), 95, "ColdChain Foods"),
        # Apple
        ("B-1018", "item-11", 10, _offset_date(-7), _offset_date(5), 140, "Orchard Direct"),
        ("B-1019", "item-11", 8, _offset_date(-2), _offset_date(14), 145, "Orchard Direct"),
        # Banana (expires today + normal)
        ("B-1020", "item-12", 8, _offset_date(-4), _offset_date(0), 55, "Tropical Growers"),
        ("B-1021", "item-12", 6, _offset_date(-1), _offset_date(4), 58, "Tropical Growers"),
        # Orange
        ("B-1022", "item-13", 9, _offset_date(-5), _offset_date(7), 90, "Orchard Direct"),
        # Mango (low stock, approaching expiry)
        ("B-1023", "item-14", 6, _offset_date(-5), _offset_date(2), 130, "Tropical Growers"),
        # Grapes (expired batch + fresh)
        ("B-1024", "item-15", 4, _offset_date(-7), _offset_date(-1), 110, "Orchard Direct"),
        ("B-1025", "item-15", 5, _offset_date(-1), _offset_date(6), 115, "Orchard Direct"),
        # Papaya
        ("B-1026", "item-16", 7, _offset_date(-3), _offset_date(3), 60, "Tropical Growers"),
        # Milk (multiple batches, low stock)
        ("B-1027", "item-17", 15, _offset_date(-4), _offset_date(1), 62, "Nandini Dairy"),
        ("B-1028", "item-17", 12, _offset_date(-1), _offset_date(4), 64, "Nandini Dairy"),
        # Curd
        ("B-1029", "item-18", 10, _offset_date(-3), _offset_date(2), 70, "Nandini Dairy"),
        ("B-1030", "item-18", 8, _offset_date(-1), _offset_date(6), 72, "Nandini Dairy"),
        # Paneer (low stock)
        ("B-1031", "item-19", 6, _offset_date(-3), _offset_date(2), 340, "Nandini Dairy"),
        # Butter
        ("B-1032", "item-20", 5, _offset_date(-10), _offset_date(40), 480, "Amul Distributors"),
        # Cheese
        ("B-1033", "item-21", 5, _offset_date(-8), _offset_date(35), 520, "Amul Distributors"),
        # Eggs
        ("B-1034", "item-22", 10, _offset_date(-8), _offset_date(2), 75, "FarmFresh Poultry"),
        ("B-1035", "item-22", 12, _offset_date(-2), _offset_date(14), 78, "FarmFresh Poultry"),
        # Rice (high stock + historical zero batch)
        ("B-1036", "item-23", 20, _offset_date(-55), _offset_date(60), 58, "GrainMart"),
        ("B-1037", "item-23", 30, _offset_date(-20), _offset_date(120), 60, "GrainMart"),
        ("B-1038", "item-23", 25, _offset_date(-3), _offset_date(180), 62, "GrainMart"),
        # Wheat Flour
        ("B-1039", "item-24", 25, _offset_date(-25), _offset_date(75), 42, "GrainMart"),
        ("B-1040", "item-24", 20, _offset_date(-5), _offset_date(95), 44, "GrainMart"),
        # Toor Dal
        ("B-1041", "item-25", 18, _offset_date(-20), _offset_date(110), 145, "GrainMart"),
        # Chickpeas
        ("B-1042", "item-26", 12, _offset_date(-15), _offset_date(140), 115, "GrainMart"),
        # Oats
        ("B-1043", "item-27", 10, _offset_date(-14), _offset_date(90), 160, "HealthyHarvest"),
        # Poha (low stock)
        ("B-1044", "item-28", 6, _offset_date(-12), _offset_date(60), 55, "GrainMart"),
        # Chicken
        ("B-1045", "item-29", 12, _offset_date(-5), _offset_date(1), 240, "PrimeMeats"),
        ("B-1046", "item-29", 10, _offset_date(-1), _offset_date(7), 245, "PrimeMeats"),
        # Fish (low stock)
        ("B-1047", "item-30", 6, _offset_date(-3), _offset_date(2), 380, "Coastal Catch"),
        # Mutton
        ("B-1048", "item-31", 8, _offset_date(-4), _offset_date(5), 680, "PrimeMeats"),
        # Bread (expired + expires today)
        ("B-1049", "item-32", 8, _offset_date(-5), _offset_date(-2), 45, "City Bakery"),
        ("B-1050", "item-32", 10, _offset_date(-2), _offset_date(0), 45, "City Bakery"),
        ("B-1051", "item-32", 8, _offset_date(0), _offset_date(3), 46, "City Bakery"),
        # Buns
        ("B-1052", "item-33", 10, _offset_date(-2), _offset_date(2), 35, "City Bakery"),
        # Orange Juice
        ("B-1053", "item-34", 10, _offset_date(-6), _offset_date(10), 110, "Orchard Direct"),
        # Coffee Powder (zero consumption example)
        ("B-1054", "item-35", 5, _offset_date(-15), _offset_date(180), 420, "Coorg Roasters"),
        # Cooking Oil
        ("B-1055", "item-36", 20, _offset_date(-30), _offset_date(180), 155, "PurePress Oils"),
        ("B-1056", "item-36", 15, _offset_date(-5), _offset_date(220), 158, "PurePress Oils"),
        # Sugar
        ("B-1057", "item-37", 20, _offset_date(-20), _offset_date(240), 44, "GrainMart"),
        # Salt (insufficient history example)
        ("B-1058", "item-38", 12, _offset_date(-35), _offset_date(365), 22, "GrainMart"),
        # Turmeric Powder (zero consumption)
        ("B-1059", "item-39", 4, _offset_date(-25), _offset_date(200), 210, "SpiceBazaar"),
        # Garam Masala
        ("B-1060", "item-40", 3, _offset_date(-18), _offset_date(180), 350, "SpiceBazaar"),
    ]

    # Usage & Discard History (Before-period: -55..-31d, After-period: -30..0d)
    # Note: Every transaction references a real batch above.
    usage_rows = [
        # Prior period (-55 to -31 days) — higher waste to show realistic Before-and-After improvement
        ("U-2001", "item-23", "B-1036", "Consumed", 15.0, _offset_date(-48), "Kitchen Prep", "Bulk lunch prep"),
        ("U-2002", "item-23", "B-1036", "Discarded", 5.0, _offset_date(-42), "Poor storage", "Moisture damage in old sack"),
        ("U-2003", "item-24", "B-1039", "Consumed", 6.0, _offset_date(-40), "Kitchen Prep", "Chapati & roti service"),
        ("U-2004", "item-36", "B-1055", "Consumed", 5.0, _offset_date(-38), "Kitchen Prep", "Frying & curry base"),
        ("U-2005", "item-37", "B-1057", "Consumed", 4.0, _offset_date(-36), "Beverage Service", "Tea & desserts"),
        ("U-2006", "item-25", "B-1041", "Consumed", 4.0, _offset_date(-35), "Kitchen Prep", "Daily dal"),
        ("U-2007", "item-2", "B-1004", "Discarded", 4.0, _offset_date(-34), "Overstocking", "Excess onion stock sprouted"),
        ("U-2008", "item-3", "B-1006", "Discarded", 3.5, _offset_date(-33), "Damaged", "Crushed during unloading"),
        ("U-2009", "item-26", "B-1042", "Consumed", 3.0, _offset_date(-32), "Kitchen Prep", "Chana masala"),

        # Current period (-30 to 0 days) — lower waste, active consumption
        ("U-2010", "item-23", "B-1037", "Consumed", 10.0, _offset_date(-18), "Kitchen Prep", "Canteen meal service"),
        ("U-2011", "item-24", "B-1039", "Consumed", 5.0, _offset_date(-16), "Kitchen Prep", "Roti & paratha service"),
        ("U-2012", "item-5", "B-1010", "Consumed", 5.0, _offset_date(-14), "Kitchen Prep", "Stir-fry & salad"),
        ("U-2013", "item-5", "B-1010", "Discarded", 1.0, _offset_date(-13), "Expired", "Outer leaves wilted"),
        ("U-2014", "item-1", "B-1001", "Consumed", 7.0, _offset_date(-7), "Kitchen Prep", "Tomato gravy & soup"),
        ("U-2015", "item-1", "B-1001", "Discarded", 1.5, _offset_date(-5), "Spoiled or rejected", "Overripe tomatoes removed"),
        ("U-2016", "item-1", "B-1002", "Consumed", 4.0, _offset_date(-2), "Kitchen Prep", "Fresh salad prep"),
        ("U-2017", "item-2", "B-1004", "Consumed", 6.0, _offset_date(-10), "Kitchen Prep", "Curry & sambar base"),
        ("U-2018", "item-3", "B-1006", "Consumed", 8.0, _offset_date(-9), "Kitchen Prep", "Aloo curry & fries"),
        ("U-2019", "item-4", "B-1008", "Consumed", 4.0, _offset_date(-4), "Kitchen Prep", "Mixed veg & pulao"),
        ("U-2020", "item-6", "B-1012", "Consumed", 3.0, _offset_date(-1), "Kitchen Prep", "Palak paneer prep"),
        ("U-2021", "item-7", "B-1013", "Consumed", 3.0, _offset_date(-2), "Kitchen Prep", "Fried rice & noodles"),
        ("U-2022", "item-8", "B-1015", "Consumed", 4.0, _offset_date(-1), "Kitchen Prep", "Raita & salads"),
        ("U-2023", "item-9", "B-1016", "Consumed", 3.5, _offset_date(-2), "Kitchen Prep", "Gobi manchurian"),
        ("U-2024", "item-11", "B-1018", "Consumed", 4.0, _offset_date(-4), "Counter / Sales", "Fruit counter"),
        ("U-2025", "item-12", "B-1020", "Consumed", 5.0, _offset_date(-2), "Breakfast Service", "Milkshakes & fruit"),
        ("U-2026", "item-14", "B-1023", "Consumed", 3.5, _offset_date(-3), "Beverage Service", "Mango lassi"),
        ("U-2027", "item-15", "B-1024", "Consumed", 2.0, _offset_date(-5), "Counter / Sales", "Fruit bowls"),
        ("U-2028", "item-15", "B-1024", "Discarded", 1.0, _offset_date(-1), "Expired", "Past recorded expiry date"),
        ("U-2029", "item-17", "B-1027", "Consumed", 10.0, _offset_date(-2), "Beverage Service", "Tea, coffee & curd"),
        ("U-2030", "item-18", "B-1029", "Consumed", 6.0, _offset_date(-1), "Kitchen Prep", "Raita & lassi"),
        ("U-2031", "item-19", "B-1031", "Consumed", 4.0, _offset_date(-1), "Kitchen Prep", "Paneer tikka & curry"),
        ("U-2032", "item-22", "B-1034", "Consumed", 6.0, _offset_date(-3), "Breakfast Service", "Omelettes & boiled eggs"),
        ("U-2033", "item-29", "B-1045", "Consumed", 7.0, _offset_date(-2), "Kitchen Prep", "Canteen chicken curry"),
        ("U-2034", "item-30", "B-1047", "Consumed", 3.5, _offset_date(-1), "Kitchen Prep", "Fish fry lunch special"),
        ("U-2035", "item-32", "B-1049", "Consumed", 5.0, _offset_date(-3), "Breakfast Service", "Toast & sandwiches"),
        ("U-2036", "item-32", "B-1049", "Discarded", 1.5, _offset_date(-1), "Expired", "Past recorded expiry date"),
        ("U-2037", "item-32", "B-1050", "Consumed", 4.0, _offset_date(-1), "Breakfast Service", "Morning sandwiches"),
        ("U-2038", "item-33", "B-1052", "Consumed", 5.0, _offset_date(-1), "Counter / Sales", "Burger buns"),
        ("U-2039", "item-34", "B-1053", "Consumed", 4.0, _offset_date(-3), "Beverage Service", "Fresh juice counter"),
        ("U-2040", "item-38", "B-1058", "Consumed", 1.0, _offset_date(-20), "Kitchen Prep", "Seasoning"),
        ("U-2041", "item-28", "B-1044", "Consumed", 3.5, _offset_date(-6), "Breakfast Service", "Morning poha"),
        ("U-2042", "item-20", "B-1032", "Consumed", 1.5, _offset_date(-5), "Breakfast Service", "Toast & pav bhaji"),
        ("U-2043", "item-21", "B-1033", "Consumed", 1.2, _offset_date(-4), "Kitchen Prep", "Sandwiches"),
        ("U-2044", "item-40", "B-1060", "Consumed", 0.5, _offset_date(-5), "Kitchen Prep", "Spice blend"),
        ("U-2045", "item-16", "B-1026", "Discarded", 1.0, _offset_date(-1), "Other", "Bruised during prep"),
    ]

    # Donations: (id, item_id, batch_id, qty, recipient, contact, date, status, deduct_flag, notes)
    donation_rows = [
        ("D-3001", "item-23", "B-1037", 5.0, "Campus Community Kitchen (Demo)", "kitchen@campus.demo", _offset_date(-10), "Completed", 1, "Unopened 5kg rice bag"),
        ("D-3002", "item-3", "B-1006", 4.0, "City Food Share Trust (Demo)", "555-0142 (Demo)", _offset_date(-4), "Completed", 1, "Surplus clean potatoes"),
        ("D-3003", "item-11", "B-1018", 2.0, "RNSIT Hostel Mess (Demo)", "mess@rnsit.demo", _offset_date(-2), "Pending collection", 1, "Afternoon pickup scheduled"),
        ("D-3004", "item-32", "B-1050", 2.0, "Hope Shelter (Demo)", "555-0199 (Demo)", _offset_date(0), "Reserved", 1, "Same-day bakery rescue"),
        ("D-3005", "item-13", "B-1022", 2.0, "Youth Care Home (Demo)", "care@youth.demo", _offset_date(-6), "Cancelled", 0, "Cancelled; stock retained"),
    ]

    # Reconcile every batch's remaining_quantity mathematically:
    # remaining = received - (consumed + discarded + active_deducted_donations)
    deductions = {}
    for u in usage_rows:
        bid = u[2]
        deductions[bid] = deductions.get(bid, 0.0) + float(u[4])
    for d in donation_rows:
        if d[8] == 1 and d[7] != "Cancelled":
            bid = d[2]
            deductions[bid] = deductions.get(bid, 0.0) + float(d[3])

    batches_to_insert = []
    for b in raw_batches:
        bid, iid, qty_rec, rec_d, exp_d, price, supplier = b
        rem = round(max(0.0, float(qty_rec) - deductions.get(bid, 0.0)), 3)
        batches_to_insert.append((bid, iid, qty_rec, rem, rec_d, exp_d, price, supplier))

    usage_to_insert = []
    for u in usage_rows:
        uid, iid, bid, utype, qty, udate, reason, notes = u
        it = item_lookup[iid]
        usage_to_insert.append((uid, iid, it[1], it[2], it[3], bid, utype, qty, udate, reason, notes, 0, None))

    donations_to_insert = []
    for d in donation_rows:
        did, iid, bid, qty, org, contact, ddate, status, inv_ded, notes = d
        it = item_lookup[iid]
        donations_to_insert.append((did, iid, bid, it[1], it[2], qty, it[3], org, contact, ddate, status, inv_ded, notes))

    shopping_list = [
        ("S-4001", "Milk", 15, "litre", "Dairy & Eggs", 0, "Low-stock replenishment"),
        ("S-4002", "Spinach", 6, "kg", "Produce", 0, "Expiring today; fresh restock"),
        ("S-4003", "Paneer", 6, "kg", "Dairy & Eggs", 0, "Below minimum stock"),
        ("S-4004", "Fish", 6, "kg", "Meat & Poultry", 0, "Weekend menu prep"),
        ("S-4005", "Bread", 12, "loaf", "Bakery", 1, "Delivered this morning"),
        ("S-4006", "Sugar", 10, "kg", "Condiments & Spices", 1, "Pantry restocked"),
    ]

    restock_history = [
        ("R-5001", "item-32", "Bread", 8, "loaf", "Received -> Inventory", _offset_date(0), "Created batch B-1051"),
        ("R-5002", "item-17", "Milk", 15, "litre", "Approved -> Shopping List", _offset_date(-1), "Added to pending purchases"),
        ("R-5003", "item-19", "Paneer", 6, "kg", "Approved -> Shopping List", _offset_date(-1), "Low-stock replenishment"),
        ("R-5004", "item-23", "Rice", 25, "kg", "Received -> Inventory", _offset_date(-3), "Created batch B-1038"),
    ]

    conn.executemany(
        "INSERT INTO items (id, name, category, unit, min_stock, storage_location) VALUES (?, ?, ?, ?, ?, ?)",
        items,
    )
    conn.executemany(
        """
        INSERT INTO batches (id, item_id, quantity_received, remaining_quantity, received_date, expiry_date, purchase_price, supplier)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        batches_to_insert,
    )
    conn.executemany(
        """
        INSERT INTO usage_history (id, item_id, item_name, category, unit, batch_id, type, quantity, date, reason, notes, undone, undone_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        usage_to_insert,
    )
    conn.executemany(
        """
        INSERT INTO donations (id, item_id, batch_id, item_name, category, quantity, unit, recipient_org, contact_details, donation_date, status, inventory_deducted, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        donations_to_insert,
    )
    conn.executemany(
        """
        INSERT INTO shopping_list (id, name, quantity, unit, category, purchased, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        shopping_list,
    )
    conn.executemany(
        """
        INSERT INTO restock_history (id, item_id, item_name, quantity, unit, status, date, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        restock_history,
    )
    conn.execute(
        "INSERT OR REPLACE INTO settings (key, value) VALUES ('expiry_alert_days', '3')"
    )
    conn.executemany(
        "INSERT OR REPLACE INTO counters (name, seq) VALUES (?, ?)",
        [("item", 41), ("batch", 1061), ("usage", 2046), ("donation", 3006), ("shopping", 4007), ("restock", 5005)],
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
        conn.execute("DELETE FROM restock_history")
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
