const state = {
  measurements: [],
  summary: null,
  chartMachine: "HT-1",
};

const zoneCards = document.getElementById("zoneCards");
const historyTable = document.getElementById("historyTable");
const quickStats = document.getElementById("quickStats");
const formStatus = document.getElementById("formStatus");
const measurementForm = document.getElementById("measurementForm");
const exportForm = document.getElementById("exportForm");
const refreshButton = document.getElementById("refreshButton");
const chartMachineFilter = document.getElementById("chartMachineFilter");
const trendCanvas = document.getElementById("trendCanvas");
const ctx = trendCanvas.getContext("2d");

function formatLocalDateTime(value) {
  return new Date(value).toLocaleString("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function setDefaultTimestamp() {
  const input = measurementForm.elements.timestamp;
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  input.value = now.toISOString().slice(0, 16);
}

function createZoneCard(item) {
  const average = Math.round((item.actualA + item.actualB) / 2);
  const fillA = Math.max(8, Math.min(100, (item.actualA / Math.max(item.settingA, 1)) * 100));
  const fillB = Math.max(8, Math.min(100, (item.actualB / Math.max(item.settingB, 1)) * 100));
  return `
    <article class="zone-card">
      <div class="zone-head">
        <h3 class="zone-title">${item.machine}</h3>
        <span class="status-badge ${item.status}">${item.status}</span>
      </div>
      <div class="bar-track">
        <div class="bar-fill" style="width:${fillA}%"></div>
        <div class="bar-fill" style="width:${fillB}%; opacity: 0.72"></div>
      </div>
      <div class="metric-row">
        <span class="metric-label">Actual Avg</span>
        <strong class="reading-value">${average}</strong>
      </div>
      <div class="metric-row">
        <span class="metric-label">Actual A / B</span>
        <strong class="secondary-reading">${item.actualA} / ${item.actualB}</strong>
      </div>
      <div class="metric-row">
        <span class="metric-label">Setting A / B</span>
        <strong class="secondary-reading">${item.settingA} / ${item.settingB}</strong>
      </div>
      <div class="metric-row">
        <span class="metric-label">Last Update</span>
        <strong class="secondary-reading">${formatLocalDateTime(item.timestamp)}</strong>
      </div>
    </article>
  `;
}

function renderZoneCards() {
  zoneCards.innerHTML = (state.summary?.machines || []).map(createZoneCard).join("");
}

function renderStats() {
  const cards = [
    { label: "Total Records", value: state.summary?.totalRecords ?? 0 },
    { label: "Average Setup", value: state.summary ? `${Math.round(state.summary.averageSetup)}°C` : "--" },
    { label: "Chart Focus", value: state.chartMachine },
  ];

  quickStats.innerHTML = cards
    .map(
      (card) => `
      <div class="stat-card">
        <span class="stat-label">${card.label}</span>
        <strong class="stat-value">${card.value}</strong>
      </div>
    `
    )
    .join("");
}

function renderTable() {
  historyTable.innerHTML = [...state.measurements]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 12)
    .map(
      (item) => `
      <tr>
        <td>${formatLocalDateTime(item.timestamp)}</td>
        <td>${item.machine}</td>
        <td>${item.settingA} / ${item.settingB}</td>
        <td>${item.actualA} / ${item.actualB}</td>
        <td><span class="status-badge ${item.status}">${item.status}</span></td>
      </tr>
    `
    )
    .join("");
}

