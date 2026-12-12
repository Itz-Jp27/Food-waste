/**
 * FoodWise 2.0 — Demo Authentication Screens (Login, Register, Forgot Password)
 */

import {
  startQuickDemoSession,
  loginDemoUser,
  registerDemoUser,
  requestDemoPasswordReset,
  completeDemoPasswordReset,
} from "../auth/demoAuth.js";
import { escapeHtml } from "../utils/formatUtils.js";
import { mountAuthBackdrop3D, destroyScene } from "../components/scene3d.js";

function evaluateStrength(pw) {
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (!pw) return { pct: 0, label: "", color: "#e2e8f0" };
  if (score <= 1) return { pct: 25, label: "Weak", color: "#dc2626" };
  if (score === 2) return { pct: 55, label: "Fair", color: "#d97706" };
  if (score === 3) return { pct: 80, label: "Good", color: "#059669" };
  return { pct: 100, label: "Strong", color: "#047857" };
}

function wirePasswordToggles(root) {
  root.querySelectorAll(".password-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = root.querySelector(`#${btn.dataset.target}`);
      if (!input) return;
      const isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";
      btn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
      btn.innerHTML = `<i data-lucide="${isHidden ? "eye-off" : "eye"}"></i>`;
      if (window.lucide?.createIcons) window.lucide.createIcons();
    });
  });
}

