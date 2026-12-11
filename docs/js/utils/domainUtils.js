/**
 * FoodWise 2.0 Domain Logic (used by Demo Mode to mirror Flask backend behavior)
 */

import { getDaysUntilExpiry, parseLocalDate } from "./dateUtils.js";

export const CATEGORIES = [
  "Meat & Poultry",
  "Produce",
  "Dairy & Eggs",
  "Grains & Dry Goods",
  "Bakery",
  "Beverages",
  "Condiments & Spices",
];

export const UNITS = [
  "kg",
  "g",
  "litre",
  "ml",
  "pieces",
  "dozen",
  "packet",
  "loaf",
  "box",
];

export const STORAGE_LOCATIONS = [
  "Walk-in Freezer",
  "Produce Chiller",
  "Dairy Fridge",
  "Dry Vegetable Rack",
  "Dry Pantry",
  "Bakery Shelf",
  "Main Pantry",
];

export const WASTE_REASONS = [
  "Expired",
  "Overstocking",
  "Damaged",
  "Spoiled or rejected",
  "Poor storage",
  "Other",
];

export function getExpiryStatus(expiryDateStr, alertDays = 3) {
  const daysLeft = getDaysUntilExpiry(expiryDateStr);
  if (daysLeft === null) {
    return { code: "unknown", label: "No Date", badgeClass: "badge-neutral", daysLeft: null };
  }
  if (daysLeft < 0) {
    return {
      code: "expired",
      label: "Past Recorded Expiry Date",
      badgeClass: "badge-expired",
      daysLeft,
    };
  }
  if (daysLeft === 0) {
    return {
      code: "today",
      label: "Expires Today",
      badgeClass: "badge-today",
      daysLeft,
    };
  }
  if (daysLeft <= alertDays) {
    return {
      code: "soon",
      label: "Expiring Soon",
      badgeClass: "badge-soon",
      daysLeft,
    };
  }
  return {
    code: "normal",
    label: "Normal",
    badgeClass: "badge-normal",
    daysLeft,
  };
}

export function sortBatchesFEFO(batches) {
  return [...batches].sort((a, b) => {
    const dateA = a.expiryDate || "9999-12-31";
    const dateB = b.expiryDate || "9999-12-31";
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    return (a.receivedDate || "").localeCompare(b.receivedDate || "");
  });
}

export function enrichItems(items, batches, alertDays = 3) {
  return [...items]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((item) => {
      const itemBatches = sortBatchesFEFO(
        batches.filter((b) => b.itemId === item.id)
      ).map((b) => ({
        ...b,
        expiryStatus: getExpiryStatus(b.expiryDate, alertDays),
      }));

      const activeBatches = itemBatches.filter((b) => Number(b.remainingQuantity) > 0);
      const totalAvailable = Number(
        activeBatches
          .reduce((sum, b) => sum + Number(b.remainingQuantity || 0), 0)
          .toFixed(3)
      );

      const earliestBatch = activeBatches[0] || null;
      const minStock = Number(item.minStock || 0);

      let stockStatus = { code: "in_stock", label: "In Stock", badgeClass: "badge-normal" };
      if (totalAvailable <= 0) {
        stockStatus = { code: "out", label: "Out of Stock", badgeClass: "badge-expired" };
      } else if (totalAvailable <= minStock) {
        stockStatus = { code: "low", label: "Low Stock", badgeClass: "badge-low" };
      }

      return {
        ...item,
        storageLocation: item.storageLocation || "Main Pantry",
        batches: itemBatches,
        activeBatches,
        batchCount: activeBatches.length,
        totalAvailable,
        earliestExpiry: earliestBatch ? earliestBatch.expiryDate : null,
        earliestExpiryStatus: earliestBatch ? earliestBatch.expiryStatus : null,
        stockStatus,
      };
    });
}

