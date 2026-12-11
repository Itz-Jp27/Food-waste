/**
 * FoodWise 2.0 — Isolated Demo Authentication Layer
 *
 * IMPORTANT:
 * - This module provides a SIMULATED demonstration authentication experience only.
 * - It is kept strictly separate from future Flask + SQLite real authentication
 *   (which will use server-side password hashing, HTTP-only cookies, CSRF, rate limiting,
 *   and per-user authorization).
 * - Do NOT use this demo layer for real passwords or sensitive personal data.
 */

const DEMO_USERS_KEY = "foodwise_demo_auth_users_v1";
const DEMO_SESSION_KEY = "foodwise_demo_auth_session_v1";

function loadUsers() {
  try {
    const raw = localStorage.getItem(DEMO_USERS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveUsers(users) {
  localStorage.setItem(DEMO_USERS_KEY, JSON.stringify(users));
}

export function getDemoSession() {
  try {
    const localRaw = localStorage.getItem(DEMO_SESSION_KEY);
    if (localRaw) return JSON.parse(localRaw);
    const sessRaw = sessionStorage.getItem(DEMO_SESSION_KEY);
    if (sessRaw) return JSON.parse(sessRaw);
    return null;
  } catch {
    return null;
  }
}

function saveSession(session, remember = true) {
  const payload = JSON.stringify(session);
  if (remember) {
    localStorage.setItem(DEMO_SESSION_KEY, payload);
    sessionStorage.removeItem(DEMO_SESSION_KEY);
  } else {
    sessionStorage.setItem(DEMO_SESSION_KEY, payload);
    localStorage.removeItem(DEMO_SESSION_KEY);
  }
}

export function logoutDemo() {
  localStorage.removeItem(DEMO_SESSION_KEY);
  sessionStorage.removeItem(DEMO_SESSION_KEY);
}

export function startQuickDemoSession() {
  const session = {
    id: "demo-expo-guest",
    name: "Expo Demo Staff",
    email: "expo.demo@foodwise.local",
    isQuickDemo: true,
    loggedInAt: new Date().toISOString(),
  };
  saveSession(session, true);
  return session;
}

export function registerDemoUser({ name, email, password }) {
  const cleanName = String(name || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanName) throw new Error("Full name is required.");
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Please enter a valid email address.");
  }
  if (!password || password.length < 6) {
    throw new Error("Demo password must be at least 6 characters.");
  }

  const users = loadUsers();
  if (users.some((u) => u.email === cleanEmail)) {
    throw new Error("A temporary demo account with this email already exists.");
  }

  const newUser = {
    id: `demo-user-${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    // Demo-only local storage; never used for real security
    demoPasscode: password,
    createdAt: new Date().toISOString(),
  };
  users.push(newUser);
  saveUsers(users);

  const session = {
    id: newUser.id,
    name: newUser.name,
    email: newUser.email,
    isQuickDemo: false,
    loggedInAt: new Date().toISOString(),
  };
  saveSession(session, true);
  return session;
}

export function loginDemoUser({ email, password, remember = true }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error("Please enter your demo email and password.");
  }

  const users = loadUsers();
  const found = users.find((u) => u.email === cleanEmail);
  if (!found || found.demoPasscode !== password) {
    throw new Error("Invalid demo credentials. Register a temporary account or click Explore Demo.");
  }

  const session = {
    id: found.id,
    name: found.name,
    email: found.email,
    isQuickDemo: false,
    loggedInAt: new Date().toISOString(),
  };
  saveSession(session, remember);
  return session;
}

export function requestDemoPasswordReset(email) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Please enter a valid email address.");
  }
  const users = loadUsers();
  const found = users.find((u) => u.email === cleanEmail);
  if (!found) {
    throw new Error("No registered demo account found for that email.");
  }
  return { simulated: true, email: cleanEmail };
}

export function completeDemoPasswordReset(email, newPassword) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!newPassword || newPassword.length < 6) {
    throw new Error("New demo password must be at least 6 characters.");
  }
  const users = loadUsers();
  const idx = users.findIndex((u) => u.email === cleanEmail);
  if (idx === -1) {
    throw new Error("Demo account not found.");
  }
  users[idx] = { ...users[idx], demoPasscode: newPassword };
  saveUsers(users);
  return true;
}

export function updateDemoProfile({ name, email }) {
  const cleanName = String(name || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanName) throw new Error("Profile name is required.");
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Please enter a valid email address.");
  }

  const session = getDemoSession();
  if (!session) throw new Error("No active demo session.");

  if (!session.isQuickDemo) {
    const users = loadUsers();
    const idx = users.findIndex((u) => u.id === session.id);
    if (idx !== -1) {
      users[idx] = { ...users[idx], name: cleanName, email: cleanEmail };
      saveUsers(users);
    }
  }

  const updated = { ...session, name: cleanName, email: cleanEmail };
  const isRemembered = Boolean(localStorage.getItem(DEMO_SESSION_KEY));
  saveSession(updated, isRemembered);
  return updated;
}

export function getUserInitials(name) {
  const parts = String(name || "FW")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "FW";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
