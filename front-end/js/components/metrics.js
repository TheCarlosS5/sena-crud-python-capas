import { ENTITY_CONFIG } from "../config/entities.js";
import { escapeHtml } from "../utils/formatters.js";

function getOfertaMetrics(store) {
  const progDisp = (store.data.programas || []).filter((p) => Boolean(p.estado));
  const curDisp = (store.data.cursos || []).filter((c) => c.estado === "Disponible");
  const avgMeses = progDisp.length
    ? Math.round(progDisp.reduce((acc, p) => acc + Number(p.duracion || 0), 0) / progDisp.length)
    : 0;
  const totalHoras = curDisp.reduce((acc, c) => acc + Number(c.horas || 0), 0);

  return [
    { label: "Programas vigentes", value: progDisp.length },
    { label: "Cursos disponibles", value: curDisp.length, tone: "success" },
    { label: "Duración promedio", value: `${avgMeses} meses` },
    { label: "Intensidad total", value: `${totalHoras} h`, tone: "tertiary" },
  ];
}

export function renderMetrics(store) {
  const container = document.getElementById("metrics-strip");
  if (!container) return;

  let metrics;
  if (store.activeView === "oferta") {
    metrics = getOfertaMetrics(store);
  } else {
    const cfg = ENTITY_CONFIG[store.activeEntity];
    const items = store.data[store.activeEntity] || [];
    metrics = cfg.getMetrics(items, store);
  }

  container.innerHTML = metrics
    .map((m, idx) => {
      let variantClass = "";
      if (m.tone === "success" || idx === 1) {
        variantClass = "is-hero";
      } else if (m.tone === "warning" || m.tone === "tertiary" || idx === 3) {
        variantClass = "is-tertiary";
      }
      return `
        <div class="metric-card ${variantClass}">
          <span class="metric-label">${escapeHtml(m.label)}</span>
          <strong class="metric-value tabular">${escapeHtml(m.value)}</strong>
        </div>
      `;
    })
    .join("");
}
