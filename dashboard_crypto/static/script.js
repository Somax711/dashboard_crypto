let chart;
const maxPoints = 30;
const COLORS = ["#FF6384","#36A2EB","#FFCE56","#4BC0C0","#9966FF","#FF9F40"];

const $ = id => document.getElementById(id);
const coinSelect = $("coinSelect");
const fiatSelect = $("fiatSelect");
const lastUpdate = $("lastUpdate");

const getSelectedCoins = () => {
  return Array.from(coinSelect.selectedOptions).map(o => o.value);
};

// Formatea precios según moneda
const formatCurrency = (value, fiat) => {
  if (!value) return "—";
  return fiat === "clp"
    ? `$${Number(value).toLocaleString("es-CL")}`
    : `$${Number(value).toLocaleString("en-US")}`;
};

// Crear o actualizar gráfico
const createChart = selectedCoins => {
  const ctx = $("cryptoChart").getContext("2d");
  if (chart) chart.destroy();

  chart = new Chart(ctx, {
    type: "line",
    data: {
      labels: [],
      datasets: selectedCoins.map((id, idx) => ({
        label: id,
        data: [],
        borderColor: COLORS[idx % COLORS.length],
        backgroundColor: "transparent",
        tension: 0.25,
        pointRadius: 2
      }))
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: { x: { ticks: { color: "#bbb" } }, y: { ticks: { color: "#bbb" } } },
      plugins: { legend: { labels: { color: "#ddd" } } }
    }
  });
};

const fetchAndUpdate = async () => {
  const selectedCoins = getSelectedCoins();
  if (selectedCoins.length === 0) return;
  const fiat = fiatSelect.value.toLowerCase();
  const idsParam = selectedCoins.join(",");

  try {
    const res = await fetch(`/data?ids=${idsParam}&vs_currency=${fiat}`);
    const result = await res.json();
    console.log("API result:", result); // DEBUG

    const data = result.current;
    const predictions = result.predictions;

    const now = new Date();
    lastUpdate.textContent = `Última actualización: ${now.toLocaleString("es-CL")}`;
    const label = now.toLocaleTimeString("es-CL",{hour12:false});
    chart.data.labels.push(label);

    selectedCoins.forEach((id, idx) => {
      const coin = data[id];
      if (!coin) return;

      // Actualizar cards
      const priceEl = $(`${id}-price`);
      const changeEl = $(`${id}-change`);
      const metaEl = $(`${id}-meta`);
      const priceKey = fiat;

      if (priceEl) priceEl.textContent = formatCurrency(coin[priceKey], fiat);
      if (changeEl) {
        changeEl.textContent = coin[`${fiat}_24h_change`] ? coin[`${fiat}_24h_change`].toFixed(2) + "%" : "—";
        changeEl.className = `badge ${coin.color || "bg-secondary"}`;
      }
      if (metaEl) {
        const vol = coin[`${fiat}_24h_vol`];
        const market = coin[`${fiat}_market_cap`];
        metaEl.textContent = (vol ? `Vol: ${formatCurrency(vol, fiat)}` : "") +
          (market ? ` | MarketCap: ${formatCurrency(market, fiat)}` : "");
      }

      // Actualizar gráfico con datos reales
      if (chart.data.datasets[idx]) chart.data.datasets[idx].data.push(coin[priceKey]);
    });

    // Agregar predicciones (línea punteada)
    for (const [coin, pred] of Object.entries(predictions)) {
      let predDataset = chart.data.datasets.find(ds => ds.label === coin + " (Predicción)");
      if (!predDataset) {
        predDataset = {
          label: coin + " (Predicción)",
          data: [],
          borderColor: "#ffffff",
          borderDash: [5,5],
          backgroundColor: "transparent",
          tension: 0.25,
          pointRadius: 0
        };
        chart.data.datasets.push(predDataset);
      }
      predDataset.data = pred.map(p => p.predicted_price);
    }

    // Mantener máximo de puntos
    if (chart.data.labels.length > maxPoints) {
      chart.data.labels.shift();
      chart.data.datasets.forEach(ds => ds.data.shift());
    }

    chart.update();

  } catch(err) {
    console.error(err);
  }
};

// Inicialización
coinSelect.addEventListener("change", () => {
  createChart(getSelectedCoins());
  fetchAndUpdate();
});
fiatSelect.addEventListener("change", fetchAndUpdate);

// Auto actualizar cada 10s
setInterval(fetchAndUpdate, 10000);