export function computeDashboardData(items, batches, usageHistory, donations = [], alertDays = 3) {
  const enrichedItems = enrichItems(items, batches, alertDays);
  const activeBatches = sortBatchesFEFO(
    batches
      .filter((b) => Number(b.remainingQuantity) > 0)
      .map((b) => {
        const item = items.find((i) => i.id === b.itemId);
        return {
          ...b,
          itemName: item ? item.name : "Unknown Item",
          category: item ? item.category : "Uncategorized",
          unit: item ? item.unit : "",
          storageLocation: item ? (item.storageLocation || "Main Pantry") : "Main Pantry",
          expiryStatus: getExpiryStatus(b.expiryDate, alertDays),
        };
      })
  );

  const expiringSoon = activeBatches.filter(
    (b) => b.expiryStatus.code === "soon" || b.expiryStatus.code === "today"
  );
  const expired = activeBatches.filter((b) => b.expiryStatus.code === "expired");
  const normal = activeBatches.filter((b) => b.expiryStatus.code === "normal");
  const todayCount = activeBatches.filter((b) => b.expiryStatus.code === "today").length;
  const soonOnlyCount = activeBatches.filter((b) => b.expiryStatus.code === "soon").length;

  const lowStockItems = enrichedItems.filter(
    (i) => i.stockStatus.code === "low" || i.stockStatus.code === "out"
  );

  const totalAvailableQty = Number(
    enrichedItems.reduce((sum, i) => sum + i.totalAvailable, 0).toFixed(2)
  );

  const activeUsage = usageHistory.filter((u) => !u.undone);
  const totalConsumedQty = Number(
    activeUsage
      .filter((u) => u.type === "Consumed")
      .reduce((sum, u) => sum + Number(u.quantity || 0), 0)
      .toFixed(2)
  );
  const totalDiscardedQty = Number(
    activeUsage
      .filter((u) => u.type === "Discarded")
      .reduce((sum, u) => sum + Number(u.quantity || 0), 0)
      .toFixed(2)
  );
  const totalDonatedQty = Number(
    donations
      .reduce((sum, d) => sum + Number(d.quantity || 0), 0)
      .toFixed(2)
  );

  const totalHandled = totalConsumedQty + totalDiscardedQty;
  const wasteReductionRate =
    totalHandled > 0 ? Number(((totalConsumedQty / totalHandled) * 100).toFixed(1)) : 100.0;

  const catMap = new Map();
  for (const item of enrichedItems) {
    const prev = catMap.get(item.category) || {
      category: item.category,
      itemCount: 0,
      totalQty: 0,
    };
    prev.itemCount += 1;
    prev.totalQty = Number((prev.totalQty + item.totalAvailable).toFixed(2));
    catMap.set(item.category, prev);
  }
  const categoryStats = Array.from(catMap.values()).sort(
    (a, b) => b.totalQty - a.totalQty
  );

  const recentActivity = [...usageHistory]
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.id.localeCompare(a.id))
    .slice(0, 6)
    .map((u) => {
      const item = items.find((i) => i.id === u.itemId);
      return {
        ...u,
        itemName: u.itemName || (item ? item.name : "Deleted Item"),
        unit: u.unit || (item ? item.unit : ""),
      };
    });

  return {
    summary: {
      totalItems: enrichedItems.length,
      totalAvailableQty,
      expiringSoonCount: expiringSoon.length,
      expiredBatchesCount: expired.length,
      lowStockCount: lowStockItems.length,
      totalConsumedQty,
      totalDiscardedQty,
      totalDonatedQty,
      wasteReductionRate,
    },
    expiryBreakdown: {
      totalActiveBatches: activeBatches.length,
      normal: normal.length,
      soon: soonOnlyCount,
      today: todayCount,
      expired: expired.length,
    },
    categoryStats,
    recentActivity,
    attentionBatches: [...expired, ...expiringSoon].slice(0, 6),
    lowStockItems: lowStockItems.slice(0, 5),
  };
}

