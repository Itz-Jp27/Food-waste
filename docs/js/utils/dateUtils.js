/**
 * Date Utilities
 * Stores dates internally as ISO (YYYY-MM-DD) and displays in DD/MM/YYYY format.
 */

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function offsetDateISO(days = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function offsetMonthDateISO(monthsOffset, dayOfMonth = 15) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + monthsOffset);
  const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(dayOfMonth, maxDay));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseLocalDate(isoStr) {
  if (!isoStr || typeof isoStr !== "string") return null;
  const parts = isoStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function getDaysUntilExpiry(expiryIso) {
  const exp = parseLocalDate(expiryIso);
  const today = parseLocalDate(getTodayISO());
  if (!exp || !today) return null;
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((exp.getTime() - today.getTime()) / msPerDay);
}

/**
 * Formats an ISO YYYY-MM-DD date string as DD/MM/YYYY for display.
 */
export function formatDateDisplay(isoStr) {
  if (!isoStr || typeof isoStr !== "string") return "—";
  const parts = isoStr.split("-");
  if (parts.length !== 3) return isoStr;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

export function formatRelativeDays(daysLeft) {
  if (daysLeft === null || daysLeft === undefined) return "";
  if (daysLeft < 0) {
    const abs = Math.abs(daysLeft);
    return `${abs} day${abs === 1 ? "" : "s"} past`;
  }
  if (daysLeft === 0) return "Today";
  return `In ${daysLeft} day${daysLeft === 1 ? "" : "s"}`;
}
