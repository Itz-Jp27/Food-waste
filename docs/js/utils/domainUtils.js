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
  "Past Expiry Date",
  "Spoiled / Damaged",
  "Quality Issue",
  "Over-prepared",
  "Storage Failure",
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

export function computeReportsData(items, usageHistory, donations = []) {
  let totalConsumed = 0;
  let totalDiscarded = 0;

  const categoryWasteMap = new Map();
  const monthlyMap = new Map();
  const dailyMap = new Map();
  const weeklyMap = new Map();

  const totalDonated = Number(
    donations.reduce((sum, d) => sum + Number(d.quantity || 0), 0).toFixed(2)
  );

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
      const dStr = entry.date || "";
      const monthKey = dStr.slice(0, 7);

      if (entry.type === "Consumed") {
        totalConsumed += qty;
      } else if (entry.type === "Discarded") {
        totalDiscarded += qty;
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
  const estimatedMoneySaved = Number((savedUnits * 120).toFixed(2));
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