function getIsoWeekKey(dateObj) {
  const d = new Date(Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function computeReportsData(items, usageHistory, donations = [], batches = []) {
  let totalConsumed = 0;
  let totalDiscarded = 0;
  let actualSavedValue = 0;
  let actualWasteValue = 0;

  const batchPriceMap = new Map(
    (batches || []).map((b) => [b.id, Number(b.purchasePrice || 0)])
  );

  const categoryWasteMap = new Map();
  const monthlyMap = new Map();
  const dailyMap = new Map();
  const weeklyMap = new Map();

  const activeDonations = donations.filter((d) => d.status !== "Cancelled");
  const totalDonated = Number(
    activeDonations.reduce((sum, d) => sum + Number(d.quantity || 0), 0).toFixed(2)
  );
  for (const d of activeDonations) {
    actualSavedValue += Number(d.quantity || 0) * (batchPriceMap.get(d.batchId) || 0);
  }

  const enrichedUsage = [...usageHistory]
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.id.localeCompare(a.id))
    .map((entry) => {
      const item = items.find((i) => i.id === entry.itemId);
      const category = entry.category || (item ? item.category : "Other");
      const fullEntry = {
        ...entry,
        itemName: entry.itemName || (item ? item.name : "Deleted Item"),
        category,
        unit: entry.unit || (item ? item.unit : ""),
        reason: entry.reason || "",
        undone: Boolean(entry.undone),
        undoneAt: entry.undoneAt || null,
      };

      if (fullEntry.undone) return fullEntry;

      const qty = Number(entry.quantity || 0);
      const price = batchPriceMap.get(entry.batchId) || 0;
      const dStr = entry.date || "";
      const monthKey = dStr.slice(0, 7);

      if (entry.type === "Consumed") {
        totalConsumed += qty;
        actualSavedValue += qty * price;
      } else if (entry.type === "Discarded") {
        totalDiscarded += qty;
        actualWasteValue += qty * price;
        categoryWasteMap.set(
          category,
          Number(((categoryWasteMap.get(category) || 0) + qty).toFixed(2))
        );
      }

      if (monthKey) {
        const m = monthlyMap.get(monthKey) || { key: monthKey, consumed: 0, discarded: 0 };
        if (entry.type === "Consumed") m.consumed = Number((m.consumed + qty).toFixed(2));
        if (entry.type === "Discarded") m.discarded = Number((m.discarded + qty).toFixed(2));
        monthlyMap.set(monthKey, m);
      }

      if (dStr) {
        const dEntry = dailyMap.get(dStr) || { key: dStr, consumed: 0, discarded: 0 };
        if (entry.type === "Consumed") dEntry.consumed = Number((dEntry.consumed + qty).toFixed(2));
        if (entry.type === "Discarded") dEntry.discarded = Number((dEntry.discarded + qty).toFixed(2));
        dailyMap.set(dStr, dEntry);

        const dt = parseLocalDate(dStr);
        if (dt) {
          const wKey = getIsoWeekKey(dt);
          const wEntry = weeklyMap.get(wKey) || { key: wKey, consumed: 0, discarded: 0 };
          if (entry.type === "Consumed") wEntry.consumed = Number((wEntry.consumed + qty).toFixed(2));
          if (entry.type === "Discarded") wEntry.discarded = Number((wEntry.discarded + qty).toFixed(2));
          weeklyMap.set(wKey, wEntry);
        }
      }

      return fullEntry;
    });

  const totalHandled = totalConsumed + totalDiscarded;
  const wastePercentage =
    totalHandled > 0 ? Number(((totalDiscarded / totalHandled) * 100).toFixed(1)) : 0;

  const savedUnits = totalConsumed + totalDonated;
  const estimatedMoneySaved = Number(actualSavedValue.toFixed(2));
  const estimatedWasteValue = Number(actualWasteValue.toFixed(2));
  const estimatedCo2AvoidedKg = Number((savedUnits * 2.5).toFixed(2));

  const categoryWaste = Array.from(categoryWasteMap.entries())
    .map(([category, quantity]) => ({ category, quantity }))
    .sort((a, b) => b.quantity - a.quantity);

  const monthlySeries = Array.from(monthlyMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((m) => {
      const d = parseLocalDate(`${m.key}-01`);
      const label = d
        ? d.toLocaleDateString("en-US", { month: "short", year: "2-digit" })
        : m.key;
      return { ...m, label };
    });

  const dailySeries = Array.from(dailyMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-10)
    .map((d) => ({
      ...d,
      label: `${d.key.slice(8, 10)}/${d.key.slice(5, 7)}`,
    }));

  const weeklySeries = Array.from(weeklyMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-8)
    .map((w) => ({ ...w, label: w.key }));

  return {
    summary: {
      totalConsumed: Number(totalConsumed.toFixed(2)),
      totalDiscarded: Number(totalDiscarded.toFixed(2)),
      totalDonated,
      wastePercentage,
      totalTransactions: enrichedUsage.length,
      estimatedMoneySaved,
      estimatedWasteValue,
      estimatedCo2AvoidedKg,
    },
    categoryWaste,
    monthlySeries,
    dailySeries,
    weeklySeries,
    usageHistory: enrichedUsage,
  };
}

export function getRecipeEligibleIngredients(items, batches, alertDays = 3) {
  const activeApproaching = sortBatchesFEFO(
    batches.filter((b) => Number(b.remainingQuantity) > 0)
  )
    .map((b) => ({
      ...b,
      expiryStatus: getExpiryStatus(b.expiryDate, alertDays),
    }))
    .filter((b) => b.expiryStatus.code === "soon" || b.expiryStatus.code === "today");

  const byItem = new Map();
  for (const batch of activeApproaching) {
    const item = items.find((i) => i.id === batch.itemId);
    if (!item) continue;

    if (!byItem.has(item.id)) {
      byItem.set(item.id, {
        itemId: item.id,
        name: item.name,
        category: item.category,
        unit: item.unit,
        remainingQuantity: 0,
        earliestExpiryDate: batch.expiryDate,
        earliestStatus: batch.expiryStatus,
        batchCount: 0,
      });
    }
    const entry = byItem.get(item.id);
    entry.remainingQuantity = Number(
      (entry.remainingQuantity + Number(batch.remainingQuantity)).toFixed(3)
    );
    entry.batchCount += 1;
  }

  return Array.from(byItem.values()).sort((a, b) =>
    a.earliestExpiryDate.localeCompare(b.earliestExpiryDate)
  );
}

/**
 * Transparent rule-based Smart Restock Planner.
 * Never counts expired or zero-quantity batches as usable stock.
 */
export function computeRestockPlan(items, batches, shoppingList = [], usageHistory = [], restockHistory = []) {
  const todayIso = new Date().toISOString().slice(0, 10);

  const usableByItem = new Map();
  for (const b of batches) {
    const rem = Number(b.remainingQuantity || 0);
    if (rem > 0 && (b.expiryDate || "") >= todayIso) {
      usableByItem.set(b.itemId, Number(((usableByItem.get(b.itemId) || 0) + rem).toFixed(3)));
    }
  }

  const pendingByName = new Map();
  for (const s of shoppingList) {
    if (!s.purchased) {
      const key = String(s.name || "").trim().toLowerCase();
      pendingByName.set(key, Number(((pendingByName.get(key) || 0) + Number(s.quantity || 0)).toFixed(3)));
    }
  }

  const consumedSum = new Map();
  const consumedCount = new Map();
  for (const u of usageHistory) {
    if (!u.undone && u.type === "Consumed") {
      consumedSum.set(u.itemId, (consumedSum.get(u.itemId) || 0) + Number(u.quantity || 0));
      consumedCount.set(u.itemId, (consumedCount.get(u.itemId) || 0) + 1);
    }
  }

  const urgencyRank = { Critical: 0, High: 1, Normal: 2, Sufficient: 3 };

  const recommendations = items.map((item) => {
    const currentUsable = usableByItem.get(item.id) || 0;
    const minStock = Number(item.minStock || 0);
    const pendingQty = pendingByName.get(item.name.trim().toLowerCase()) || 0;
    const txCount = consumedCount.get(item.id) || 0;
    const avgConsumption = txCount > 0 ? Number(((consumedSum.get(item.id) || 0) / txCount).toFixed(2)) : 0;
    const hasHistory = txCount >= 2;

    const baseTarget = minStock > 0 ? Number((minStock * 1.5).toFixed(2)) : 5;
    const targetStock = hasHistory
      ? Number(Math.max(baseTarget, minStock + avgConsumption).toFixed(2))
      : baseTarget;

    const needed = Number(Math.max(0, targetStock - currentUsable - pendingQty).toFixed(2));
    const needsRestock = currentUsable <= minStock || needed > 0;

    let urgency = "Sufficient";
    if (currentUsable <= 0) urgency = "Critical";
    else if (currentUsable <= minStock) urgency = "High";
    else if (needed > 0) urgency = "Normal";

    const basis = hasHistory
      ? `Includes avg consumption (${avgConsumption} ${item.unit}/use across ${txCount} records)`
      : "Based on minimum stock level (insufficient consumption history)";

    return {
      itemId: item.id,
      name: item.name,
      category: item.category,
      unit: item.unit,
      currentStock: currentUsable,
      minStock,
      targetStock,
      pendingPurchase: pendingQty,
      suggestedQty: needed,
      urgency,
      needsRestock,
      formula: `${targetStock} (Target) - ${currentUsable} (Usable) - ${pendingQty} (Pending) = ${needed} ${item.unit}`,
      basis,
    };
  });

  recommendations.sort((a, b) => (urgencyRank[a.urgency] ?? 9) - (urgencyRank[b.urgency] ?? 9) || b.suggestedQty - a.suggestedQty);

  return {
    recommendations,
    history: [...restockHistory].slice(0, 20),
  };
}

/**
 * Before-and-After Waste Analytics calculation from actual recorded transactions.
 */
export function computeBeforeAfterComparison(usageHistory, donations = [], {
  beforeStart,
  beforeEnd,
  afterStart,
  afterEnd,
  category = "all",
  itemId = "all",
}) {
  const active = usageHistory.filter((u) => !u.undone);

  const filterItemCat = (u) => {
    const matchCat = category === "all" || u.category === category;
    const matchItem = itemId === "all" || u.itemId === itemId;
    return matchCat && matchItem;
  };

  const inRange = (d, start, end) => {
    if (!d) return false;
    if (start && d < start) return false;
    if (end && d > end) return false;
    return true;
  };

  let beforeWaste = 0;
  let afterWaste = 0;
  let beforeConsumed = 0;
  let afterConsumed = 0;

  const catBefore = new Map();
  const catAfter = new Map();
  const itemWasteMap = new Map();

  for (const u of active) {
    if (!filterItemCat(u)) continue;
    const qty = Number(u.quantity || 0);
    const isBefore = inRange(u.date, beforeStart, beforeEnd);
    const isAfter = inRange(u.date, afterStart, afterEnd);

    if (u.type === "Discarded") {
      if (isBefore) {
        beforeWaste += qty;
        catBefore.set(u.category, (catBefore.get(u.category) || 0) + qty);
      }
      if (isAfter) {
        afterWaste += qty;
        catAfter.set(u.category, (catAfter.get(u.category) || 0) + qty);
      }
      if (isBefore || isAfter) {
        const key = u.itemName || "Item";
        itemWasteMap.set(key, Number(((itemWasteMap.get(key) || 0) + qty).toFixed(2)));
      }
    } else if (u.type === "Consumed") {
      if (isBefore) beforeConsumed += qty;
      if (isAfter) afterConsumed += qty;
    }
  }

  let beforeDonated = 0;
  let afterDonated = 0;
  for (const d of donations) {
    if (category !== "all" && d.category !== category) continue;
    const qty = Number(d.quantity || 0);
    if (inRange(d.donationDate, beforeStart, beforeEnd)) beforeDonated += qty;
    if (inRange(d.donationDate, afterStart, afterEnd)) afterDonated += qty;
  }

  beforeWaste = Number(beforeWaste.toFixed(2));
  afterWaste = Number(afterWaste.toFixed(2));
  const difference = Number((beforeWaste - afterWaste).toFixed(2));

  let percentageChange = null;
  if (beforeWaste > 0) {
    percentageChange = Number((((beforeWaste - afterWaste) / beforeWaste) * 100).toFixed(1));
  }

  const allCats = Array.from(new Set([...catBefore.keys(), ...catAfter.keys()]));
  const categoryComparison = allCats.map((c) => ({
    category: c,
    before: Number((catBefore.get(c) || 0).toFixed(2)),
    after: Number((catAfter.get(c) || 0).toFixed(2)),
  }));

  const topWastedItems = Array.from(itemWasteMap.entries())
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  return {
    beforeWaste,
    afterWaste,
    difference,
    percentageChange,
    beforeConsumed: Number(beforeConsumed.toFixed(2)),
    afterConsumed: Number(afterConsumed.toFixed(2)),
    beforeDonated: Number(beforeDonated.toFixed(2)),
    afterDonated: Number(afterDonated.toFixed(2)),
    categoryComparison,
    topWastedItems,
  };
}

/**
 * Waste Reason Intelligence: aggregates real discard transactions by reason & ingredient
 * and generates transparent rule-based recommendations.
 */
export function computeWasteReasonInsights(usageHistory, { startDate = "", endDate = "", category = "all", itemId = "all" } = {}) {
  const discards = usageHistory.filter((u) => {
    if (u.undone || u.type !== "Discarded") return false;
    if (startDate && u.date < startDate) return false;
    if (endDate && u.date > endDate) return false;
    if (category !== "all" && u.category !== category) return false;
    if (itemId !== "all" && u.itemId !== itemId) return false;
    return true;
  });

  const byReasonMap = new Map();
  const byIngredientMap = new Map();
  const byMonthMap = new Map();
  let totalWasted = 0;

  for (const d of discards) {
    const qty = Number(d.quantity || 0);
    totalWasted += qty;
    const reason = d.reason && WASTE_REASONS.includes(d.reason) ? d.reason : d.reason || "Other";
    byReasonMap.set(reason, Number(((byReasonMap.get(reason) || 0) + qty).toFixed(2)));

    const ingKey = `${d.itemName} (${d.unit || "units"})`;
    byIngredientMap.set(ingKey, Number(((byIngredientMap.get(ingKey) || 0) + qty).toFixed(2)));

    const mKey = (d.date || "").slice(0, 7);
    if (mKey) {
      byMonthMap.set(mKey, Number(((byMonthMap.get(mKey) || 0) + qty).toFixed(2)));
    }
  }

  const byReason = Array.from(byReasonMap.entries())
    .map(([reason, quantity]) => ({ reason, quantity }))
    .sort((a, b) => b.quantity - a.quantity);

  const byIngredient = Array.from(byIngredientMap.entries())
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((a, b) => b.quantity - a.quantity);

  const monthlyTrend = Array.from(byMonthMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, quantity]) => {
      const dt = parseLocalDate(`${month}-01`);
      const label = dt ? dt.toLocaleDateString("en-US", { month: "short", year: "2-digit" }) : month;
      return { month, label, quantity };
    });

  const topReason = byReason[0] || null;
  const recommendations = [];

  if (topReason) {
    if (topReason.reason === "Expired") {
      recommendations.push({
        title: "Tighten FEFO rotation & order smaller batches",
        detail: `${topReason.quantity} units were discarded due to "Expired". Review Expiry & Alerts daily and use Recipe Suggestions before batches expire.`,
      });
    } else if (topReason.reason === "Overstocking") {
      recommendations.push({
        title: "Lower target stock in Smart Restock Planner",
        detail: `${topReason.quantity} units were discarded due to "Overstocking". Reduce purchase quantities for slower-moving items.`,
      });
    } else if (topReason.reason === "Poor storage" || topReason.reason === "Damaged") {
      recommendations.push({
        title: "Inspect chiller/pantry storage conditions",
        detail: `${topReason.quantity} units were lost to "${topReason.reason}". Check temperature logs and packaging in affected storage locations.`,
      });
    } else if (topReason.reason === "Spoiled or rejected") {
      recommendations.push({
        title: "Inspect supplier deliveries on arrival",
        detail: `${topReason.quantity} units were recorded as "Spoiled or rejected". Verify quality at receiving before logging batches.`,
      });
    }
  }
  if (byIngredient[0]) {
    recommendations.push({
      title: `Prioritize ${byIngredient[0].name} waste reduction`,
      detail: `${byIngredient[0].name} has the highest recorded waste (${byIngredient[0].quantity} units) in this period. Consider donating surplus earlier.`,
    });
  }

  return {
    totalWasted: Number(totalWasted.toFixed(2)),
    recordCount: discards.length,
    topReason,
    byReason,
    byIngredient,
    monthlyTrend,
    recommendations,
  };
}