function drawTrendChart() {
  const records = state.measurements
    .filter((item) => item.machine === state.chartMachine)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .slice(-16);

  const width = trendCanvas.width;
  const height = trendCanvas.height;
  const padding = { top: 24, right: 24, bottom: 40, left: 56 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#08111f";
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  for (let step = 0; step <= 5; step += 1) {
    const y = padding.top + (plotHeight / 5) * step;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
  }
  for (let step = 0; step <= 7; step += 1) {
    const x = padding.left + (plotWidth / 7) * step;
    ctx.beginPath();
    ctx.moveTo(x, padding.top);
    ctx.lineTo(x, height - padding.bottom);
    ctx.stroke();
  }

  if (!records.length) {
    ctx.fillStyle = "#94a8c6";
    ctx.font = "20px Barlow";
    ctx.fillText("No data available", padding.left, height / 2);
    return;
  }

  const values = records.flatMap((item) => [item.actualA, item.actualB, item.settingA, item.settingB]);
  const min = Math.min(...values) - 10;
  const max = Math.max(...values) + 10;
  const xStep = records.length > 1 ? plotWidth / (records.length - 1) : plotWidth;

  const getX = (index) => padding.left + xStep * index;
  const getY = (value) => padding.top + ((max - value) / (max - min || 1)) * plotHeight;

  [
    { key: "actualA", color: "#79e2a4" },
    { key: "actualB", color: "#ff6b6b" },
    { key: "settingA", color: "#5bc7ff", dashed: true },
    { key: "settingB", color: "#f6b73c", dashed: true },
  ].forEach((line) => {
    ctx.beginPath();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = line.color;
    ctx.setLineDash(line.dashed ? [8, 6] : []);
    records.forEach((item, index) => {
      const x = getX(index);
      const y = getY(item[line.key]);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  });

  ctx.fillStyle = "#94a8c6";
  ctx.font = "12px Barlow";
  for (let step = 0; step <= 5; step += 1) {
    const value = Math.round(max - ((max - min) / 5) * step);
    const y = padding.top + (plotHeight / 5) * step + 4;
    ctx.fillText(`${value}`, 12, y);
  }

  const labelGap = Math.max(1, Math.ceil(records.length / 4));
  records.forEach((item, index) => {
    if (index % labelGap !== 0 && index !== records.length - 1) return;
    const label = new Date(item.timestamp).toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    });
    ctx.fillText(label, getX(index) - 24, height - 14);
  });

  [["Actual A", "#79e2a4"], ["Actual B", "#ff6b6b"], ["Set A", "#5bc7ff"], ["Set B", "#f6b73c"]].forEach(
    ([label, color], index) => {
      const x = padding.left + index * 120;
      ctx.fillStyle = color;
      ctx.fillRect(x, 8, 18, 3);
      ctx.fillStyle = "#ecf4ff";
      ctx.fillText(label, x + 24, 12);
    }
  );
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || "Request failed");
  }
  return response.json();
}

async function loadDashboard() {
  const [measurements, summary] = await Promise.all([fetchJson("/api/measurements"), fetchJson("/api/summary")]);
  state.measurements = measurements;
  state.summary = summary;
  renderZoneCards();
  renderStats();
  renderTable();
  drawTrendChart();
}

measurementForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  formStatus.textContent = "Saving measurement to MySQL...";
  const payload = Object.fromEntries(new FormData(measurementForm).entries());

  try {
    await fetchJson("/api/measurements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    measurementForm.reset();
    setDefaultTimestamp();
    formStatus.textContent = "Saved to MySQL database.";
    await loadDashboard();
  } catch (error) {
    formStatus.textContent = error.message;
  }
});

exportForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(exportForm).entries()) {
    if (!value) continue;
    if (key === "machine") params.set(key, value);
    else params.set(key, new Date(value).toISOString());
  }
  window.location.href = `/api/export?${params.toString()}`;
});

chartMachineFilter.addEventListener("change", (event) => {
  state.chartMachine = event.target.value;
  renderStats();
  drawTrendChart();
});

refreshButton.addEventListener("click", async () => {
  refreshButton.disabled = true;
  refreshButton.textContent = "Refreshing...";
  try {
    await loadDashboard();
  } finally {
    refreshButton.disabled = false;
    refreshButton.textContent = "Refresh Data";
  }
});

setDefaultTimestamp();
loadDashboard().catch((error) => {
  formStatus.textContent = error.message;
});

