/**
 * FoodWise Chart Components
 * Uses locally bundled Chart.js (frontend/vendor/chart.umd.min.js) for offline use.
 */

import { escapeHtml, formatQty } from "../utils/formatUtils.js";

const chartInstances = new Map();

function destroyExisting(canvasId) {
  const prev = chartInstances.get(canvasId);
  if (prev) {
    prev.destroy();
    chartInstances.delete(canvasId);
  }
}

export function renderCategoryProgressList(data, options = {}) {
  const {
    labelKey = "category",
    valueKey = "totalQty",
    subLabelFn = null,
    barColor = "#15803d",
    emptyText = "No data available",
  } = options;

  if (!data || data.length === 0) {
    return `<div class="empty-state"><p>${escapeHtml(emptyText)}</p></div>`;
  }

  const maxVal = Math.max(...data.map((d) => Number(d[valueKey]) || 0), 1);

  return `
    <div style="display:flex;flex-direction:column;gap:12px;">
      ${data
        .map((row) => {
          const val = Number(row[valueKey]) || 0;
          const pct = Math.max(2, Math.round((val / maxVal) * 100));
          const sub = subLabelFn ? subLabelFn(row) : formatQty(val);
          return `
            <div style="display:flex;flex-direction:column;gap:5px;">
              <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:13px;">
                <span style="font-weight:500;color:var(--text-primary);">${escapeHtml(row[labelKey])}</span>
                <span style="font-size:12px;color:var(--text-muted);">${escapeHtml(sub)}</span>
              </div>
              <div class="progress-track" style="height:9px;">
                <div style="width:${pct}%;height:100%;background:${barColor};border-radius:4px;"></div>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

export function mountBarChart(canvasId, { labels, values, label, color = "#15803d" }) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !window.Chart) return;

  destroyExisting(canvasId);

  const chart = new window.Chart(canvas.getContext("2d"), {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label,
          data: values,
          backgroundColor: color,
          borderRadius: 4,
          maxBarThickness: 42,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: "#6b7280", font: { size: 11 } },
        },
        y: {
          beginAtZero: true,
          grid: { color: "#e2e8f0" },
          ticks: { color: "#6b7280", font: { size: 11 } },
        },
      },
    },
  });

  chartInstances.set(canvasId, chart);
}

export function mountAreaLineChart(canvasId, { labels, values, label = "Waste", color = "#1b5e3a" }) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !window.Chart) return;

  destroyExisting(canvasId);
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 0, 220);
  gradient.addColorStop(0, "rgba(27, 94, 58, 0.28)");
  gradient.addColorStop(1, "rgba(27, 94, 58, 0.01)");

  const chart = new window.Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label,
          data: values,
          borderColor: color,
          backgroundColor: gradient,
          fill: true,
          tension: 0.4,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: color,
          borderWidth: 2.5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: "#64748b", font: { size: 11 } },
        },
        y: {
          beginAtZero: true,
          grid: { color: "rgba(226, 232, 240, 0.7)" },
          ticks: { color: "#64748b", font: { size: 11 } },
        },
      },
    },
  });

  chartInstances.set(canvasId, chart);
}