/**
 * Transparent rule-based Consumption Forecasting.
 * avgDaily = totalConsumed / daysInPeriod
 * estimatedDaysRemaining = currentUsableStock / avgDaily
 */
export function computeConsumptionForecasts(items, batches, usageHistory, shoppingList = [], { daysPeriod = 30, category = "all", itemId = "all" } = {}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysPeriod);
  const cutoffIso = cutoffDate.toISOString().slice(0, 10);

  const usableByItem = new Map();
  for (const b of batches) {
    const rem = Number(b.remainingQuantity || 0);
    if (rem > 0 && (b.expiryDate || "") >= todayIso) {
      usableByItem.set(b.itemId, Number(((usableByItem.get(b.itemId) || 0) + rem).toFixed(3)));
    }
  }

  const pendingByName = new Map();
  for (const s of shoppingList) {
    if (!s.purchased) {
      const k = String(s.name || "").trim().toLowerCase();
      pendingByName.set(k, (pendingByName.get(k) || 0) + Number(s.quantity || 0));
    }
  }

  const consumedInWindow = new Map();
  const txCountInWindow = new Map();
  for (const u of usageHistory) {
    if (u.undone || u.type !== "Consumed") continue;
    if ((u.date || "") < cutoffIso) continue;
    consumedInWindow.set(u.itemId, (consumedInWindow.get(u.itemId) || 0) + Number(u.quantity || 0));
    txCountInWindow.set(u.itemId, (txCountInWindow.get(u.itemId) || 0) + 1);
  }

  const rows = items
    .filter((i) => (category === "all" || i.category === category) && (itemId === "all" || i.id === itemId))
    .map((item) => {
      const usable = usableByItem.get(item.id) || 0;
      const totalConsumed = Number((consumedInWindow.get(item.id) || 0).toFixed(2));
      const txCount = txCountInWindow.get(item.id) || 0;
      const avgDaily = Number((totalConsumed / daysPeriod).toFixed(3));
      const pending = pendingByName.get(item.name.trim().toLowerCase()) || 0;

      let daysRemaining = null;
      if (avgDaily > 0) {
        daysRemaining = Number((usable / avgDaily).toFixed(1));
      }

      const projected7d = Number((avgDaily * 7).toFixed(2));
      const targetStock = Number(Math.max(item.minStock * 1.5, projected7d).toFixed(2));
      const suggestedRestock = Number(Math.max(0, targetStock - usable - pending).toFixed(2));

      let status = "Insufficient History";
      let badgeClass = "badge-neutral";
      if (avgDaily > 0) {
        if (daysRemaining <= 3) { status = "May Run Out Soon"; badgeClass = "badge-expired"; }
        else if (daysRemaining <= 7) { status = "Monitor Closely"; badgeClass = "badge-soon"; }
        else if (daysRemaining >= 45 && usable > item.minStock * 2) { status = "Potential Overstock"; badgeClass = "badge-today"; }
        else { status = "Balanced Forecast"; badgeClass = "badge-normal"; }
      }

      return {
        itemId: item.id,
        name: item.name,
        category: item.category,
        unit: item.unit,
        usableStock: usable,
        totalConsumed,
        txCount,
        avgDaily,
        daysRemaining,
        projected7d,
        suggestedRestock,
        status,
        badgeClass,
      };
    });

  return {
    daysPeriod,
    rows: rows.sort((a, b) => (a.daysRemaining ?? 9999) - (b.daysRemaining ?? 9999)),
  };
}