function playLoginTransition(userName, onDone) {
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReduced) {
    onDone();
    return;
  }
  const overlay = document.createElement("div");
  overlay.className = "login-transition-overlay";
  overlay.innerHTML = `
    <div class="food-assemble-stage" aria-hidden="true">
      <div class="food-assemble-chip">🥬</div>
      <div class="food-assemble-chip">🍅</div>
      <div class="food-assemble-chip">🌱</div>
    </div>
    <div style="font-weight:700;font-size:16px;color:var(--text-primary);">Preparing FoodWise for ${escapeHtml(userName)}...</div>
    <div class="progress-track" style="width:190px;height:6px;">
      <div class="progress-fill green" id="login-trans-bar" style="width:15%;"></div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => {
    const bar = document.getElementById("login-trans-bar");
    if (bar) bar.style.width = "100%";
  });
  setTimeout(() => {
    overlay.remove();
    onDone();
  }, 380);
}

export function renderAuthScreen(container, { onAuthenticated, showToast, refreshIcons }) {
  let view = "login"; // 'login' | 'register' | 'forgot' | 'reset'
  let resetEmail = "";

  const render = () => {
    const brandPanel = `
      <div class="auth-brand-panel">
        <div>
          <div class="brand" style="margin-bottom:18px;">
            <span class="brand-icon"><i data-lucide="sprout"></i></span>
            <span class="brand-text" style="font-size:20px;">FoodWise 2.0</span>
          </div>
          <h2 style="margin:0 0 10px;font-size:22px;line-height:1.3;color:var(--text-primary);">
            Smart Food Waste Reduction &amp; Batch Expiry Management
          </h2>
          <p style="margin:0 0 18px;color:var(--text-secondary);font-size:13.5px;">
            Designed for grocery shops, food stores, and college canteens to track FEFO batches, monitor low stock, suggest recipes, and manage surplus donations.
          </p>
          <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;color:var(--text-secondary);">
            <div style="display:flex;align-items:center;gap:8px;"><i data-lucide="check-circle-2" style="width:16px;height:16px;color:var(--green-primary);"></i><span>Quick Demo Login for instant Expo walkthrough</span></div>
            <div style="display:flex;align-items:center;gap:8px;"><i data-lucide="check-circle-2" style="width:16px;height:16px;color:var(--green-primary);"></i><span>Works offline in Demo Mode or with Flask + SQLite</span></div>
          </div>
        </div>

        <div class="notice-banner info" style="margin:0;font-size:12px;">
          <i data-lucide="shield-alert"></i>
          <div>
            <strong>Demo Authentication Notice:</strong> This login system is a simulated client-side demonstration. Do not enter real passwords or private personal data.
          </div>
        </div>
      </div>
    `;

    let formHtml = "";

    if (view === "login") {
      formHtml = `
        <div class="page-enter">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <h1 style="margin:0;font-size:20px;">Welcome Back</h1>
            <span class="badge badge-neutral">Demo Auth</span>
          </div>
          <p class="cell-muted" style="margin:0 0 18px;">Sign in with a temporary demo account or jump straight in.</p>

          <button type="button" class="btn btn-primary" id="quick-demo-btn" style="width:100%;margin-bottom:16px;padding:10px 14px;">
            <i data-lucide="sparkles"></i>
            <span>Explore Demo (Quick Login — No Credentials Required)</span>
          </button>

          <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;color:var(--text-muted);font-size:12px;">
            <div style="flex:1;height:1px;background:var(--border-color);"></div>
            <span>or sign in with registered demo account</span>
            <div style="flex:1;height:1px;background:var(--border-color);"></div>
          </div>

          <form id="demo-login-form" novalidate>
            <div class="form-group" style="margin-bottom:12px;">
              <label class="form-label" for="login-email">Email Address</label>
              <input class="form-control" id="login-email" type="email" placeholder="staff@example.com" required />
            </div>

            <div class="form-group" style="margin-bottom:12px;">
              <label class="form-label" for="login-password">Demo Password</label>
              <div class="password-wrap">
                <input class="form-control" id="login-password" type="password" placeholder="Enter demo password" required />
                <button type="button" class="password-toggle-btn" data-target="login-password" aria-label="Show password">
                  <i data-lucide="eye"></i>
                </button>
              </div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:8px;">
              <label class="checkbox-row">
                <input type="checkbox" id="login-remember" checked />
                <span>Remember demo session</span>
              </label>
              <button type="button" class="footer-link-btn" id="goto-forgot-btn">Forgot password?</button>
            </div>

            <div class="form-error" id="login-error" style="margin-bottom:10px;"></div>

            <button type="submit" class="btn btn-secondary" id="login-submit-btn" style="width:100%;">
              <i data-lucide="log-in"></i>
              <span>Sign In to Demo</span>
            </button>
          </form>

          <p style="margin:16px 0 0;text-align:center;font-size:13px;color:var(--text-muted);">
            Need a temporary demo account?
            <button type="button" class="footer-link-btn" id="goto-register-btn" style="font-weight:600;color:var(--green-primary);">Create Demo Account</button>
          </p>
        </div>
      `;
    } else if (view === "register") {
      formHtml = `
        <div class="page-enter">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <h1 style="margin:0;font-size:20px;">Create Demo Account</h1>
            <span class="badge badge-neutral">Local Demo</span>
          </div>
          <p class="cell-muted" style="margin:0 0 16px;">Creates a temporary local account in your browser. No real emails are sent.</p>

          <form id="demo-register-form" novalidate>
            <div class="form-group" style="margin-bottom:10px;">
              <label class="form-label" for="reg-name">Full Name</label>
              <input class="form-control" id="reg-name" type="text" placeholder="e.g., Priya Sharma" required />
            </div>

            <div class="form-group" style="margin-bottom:10px;">
              <label class="form-label" for="reg-email">Email Address</label>
              <input class="form-control" id="reg-email" type="email" placeholder="priya@canteen.demo" required />
            </div>

            <div class="form-group" style="margin-bottom:10px;">
              <label class="form-label" for="reg-password">Demo Password (min 6 chars)</label>
              <div class="password-wrap">
                <input class="form-control" id="reg-password" type="password" placeholder="Create demo password" required />
                <button type="button" class="password-toggle-btn" data-target="reg-password" aria-label="Show password">
                  <i data-lucide="eye"></i>
                </button>
              </div>
              <div class="strength-bar"><div class="strength-fill" id="reg-strength-fill"></div></div>
              <span class="form-hint" id="reg-strength-label"></span>
            </div>

            <div class="form-group" style="margin-bottom:12px;">
              <label class="form-label" for="reg-confirm">Confirm Password</label>
              <div class="password-wrap">
                <input class="form-control" id="reg-confirm" type="password" placeholder="Repeat demo password" required />
                <button type="button" class="password-toggle-btn" data-target="reg-confirm" aria-label="Show password">
                  <i data-lucide="eye"></i>
                </button>
              </div>
            </div>

            <label class="checkbox-row" style="margin-bottom:12px;">
              <input type="checkbox" id="reg-terms" />
              <span>I understand this is a non-secure demo account for evaluation only.</span>
            </label>

            <div class="form-error" id="reg-error" style="margin-bottom:10px;"></div>

            <button type="submit" class="btn btn-primary" style="width:100%;">
              <i data-lucide="user-plus"></i>
              <span>Register Demo Account</span>
            </button>
          </form>

          <p style="margin:14px 0 0;text-align:center;font-size:13px;color:var(--text-muted);">
            Already have a demo account?
            <button type="button" class="footer-link-btn" id="goto-login-btn" style="font-weight:600;color:var(--green-primary);">Back to Login</button>
          </p>
        </div>
      `;
    } else if (view === "forgot") {
      formHtml = `
        <div class="page-enter">
          <h1 style="margin:0 0 6px;font-size:20px;">Demo Password Reset</h1>
          <p class="cell-muted" style="margin:0 0 14px;">Email delivery is simulated. This is not a real password recovery system.</p>

          <form id="demo-forgot-form" novalidate>
            <div class="form-group" style="margin-bottom:12px;">
              <label class="form-label" for="forgot-email">Registered Demo Email</label>
              <input class="form-control" id="forgot-email" type="email" placeholder="priya@canteen.demo" required />
            </div>
            <div class="form-error" id="forgot-error" style="margin-bottom:10px;"></div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Simulate Reset Request</button>
          </form>

          <p style="margin:14px 0 0;text-align:center;">
            <button type="button" class="footer-link-btn" id="goto-login-btn">Back to Login</button>
          </p>
        </div>
      `;
    } else if (view === "reset") {
      formHtml = `
        <div class="page-enter">
          <h1 style="margin:0 0 6px;font-size:20px;">Set New Demo Password</h1>
          <div class="notice-banner info" style="margin-bottom:14px;">
            <i data-lucide="mail-check"></i>
            <div>Simulated reset approved for <strong>${escapeHtml(resetEmail)}</strong> (no real email sent).</div>
          </div>

          <form id="demo-reset-form" novalidate>
            <div class="form-group" style="margin-bottom:10px;">
              <label class="form-label" for="reset-pw">New Demo Password</label>
              <input class="form-control" id="reset-pw" type="password" required />
            </div>
            <div class="form-group" style="margin-bottom:12px;">
              <label class="form-label" for="reset-confirm">Confirm New Password</label>
              <input class="form-control" id="reset-confirm" type="password" required />
            </div>
            <div class="form-error" id="reset-error" style="margin-bottom:10px;"></div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Update Demo Password</button>
          </form>
        </div>
      `;
    }

    container.innerHTML = `${brandPanel}<div class="auth-form-panel">${formHtml}</div>`;
    const authShell = document.getElementById("auth-shell");
    if (authShell) {
      let bgCanvas = document.getElementById("auth-3d-canvas");
      if (!bgCanvas) {
        bgCanvas = document.createElement("canvas");
        bgCanvas.id = "auth-3d-canvas";
        bgCanvas.className = "auth-3d-canvas";
        bgCanvas.setAttribute("aria-hidden", "true");
        authShell.prepend(bgCanvas);
      }
      mountAuthBackdrop3D(bgCanvas);
    }
    wirePasswordToggles(container);
    refreshIcons();

    if (view === "login") {
      document.getElementById("quick-demo-btn").addEventListener("click", () => {
        const btn = document.getElementById("quick-demo-btn");
        btn.disabled = true;
        btn.innerHTML = `<span>Starting Demo Session...</span>`;
        const session = startQuickDemoSession();
        playLoginTransition(session.name, () => {
          destroyScene("auth-3d-canvas");
          showToast(`Welcome, ${session.name}!`);
          onAuthenticated(session);
        });
      });

      document.getElementById("goto-register-btn").addEventListener("click", () => {
        view = "register";
        render();
      });

      document.getElementById("goto-forgot-btn").addEventListener("click", () => {
        view = "forgot";
        render();
      });

      document.getElementById("demo-login-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const errEl = document.getElementById("login-error");
        errEl.textContent = "";
        const email = document.getElementById("login-email").value;
        const password = document.getElementById("login-password").value;
        const remember = document.getElementById("login-remember").checked;
        const btn = document.getElementById("login-submit-btn");

        try {
          btn.disabled = true;
          const session = loginDemoUser({ email, password, remember });
          playLoginTransition(session.name, () => {
            destroyScene("auth-3d-canvas");
            showToast(`Signed in as ${session.name}.`);
            onAuthenticated(session);
          });
        } catch (err) {
          btn.disabled = false;
          errEl.textContent = err.message;
        }
      });
    } else if (view === "register") {
      const pwInput = document.getElementById("reg-password");
      const fill = document.getElementById("reg-strength-fill");
      const label = document.getElementById("reg-strength-label");

      pwInput.addEventListener("input", () => {
        const res = evaluateStrength(pwInput.value);
        fill.style.width = `${res.pct}%`;
        fill.style.backgroundColor = res.color;
        label.textContent = res.label ? `Password strength: ${res.label}` : "";
      });

      document.getElementById("goto-login-btn").addEventListener("click", () => {
        view = "login";
        render();
      });

      document.getElementById("demo-register-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const errEl = document.getElementById("reg-error");
        errEl.textContent = "";
        const name = document.getElementById("reg-name").value;
        const email = document.getElementById("reg-email").value;
        const password = document.getElementById("reg-password").value;
        const confirm = document.getElementById("reg-confirm").value;
        const terms = document.getElementById("reg-terms").checked;

        if (password !== confirm) {
          errEl.textContent = "Passwords do not match.";
          return;
        }
        if (!terms) {
          errEl.textContent = "Please acknowledge the demo account notice.";
          return;
        }
        try {
          const session = registerDemoUser({ name, email, password });
          showToast(`Demo account created for ${session.name}.`);
          onAuthenticated(session);
        } catch (err) {
          errEl.textContent = err.message;
        }
      });
    } else if (view === "forgot") {
      document.getElementById("goto-login-btn").addEventListener("click", () => {
        view = "login";
        render();
      });

      document.getElementById("demo-forgot-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const errEl = document.getElementById("forgot-error");
        errEl.textContent = "";
        try {
          const res = requestDemoPasswordReset(document.getElementById("forgot-email").value);
          resetEmail = res.email;
          view = "reset";
          render();
        } catch (err) {
          errEl.textContent = err.message;
        }
      });
    } else if (view === "reset") {
      document.getElementById("demo-reset-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const errEl = document.getElementById("reset-error");
        errEl.textContent = "";
        const pw = document.getElementById("reset-pw").value;
        const confirm = document.getElementById("reset-confirm").value;
        if (pw !== confirm) {
          errEl.textContent = "Passwords do not match.";
          return;
        }
        try {
          completeDemoPasswordReset(resetEmail, pw);
          showToast("Demo password updated. You can now sign in.");
          view = "login";
          render();
        } catch (err) {
          errEl.textContent = err.message;
        }
      });
    }
  };

  render();
}
