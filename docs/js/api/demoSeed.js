/**
 * FoodWise 40-Ingredient Reconciled Demo Dataset
 * Every batch's remainingQuantity = quantityReceived - (consumed + discarded + active_deducted_donations).
 */

import { offsetDateISO } from "../utils/dateUtils.js";

export function buildReconciledDemoSeed() {
  const items = [
    // Vegetables (10)
    { id: "item-1", name: "Tomato", category: "Produce", unit: "kg", minStock: 8, storageLocation: "Produce Chiller" },
    { id: "item-2", name: "Onion", category: "Produce", unit: "kg", minStock: 10, storageLocation: "Dry Vegetable Rack" },
    { id: "item-3", name: "Potato", category: "Produce", unit: "kg", minStock: 15, storageLocation: "Dry Vegetable Rack" },
    { id: "item-4", name: "Carrot", category: "Produce", unit: "kg", minStock: 6, storageLocation: "Produce Chiller" },
    { id: "item-5", name: "Cabbage", category: "Produce", unit: "kg", minStock: 5, storageLocation: "Produce Chiller" },
    { id: "item-6", name: "Spinach", category: "Produce", unit: "kg", minStock: 4, storageLocation: "Produce Chiller" },
    { id: "item-7", name: "Capsicum", category: "Produce", unit: "kg", minStock: 4, storageLocation: "Produce Chiller" },
    { id: "item-8", name: "Cucumber", category: "Produce", unit: "kg", minStock: 5, storageLocation: "Produce Chiller" },
    { id: "item-9", name: "Cauliflower", category: "Produce", unit: "kg", minStock: 5, storageLocation: "Produce Chiller" },
    { id: "item-10", name: "Green Peas", category: "Produce", unit: "kg", minStock: 4, storageLocation: "Walk-in Freezer" },
    // Fruits (6)
    { id: "item-11", name: "Apple", category: "Produce", unit: "kg", minStock: 6, storageLocation: "Fruit Chiller" },
    { id: "item-12", name: "Banana", category: "Produce", unit: "dozen", minStock: 5, storageLocation: "Fruit Rack" },
    { id: "item-13", name: "Orange", category: "Produce", unit: "kg", minStock: 5, storageLocation: "Fruit Chiller" },
    { id: "item-14", name: "Mango", category: "Produce", unit: "kg", minStock: 4, storageLocation: "Fruit Rack" },
    { id: "item-15", name: "Grapes", category: "Produce", unit: "kg", minStock: 3, storageLocation: "Fruit Chiller" },
    { id: "item-16", name: "Papaya", category: "Produce", unit: "kg", minStock: 4, storageLocation: "Fruit Rack" },
    // Dairy & Eggs (6)
    { id: "item-17", name: "Milk", category: "Dairy & Eggs", unit: "litre", minStock: 15, storageLocation: "Dairy Fridge" },
    { id: "item-18", name: "Curd", category: "Dairy & Eggs", unit: "kg", minStock: 8, storageLocation: "Dairy Fridge" },
    { id: "item-19", name: "Paneer", category: "Dairy & Eggs", unit: "kg", minStock: 5, storageLocation: "Dairy Fridge" },
    { id: "item-20", name: "Butter", category: "Dairy & Eggs", unit: "kg", minStock: 3, storageLocation: "Dairy Fridge" },
    { id: "item-21", name: "Cheese", category: "Dairy & Eggs", unit: "kg", minStock: 3, storageLocation: "Dairy Fridge" },
    { id: "item-22", name: "Eggs", category: "Dairy & Eggs", unit: "dozen", minStock: 8, storageLocation: "Dairy Fridge" },
    // Grains & Pulses (6)
    { id: "item-23", name: "Rice", category: "Grains & Dry Goods", unit: "kg", minStock: 20, storageLocation: "Dry Pantry" },
    { id: "item-24", name: "Wheat Flour", category: "Grains & Dry Goods", unit: "kg", minStock: 15, storageLocation: "Dry Pantry" },
    { id: "item-25", name: "Toor Dal", category: "Grains & Dry Goods", unit: "kg", minStock: 10, storageLocation: "Dry Pantry" },
    { id: "item-26", name: "Chickpeas", category: "Grains & Dry Goods", unit: "kg", minStock: 8, storageLocation: "Dry Pantry" },
    { id: "item-27", name: "Oats", category: "Grains & Dry Goods", unit: "kg", minStock: 5, storageLocation: "Dry Pantry" },
    { id: "item-28", name: "Poha", category: "Grains & Dry Goods", unit: "kg", minStock: 6, storageLocation: "Dry Pantry" },
    // Meat & Poultry (3)
    { id: "item-29", name: "Chicken", category: "Meat & Poultry", unit: "kg", minStock: 10, storageLocation: "Walk-in Freezer" },
    { id: "item-30", name: "Fish", category: "Meat & Poultry", unit: "kg", minStock: 6, storageLocation: "Walk-in Freezer" },
    { id: "item-31", name: "Mutton", category: "Meat & Poultry", unit: "kg", minStock: 5, storageLocation: "Walk-in Freezer" },
    // Bakery & Beverages (4)
    { id: "item-32", name: "Bread", category: "Bakery", unit: "loaf", minStock: 12, storageLocation: "Bakery Shelf" },
    { id: "item-33", name: "Buns", category: "Bakery", unit: "packet", minStock: 8, storageLocation: "Bakery Shelf" },
    { id: "item-34", name: "Orange Juice", category: "Beverages", unit: "litre", minStock: 6, storageLocation: "Beverage Chiller" },
    { id: "item-35", name: "Coffee Powder", category: "Beverages", unit: "kg", minStock: 3, storageLocation: "Dry Pantry" },
    // Cooking Essentials & Spices (5)
    { id: "item-36", name: "Cooking Oil", category: "Condiments & Spices", unit: "litre", minStock: 10, storageLocation: "Dry Pantry" },
    { id: "item-37", name: "Sugar", category: "Condiments & Spices", unit: "kg", minStock: 10, storageLocation: "Dry Pantry" },
    { id: "item-38", name: "Salt", category: "Condiments & Spices", unit: "kg", minStock: 5, storageLocation: "Dry Pantry" },
    { id: "item-39", name: "Turmeric Powder", category: "Condiments & Spices", unit: "kg", minStock: 2, storageLocation: "Spice Rack" },
    { id: "item-40", name: "Garam Masala", category: "Condiments & Spices", unit: "kg", minStock: 2, storageLocation: "Spice Rack" },
  ];

  const itemMap = new Map(items.map((i) => [i.id, i]));

  const rawBatches = [
    ["B-1001", "item-1", 10, offsetDateISO(-8), offsetDateISO(-2), 40, "FreshFarm Co."],
    ["B-1002", "item-1", 12, offsetDateISO(-3), offsetDateISO(1), 42, "FreshFarm Co."],
    ["B-1003", "item-1", 8, offsetDateISO(-1), offsetDateISO(5), 45, "GreenValley Farms"],
    ["B-1004", "item-2", 15, offsetDateISO(-22), offsetDateISO(3), 36, "AgriWholesale"],
    ["B-1005", "item-2", 12, offsetDateISO(-4), offsetDateISO(20), 38, "AgriWholesale"],
    ["B-1006", "item-3", 25, offsetDateISO(-18), offsetDateISO(12), 30, "AgriWholesale"],
    ["B-1007", "item-3", 20, offsetDateISO(-3), offsetDateISO(28), 32, "GreenValley Farms"],
    ["B-1008", "item-4", 8, offsetDateISO(-6), offsetDateISO(2), 50, "FreshFarm Co."],
    ["B-1009", "item-4", 6, offsetDateISO(-1), offsetDateISO(9), 52, "FreshFarm Co."],
    ["B-1010", "item-5", 6, offsetDateISO(-15), offsetDateISO(-5), 28, "GreenValley Farms"],
    ["B-1011", "item-5", 7, offsetDateISO(-2), offsetDateISO(6), 30, "GreenValley Farms"],
    ["B-1012", "item-6", 5, offsetDateISO(-3), offsetDateISO(0), 60, "OrganicRoots"],
    ["B-1013", "item-7", 6, offsetDateISO(-4), offsetDateISO(2), 75, "FreshFarm Co."],
    ["B-1014", "item-7", 5, offsetDateISO(-1), offsetDateISO(8), 78, "FreshFarm Co."],
    ["B-1015", "item-8", 8, offsetDateISO(-3), offsetDateISO(3), 40, "GreenValley Farms"],
    ["B-1016", "item-9", 6, offsetDateISO(-4), offsetDateISO(4), 45, "FreshFarm Co."],
    ["B-1017", "item-10", 10, offsetDateISO(-12), offsetDateISO(45), 95, "ColdChain Foods"],
    ["B-1018", "item-11", 10, offsetDateISO(-7), offsetDateISO(5), 140, "Orchard Direct"],
    ["B-1019", "item-11", 8, offsetDateISO(-2), offsetDateISO(14), 145, "Orchard Direct"],
    ["B-1020", "item-12", 8, offsetDateISO(-4), offsetDateISO(0), 55, "Tropical Growers"],
    ["B-1021", "item-12", 6, offsetDateISO(-1), offsetDateISO(4), 58, "Tropical Growers"],
    ["B-1022", "item-13", 9, offsetDateISO(-5), offsetDateISO(7), 90, "Orchard Direct"],
    ["B-1023", "item-14", 6, offsetDateISO(-5), offsetDateISO(2), 130, "Tropical Growers"],
    ["B-1024", "item-15", 4, offsetDateISO(-7), offsetDateISO(-1), 110, "Orchard Direct"],
    ["B-1025", "item-15", 5, offsetDateISO(-1), offsetDateISO(6), 115, "Orchard Direct"],
    ["B-1026", "item-16", 7, offsetDateISO(-3), offsetDateISO(3), 60, "Tropical Growers"],
    ["B-1027", "item-17", 15, offsetDateISO(-4), offsetDateISO(1), 62, "Nandini Dairy"],
    ["B-1028", "item-17", 12, offsetDateISO(-1), offsetDateISO(4), 64, "Nandini Dairy"],
    ["B-1029", "item-18", 10, offsetDateISO(-3), offsetDateISO(2), 70, "Nandini Dairy"],
    ["B-1030", "item-18", 8, offsetDateISO(-1), offsetDateISO(6), 72, "Nandini Dairy"],
    ["B-1031", "item-19", 6, offsetDateISO(-3), offsetDateISO(2), 340, "Nandini Dairy"],
    ["B-1032", "item-20", 5, offsetDateISO(-10), offsetDateISO(40), 480, "Amul Distributors"],
    ["B-1033", "item-21", 5, offsetDateISO(-8), offsetDateISO(35), 520, "Amul Distributors"],
    ["B-1034", "item-22", 10, offsetDateISO(-8), offsetDateISO(2), 75, "FarmFresh Poultry"],
    ["B-1035", "item-22", 12, offsetDateISO(-2), offsetDateISO(14), 78, "FarmFresh Poultry"],
    ["B-1036", "item-23", 20, offsetDateISO(-55), offsetDateISO(60), 58, "GrainMart"],
    ["B-1037", "item-23", 30, offsetDateISO(-20), offsetDateISO(120), 60, "GrainMart"],
    ["B-1038", "item-23", 25, offsetDateISO(-3), offsetDateISO(180), 62, "GrainMart"],
    ["B-1039", "item-24", 25, offsetDateISO(-25), offsetDateISO(75), 42, "GrainMart"],
    ["B-1040", "item-24", 20, offsetDateISO(-5), offsetDateISO(95), 44, "GrainMart"],
    ["B-1041", "item-25", 18, offsetDateISO(-20), offsetDateISO(110), 145, "GrainMart"],
    ["B-1042", "item-26", 12, offsetDateISO(-15), offsetDateISO(140), 115, "GrainMart"],
    ["B-1043", "item-27", 10, offsetDateISO(-14), offsetDateISO(90), 160, "HealthyHarvest"],
    ["B-1044", "item-28", 6, offsetDateISO(-12), offsetDateISO(60), 55, "GrainMart"],
    ["B-1045", "item-29", 12, offsetDateISO(-5), offsetDateISO(1), 240, "PrimeMeats"],
    ["B-1046", "item-29", 10, offsetDateISO(-1), offsetDateISO(7), 245, "PrimeMeats"],
    ["B-1047", "item-30", 6, offsetDateISO(-3), offsetDateISO(2), 380, "Coastal Catch"],
    ["B-1048", "item-31", 8, offsetDateISO(-4), offsetDateISO(5), 680, "PrimeMeats"],
    ["B-1049", "item-32", 8, offsetDateISO(-5), offsetDateISO(-2), 45, "City Bakery"],
    ["B-1050", "item-32", 10, offsetDateISO(-2), offsetDateISO(0), 45, "City Bakery"],
    ["B-1051", "item-32", 8, offsetDateISO(0), offsetDateISO(3), 46, "City Bakery"],
    ["B-1052", "item-33", 10, offsetDateISO(-2), offsetDateISO(2), 35, "City Bakery"],
    ["B-1053", "item-34", 10, offsetDateISO(-6), offsetDateISO(10), 110, "Orchard Direct"],
    ["B-1054", "item-35", 5, offsetDateISO(-15), offsetDateISO(180), 420, "Coorg Roasters"],
    ["B-1055", "item-36", 20, offsetDateISO(-30), offsetDateISO(180), 155, "PurePress Oils"],
    ["B-1056", "item-36", 15, offsetDateISO(-5), offsetDateISO(220), 158, "PurePress Oils"],
    ["B-1057", "item-37", 20, offsetDateISO(-20), offsetDateISO(240), 44, "GrainMart"],
    ["B-1058", "item-38", 12, offsetDateISO(-35), offsetDateISO(365), 22, "GrainMart"],
    ["B-1059", "item-39", 4, offsetDateISO(-25), offsetDateISO(200), 210, "SpiceBazaar"],
    ["B-1060", "item-40", 3, offsetDateISO(-18), offsetDateISO(180), 350, "SpiceBazaar"],
  ];

  const rawUsage = [
    ["U-2001", "item-23", "B-1036", "Consumed", 15, offsetDateISO(-48), "Kitchen Prep", "Bulk lunch prep"],
    ["U-2002", "item-23", "B-1036", "Discarded", 5, offsetDateISO(-42), "Poor storage", "Moisture damage in old sack"],
    ["U-2003", "item-24", "B-1039", "Consumed", 6, offsetDateISO(-40), "Kitchen Prep", "Chapati & roti service"],
    ["U-2004", "item-36", "B-1055", "Consumed", 5, offsetDateISO(-38), "Kitchen Prep", "Frying & curry base"],
    ["U-2005", "item-37", "B-1057", "Consumed", 4, offsetDateISO(-36), "Beverage Service", "Tea & desserts"],
    ["U-2006", "item-25", "B-1041", "Consumed", 4, offsetDateISO(-35), "Kitchen Prep", "Daily dal"],
    ["U-2007", "item-2", "B-1004", "Discarded", 4, offsetDateISO(-34), "Overstocking", "Excess onion stock sprouted"],
    ["U-2008", "item-3", "B-1006", "Discarded", 3.5, offsetDateISO(-33), "Damaged", "Crushed during unloading"],
    ["U-2009", "item-26", "B-1042", "Consumed", 3, offsetDateISO(-32), "Kitchen Prep", "Chana masala"],
    ["U-2010", "item-23", "B-1037", "Consumed", 10, offsetDateISO(-18), "Kitchen Prep", "Canteen meal service"],
    ["U-2011", "item-24", "B-1039", "Consumed", 5, offsetDateISO(-16), "Kitchen Prep", "Roti & paratha service"],
    ["U-2012", "item-5", "B-1010", "Consumed", 5, offsetDateISO(-14), "Kitchen Prep", "Stir-fry & salad"],
    ["U-2013", "item-5", "B-1010", "Discarded", 1, offsetDateISO(-13), "Expired", "Outer leaves wilted"],
    ["U-2014", "item-1", "B-1001", "Consumed", 7, offsetDateISO(-7), "Kitchen Prep", "Tomato gravy & soup"],
    ["U-2015", "item-1", "B-1001", "Discarded", 1.5, offsetDateISO(-5), "Spoiled or rejected", "Overripe tomatoes removed"],
    ["U-2016", "item-1", "B-1002", "Consumed", 4, offsetDateISO(-2), "Kitchen Prep", "Fresh salad prep"],
    ["U-2017", "item-2", "B-1004", "Consumed", 6, offsetDateISO(-10), "Kitchen Prep", "Curry & sambar base"],
    ["U-2018", "item-3", "B-1006", "Consumed", 8, offsetDateISO(-9), "Kitchen Prep", "Aloo curry & fries"],
    ["U-2019", "item-4", "B-1008", "Consumed", 4, offsetDateISO(-4), "Kitchen Prep", "Mixed veg & pulao"],
    ["U-2020", "item-6", "B-1012", "Consumed", 3, offsetDateISO(-1), "Kitchen Prep", "Palak paneer prep"],
    ["U-2021", "item-7", "B-1013", "Consumed", 3, offsetDateISO(-2), "Kitchen Prep", "Fried rice & noodles"],
    ["U-2022", "item-8", "B-1015", "Consumed", 4, offsetDateISO(-1), "Kitchen Prep", "Raita & salads"],
    ["U-2023", "item-9", "B-1016", "Consumed", 3.5, offsetDateISO(-2), "Kitchen Prep", "Gobi manchurian"],
    ["U-2024", "item-11", "B-1018", "Consumed", 4, offsetDateISO(-4), "Counter / Sales", "Fruit counter"],
    ["U-2025", "item-12", "B-1020", "Consumed", 5, offsetDateISO(-2), "Breakfast Service", "Milkshakes & fruit"],
    ["U-2026", "item-14", "B-1023", "Consumed", 3.5, offsetDateISO(-3), "Beverage Service", "Mango lassi"],
    ["U-2027", "item-15", "B-1024", "Consumed", 2, offsetDateISO(-5), "Counter / Sales", "Fruit bowls"],
    ["U-2028", "item-15", "B-1024", "Discarded", 1, offsetDateISO(-1), "Expired", "Past recorded expiry date"],
    ["U-2029", "item-17", "B-1027", "Consumed", 10, offsetDateISO(-2), "Beverage Service", "Tea, coffee & curd"],
    ["U-2030", "item-18", "B-1029", "Consumed", 6, offsetDateISO(-1), "Kitchen Prep", "Raita & lassi"],
    ["U-2031", "item-19", "B-1031", "Consumed", 4, offsetDateISO(-1), "Kitchen Prep", "Paneer tikka & curry"],
    ["U-2032", "item-22", "B-1034", "Consumed", 6, offsetDateISO(-3), "Breakfast Service", "Omelettes & boiled eggs"],
    ["U-2033", "item-29", "B-1045", "Consumed", 7, offsetDateISO(-2), "Kitchen Prep", "Canteen chicken curry"],
    ["U-2034", "item-30", "B-1047", "Consumed", 3.5, offsetDateISO(-1), "Kitchen Prep", "Fish fry lunch special"],
    ["U-2035", "item-32", "B-1049", "Consumed", 5, offsetDateISO(-3), "Breakfast Service", "Toast & sandwiches"],
    ["U-2036", "item-32", "B-1049", "Discarded", 1.5, offsetDateISO(-1), "Expired", "Past recorded expiry date"],
    ["U-2037", "item-32", "B-1050", "Consumed", 4, offsetDateISO(-1), "Breakfast Service", "Morning sandwiches"],
    ["U-2038", "item-33", "B-1052", "Consumed", 5, offsetDateISO(-1), "Counter / Sales", "Burger buns"],
    ["U-2039", "item-34", "B-1053", "Consumed", 4, offsetDateISO(-3), "Beverage Service", "Fresh juice counter"],
    ["U-2040", "item-38", "B-1058", "Consumed", 1, offsetDateISO(-20), "Kitchen Prep", "Seasoning"],
    ["U-2041", "item-28", "B-1044", "Consumed", 3.5, offsetDateISO(-6), "Breakfast Service", "Morning poha"],
    ["U-2042", "item-20", "B-1032", "Consumed", 1.5, offsetDateISO(-5), "Breakfast Service", "Toast & pav bhaji"],
    ["U-2043", "item-21", "B-1033", "Consumed", 1.2, offsetDateISO(-4), "Kitchen Prep", "Sandwiches"],
    ["U-2044", "item-40", "B-1060", "Consumed", 0.5, offsetDateISO(-5), "Kitchen Prep", "Spice blend"],
    ["U-2045", "item-16", "B-1026", "Discarded", 1, offsetDateISO(-1), "Other", "Bruised during prep"],
  ];

  const rawDonations = [
    ["D-3001", "item-23", "B-1037", 5, "Campus Community Kitchen (Demo)", "kitchen@campus.demo", offsetDateISO(-10), "Completed", true, "Unopened 5kg rice bag"],
    ["D-3002", "item-3", "B-1006", 4, "City Food Share Trust (Demo)", "555-0142 (Demo)", offsetDateISO(-4), "Completed", true, "Surplus clean potatoes"],
    ["D-3003", "item-11", "B-1018", 2, "RNSIT Hostel Mess (Demo)", "mess@rnsit.demo", offsetDateISO(-2), "Pending collection", true, "Afternoon pickup scheduled"],
    ["D-3004", "item-32", "B-1050", 2, "Hope Shelter (Demo)", "555-0199 (Demo)", offsetDateISO(0), "Reserved", true, "Same-day bakery rescue"],
    ["D-3005", "item-13", "B-1022", 2, "Youth Care Home (Demo)", "care@youth.demo", offsetDateISO(-6), "Cancelled", false, "Cancelled; stock retained"],
  ];

  const deductions = new Map();
  for (const u of rawUsage) {
    deductions.set(u[2], (deductions.get(u[2]) || 0) + Number(u[4]));
  }
  for (const d of rawDonations) {
    if (d[8] && d[7] !== "Cancelled") {
      deductions.set(d[2], (deductions.get(d[2]) || 0) + Number(d[3]));
    }
  }

  const batches = rawBatches.map(([id, itemId, qtyRec, receivedDate, expiryDate, purchasePrice, supplier]) => ({
    id,
    itemId,
    quantityReceived: qtyRec,
    remainingQuantity: Number(Math.max(0, qtyRec - (deductions.get(id) || 0)).toFixed(3)),
    receivedDate,
    expiryDate,
    purchasePrice,
    supplier,
  }));

  const usageHistory = rawUsage.map(([id, itemId, batchId, type, quantity, date, reason, notes]) => {
    const it = itemMap.get(itemId);
    return {
      id,
      itemId,
      itemName: it.name,
      category: it.category,
      unit: it.unit,
      batchId,
      type,
      quantity,
      date,
      reason,
      notes,
      undone: false,
      undoneAt: null,
    };
  });

  const donations = rawDonations.map(([id, itemId, batchId, quantity, recipientOrg, contactDetails, donationDate, status, inventoryDeducted, notes]) => {
    const it = itemMap.get(itemId);
    return {
      id,
      itemId,
      batchId,
      itemName: it.name,
      category: it.category,
      quantity,
      unit: it.unit,
      recipientOrg,
      contactDetails,
      donationDate,
      status,
      inventoryDeducted,
      notes,
    };
  });

  const shoppingList = [
    { id: "S-4001", name: "Milk", quantity: 15, unit: "litre", category: "Dairy & Eggs", purchased: false, notes: "Low-stock replenishment" },
    { id: "S-4002", name: "Spinach", quantity: 6, unit: "kg", category: "Produce", purchased: false, notes: "Expiring today; fresh restock" },
    { id: "S-4003", name: "Paneer", quantity: 6, unit: "kg", category: "Dairy & Eggs", purchased: false, notes: "Below minimum stock" },
    { id: "S-4004", name: "Fish", quantity: 6, unit: "kg", category: "Meat & Poultry", purchased: false, notes: "Weekend menu prep" },
    { id: "S-4005", name: "Bread", quantity: 12, unit: "loaf", category: "Bakery", purchased: true, notes: "Delivered this morning" },
    { id: "S-4006", name: "Sugar", quantity: 10, unit: "kg", category: "Condiments & Spices", purchased: true, notes: "Pantry restocked" },
  ];

  const restockHistory = [
    { id: "R-5001", itemId: "item-32", itemName: "Bread", quantity: 8, unit: "loaf", status: "Received -> Inventory", date: offsetDateISO(0), notes: "Created batch B-1051" },
    { id: "R-5002", itemId: "item-17", itemName: "Milk", quantity: 15, unit: "litre", status: "Approved -> Shopping List", date: offsetDateISO(-1), notes: "Added to pending purchases" },
    { id: "R-5003", itemId: "item-19", itemName: "Paneer", quantity: 6, unit: "kg", status: "Approved -> Shopping List", date: offsetDateISO(-1), notes: "Low-stock replenishment" },
    { id: "R-5004", itemId: "item-23", itemName: "Rice", quantity: 25, unit: "kg", status: "Received -> Inventory", date: offsetDateISO(-3), notes: "Created batch B-1038" },
  ];

  return {
    items,
    batches,
    usageHistory,
    donations,
    shoppingList,
    restockHistory,
    settings: { expiryAlertDays: 3 },
    counters: { itemSeq: 41, batchSeq: 1061, usageSeq: 2046, donationSeq: 3006, shoppingSeq: 4007, restockSeq: 5005 },
  };
}
