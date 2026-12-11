/**
 * FoodWise 2.0 Recipe Suggestions Page
 * Prioritizes near-expiry ingredients (excludes zero-quantity and past-expiry batches),
 * includes recipe categories, prep time, ingredient checklist, favorites, and YouTube links.
 */

import { apiClient } from "../api/apiClient.js";
import { CATEGORIES } from "../utils/domainUtils.js";
import { formatDateDisplay, formatRelativeDays } from "../utils/dateUtils.js";
import { escapeHtml, formatQty } from "../utils/formatUtils.js";

const FAVORITES_KEY = "foodwise_favorite_recipes_v1";

function getFavorites() {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function toggleFavorite(itemId) {
  const favs = getFavorites();
  if (favs.has(itemId)) favs.delete(itemId);
  else favs.add(itemId);
  localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favs]));
  return favs.has(itemId);
}

function estimatePrepTime(category) {
  if (category === "Bakery" || category === "Dairy & Eggs") return "10–15 mins";
  if (category === "Produce") return "15–20 mins";
  if (category === "Meat & Poultry") return "25–35 mins";
  return "20 mins";
}

function buildYouTubeRecipeUrl(ingredientName) {
  const query = `${String(ingredientName || "").trim()} recipes`;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

function buildAllRecipesUrl(ingredientName) {
  return `https://www.allrecipes.com/search?q=${encodeURIComponent(String(ingredientName || "").trim())}`;
}

let selectedCategory = "all";
let onlyFavorites = false;

export async function renderRecipesPage(container, { showToast, refreshIcons }) {
  const { alertDays, ingredients } = await apiClient.getRecipeSuggestions();
  const favs = getFavorites();

  const catOptions = CATEGORIES.map(
    (c) => `<option value="${escapeHtml(c)}" ${selectedCategory === c ? "selected" : ""}>${escapeHtml(c)}</option>`
  ).join("");

  const filtered = ingredients.filter((ing) => {
    const matchCat = selectedCategory === "all" || ing.category === selectedCategory;
    const matchFav = !onlyFavorites || favs.has(ing.itemId);
    return matchCat && matchFav;
  });

  container.innerHTML = `
    <div class="page-enter">
      <div class="notice-banner info" role="note">
        <i data-lucide="info"></i>
        <div>
          <strong>Recipe &amp; Food Safety Disclaimer:</strong> Only ingredients with positive remaining quantities approaching their recorded expiry date (within ${alertDays} day${alertDays === 1 ? "" : "s"} or today) are listed below. Zero-quantity batches and batches past their recorded expiry date are excluded. Recipe suggestions do not establish food safety.
        </div>
      </div>

      <!-- Manual Search -->
      <section class="card" style="margin-bottom:20px;">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="search"></i> Search Recipes by Ingredient</h2>
            <p class="card-subtitle">Enter any ingredient name to find recipe videos on YouTube</p>
          </div>
        </div>
        <div class="card-body">
          <form id="manual-recipe-form" style="display:flex;gap:10px;flex-wrap:wrap;">
            <input type="text" class="form-control" id="manual-recipe-input" placeholder="e.g., Chicken, Tomato, Potato, Milk..." style="flex:1;min-width:220px;" required />
            <button type="submit" class="btn btn-primary">
              <i data-lucide="external-link"></i>
              <span>Find Recipes on YouTube</span>
            </button>
          </form>
        </div>
      </section>

      <!-- Eligible Ingredients -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"><i data-lucide="chef-hat"></i> Prioritized Near-Expiry Ingredients (${filtered.length})</h2>
            <p class="card-subtitle">Use these ingredients first to reduce kitchen waste</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <select class="form-control" id="rec-cat-filter" style="width:auto;min-width:165px;">
              <option value="all" ${selectedCategory === "all" ? "selected" : ""}>All Categories</option>
              ${catOptions}
            </select>
            <label class="checkbox-row">
              <input type="checkbox" id="rec-fav-only" ${onlyFavorites ? "checked" : ""} />
              <span>Favorites only</span>
            </label>
          </div>
        </div>
        <div class="card-body">
          ${
            filtered.length === 0
              ? `
                <div class="empty-state">
                  <i data-lucide="utensils"></i>
                  <h3>No matching near-expiry ingredients</h3>
                  <p>No active non-expired batches match your current filter. Try clearing the filter or use the manual search above.</p>
                </div>
              `
              : `
                <div class="recipes-grid">
                  ${filtered
                    .map((ing) => {
                      const isFav = favs.has(ing.itemId);
                      const prep = estimatePrepTime(ing.category);
                      return `
                        <article class="recipe-card">
                          <div>
                            <div class="recipe-card-head">
                              <div>
                                <h3 class="recipe-card-title">${escapeHtml(ing.name)}</h3>
                                <div class="cell-muted">${escapeHtml(ing.category)} • Est. ${prep}</div>
                              </div>
                              <button type="button" class="icon-btn rec-fav-btn" data-id="${escapeHtml(ing.itemId)}" title="${isFav ? "Remove favorite" : "Save favorite"}" aria-label="Toggle favorite">
                                <i data-lucide="heart" style="${isFav ? "color:#dc2626;fill:#dc2626;" : ""}"></i>
                              </button>
                            </div>

                            <div style="margin-top:10px;display:flex;flex-direction:column;gap:5px;font-size:13px;">
                              <div><span class="badge ${ing.earliestStatus.badgeClass}">${escapeHtml(ing.earliestStatus.label)}</span></div>
                              <div><span class="cell-muted">Remaining:</span> <strong>${formatQty(ing.remainingQuantity)} ${escapeHtml(ing.unit)}</strong></div>
                              <div><span class="cell-muted">Earliest Expiry:</span> <strong>${formatDateDisplay(ing.earliestExpiryDate)}</strong> <span class="cell-muted">(${formatRelativeDays(ing.earliestStatus.daysLeft)})</span></div>
                            </div>

                            <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border-color);font-size:12px;">
                              <div class="cell-muted" style="margin-bottom:4px;">Quick Prep Checklist:</div>
                              <label class="checkbox-row" style="font-size:12px;"><input type="checkbox" /> Inspect ingredient quality</label>
                              <label class="checkbox-row" style="font-size:12px;"><input type="checkbox" /> Portion ${formatQty(ing.remainingQuantity)} ${escapeHtml(ing.unit)} for cooking</label>
                            </div>
                          </div>

                          <div style="display:flex;gap:8px;">
                            <a href="${buildYouTubeRecipeUrl(ing.name)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" style="flex:1;text-decoration:none;">
                              <i data-lucide="external-link"></i>
                              <span>YouTube Recipes</span>
                            </a>
                            <a href="${buildAllRecipesUrl(ing.name)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" style="text-decoration:none;" title="Search Allrecipes">
                              <i data-lucide="book-open"></i>
                            </a>
                          </div>
                        </article>
                      `;
                    })
                    .join("")}
                </div>
              `
          }
        </div>
      </section>
    </div>
  `;

  document.getElementById("manual-recipe-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const term = document.getElementById("manual-recipe-input").value.trim();
    if (!term) {
      showToast("Please enter an ingredient name.", "error");
      return;
    }
    window.open(buildYouTubeRecipeUrl(term), "_blank", "noopener,noreferrer");
  });

  document.getElementById("rec-cat-filter").addEventListener("change", async (e) => {
    selectedCategory = e.target.value;
    await renderRecipesPage(container, { showToast, refreshIcons });
    refreshIcons();
  });

  document.getElementById("rec-fav-only").addEventListener("change", async (e) => {
    onlyFavorites = e.target.checked;
    await renderRecipesPage(container, { showToast, refreshIcons });
    refreshIcons();
  });

  container.querySelectorAll(".rec-fav-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const added = toggleFavorite(btn.dataset.id);
      showToast(added ? "Added to favorite recipes." : "Removed from favorites.");
      await renderRecipesPage(container, { showToast, refreshIcons });
      refreshIcons();
    });
  });
}
