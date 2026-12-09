/**
 * FoodWise Recipe Suggestions Page
 */

import { apiClient } from "../api/apiClient.js";
import { formatDateDisplay, formatRelativeDays } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

function buildYouTubeRecipeUrl(ingredientName) {
  const query = `${String(ingredientName || "").trim()} recipes`;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export async function renderRecipesPage(container, { showToast }) {
  const { alertDays, ingredients } = await apiClient.getRecipeSuggestions();

  container.innerHTML = `
    <div class="notice-banner info" role="note">
      <i data-lucide="info"></i>
      <div>
        <strong>Recipe &amp; Food Safety Disclaimer:</strong> Only ingredients with positive remaining quantities approaching their recorded expiry date (within ${alertDays} day${alertDays === 1 ? "" : "s"} or today) are listed below. Zero-quantity batches and batches past their recorded expiry date are excluded. Recipe suggestions do not establish food safety.
      </div>
    </div>

    <section class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div>
          <h2 class="card-title"><i data-lucide="search"></i> Search Recipes by Ingredient</h2>
          <p class="card-subtitle">Enter any ingredient name to find recipe videos on YouTube (requires internet)</p>
        </div>
      </div>
      <div class="card-body">
        <form id="manual-recipe-form" style="display:flex;gap:10px;flex-wrap:wrap;">
          <input
            type="text"
            class="form-control"
            id="manual-recipe-input"
            placeholder="e.g., Chicken, Tomato, Potato, Milk..."
            style="flex:1;min-width:220px;"
            required
          />
          <button type="submit" class="btn btn-primary">
            <i data-lucide="external-link"></i>
            <span>Find Recipes on YouTube</span>
          </button>
        </form>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title"><i data-lucide="chef-hat"></i> Ingredients Approaching Expiry (${ingredients.length})</h2>
          <p class="card-subtitle">Prioritize these eligible ingredients to reduce kitchen waste</p>
        </div>
      </div>
      <div class="card-body">
        ${
          ingredients.length === 0
            ? `
              <div class="empty-state">
                <i data-lucide="utensils"></i>
                <h3>No eligible ingredients approaching expiry</h3>
                <p>No active non-expired batches with remaining stock are within your ${alertDays}-day alert window right now. Use the manual search above anytime.</p>
              </div>
            `
            : `
              <div class="recipes-grid">
                ${ingredients
                  .map(
                    (ing) => `
                    <article class="recipe-card">
                      <div>
                        <div class="recipe-card-head">
                          <div>
                            <h3 class="recipe-card-title">${escapeHtml(ing.name)}</h3>
                            <div class="cell-muted">${escapeHtml(ing.category)}</div>
                          </div>
                          <span class="badge ${ing.earliestStatus.badgeClass}">
                            ${escapeHtml(ing.earliestStatus.label)}
                          </span>
                        </div>

                        <div class="recipe-card-details" style="margin-top:12px;">
                          <div>
                            <span class="cell-muted">Remaining Quantity:</span>
                            <strong style="color:#111827;">${formatQty(ing.remainingQuantity)} ${escapeHtml(ing.unit)}</strong>
                          </div>
                          <div>
                            <span class="cell-muted">Earliest Expiry Date:</span>
                            <strong style="color:#111827;">${formatDateDisplay(ing.earliestExpiryDate)}</strong>
                            <span class="cell-muted">(${formatRelativeDays(ing.earliestStatus.daysLeft)})</span>
                          </div>
                        </div>
                      </div>

                      <a
                        href="${buildYouTubeRecipeUrl(ing.name)}"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="btn btn-primary btn-sm"
                        style="width:100%;text-decoration:none;"
                      >
                        <i data-lucide="external-link"></i>
                        <span>Find Recipes</span>
                      </a>
                    </article>
                  `
                  )
                  .join("")}
              </div>
            `
        }
      </div>
    </section>
  `;

  document.getElementById("manual-recipe-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("manual-recipe-input");
    const term = input.value.trim();
    if (!term) {
      showToast("Please enter an ingredient name.", "error");
      return;
    }
    window.open(buildYouTubeRecipeUrl(term), "_blank", "noopener,noreferrer");
  });
}
