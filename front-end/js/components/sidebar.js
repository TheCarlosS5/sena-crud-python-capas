import { ENTITY_CONFIG } from "../config/entities.js";
import { ENTITY_KEYS } from "../state/store.js";
import { escapeHtml } from "../utils/formatters.js";
import { icons } from "../utils/icons.js";

export function renderSidebar(store, { onSelectEntity, onSelectOferta }) {
  const nav = document.getElementById("sidebar-nav");
  const statusEl = document.getElementById("server-status");
  const fabLabel = document.getElementById("rail-fab-label");
  if (!nav) return;

  const activeCfg = ENTITY_CONFIG[store.activeEntity];
  if (fabLabel && activeCfg) {
    fabLabel.textContent = store.activeView === "oferta" ? "Nuevo Curso" : activeCfg.createLabel;
  }

  const entityButtons = ENTITY_KEYS.map((key) => {
    const cfg = ENTITY_CONFIG[key];
    const count = (store.data[key] || []).length;
    const isActive = store.activeView === "entity" && store.activeEntity === key;
    const iconSet = icons.entities[key];
    const iconSvg = iconSet ? (isActive ? iconSet.filled : iconSet.outlined) : "";
    return `
      <button
        type="button"
        class="nav-item ${isActive ? "is-active" : ""}"
        data-entity="${escapeHtml(key)}"
        aria-current="${isActive ? "page" : "false"}"
        title="${escapeHtml(cfg.label)} (${count})"
      >
        <span class="nav-item-main">
          <span class="nav-icon-pill">${iconSvg}</span>
          <span class="nav-label">${escapeHtml(cfg.label)}</span>
        </span>
        <span class="nav-badge tabular">${count}</span>
      </button>
    `;
  }).join("");

  const ofertaCount =
    (store.data.programas || []).filter((p) => Boolean(p.estado)).length +
    (store.data.cursos || []).filter((c) => c.estado === "Disponible").length;
  const ofertaActive = store.activeView === "oferta";
  const ofertaIcon = ofertaActive ? icons.oferta.filled : icons.oferta.outlined;

  nav.innerHTML = `
    ${entityButtons}
    <div class="rail-divider" role="separator"></div>
    <button
      type="button"
      class="nav-item ${ofertaActive ? "is-active" : ""}"
      data-view="oferta"
      aria-current="${ofertaActive ? "page" : "false"}"
      title="Oferta Académica disponible (${ofertaCount})"
    >
      <span class="nav-item-main">
        <span class="nav-icon-pill">${ofertaIcon}</span>
        <span class="nav-label">Oferta Académica</span>
      </span>
      <span class="nav-badge tabular">${ofertaCount}</span>
    </button>
  `;

  nav.querySelectorAll(".nav-item[data-entity]").forEach((btn) => {
    btn.addEventListener("click", () => {
      onSelectEntity(btn.dataset.entity);
    });
  });

  nav.querySelector('.nav-item[data-view="oferta"]')?.addEventListener("click", () => {
    onSelectOferta?.();
  });

  if (statusEl) {
    if (store.loading) {
      statusEl.innerHTML = `<span class="status-dot is-loading" aria-hidden="true"></span><span class="server-text">Sincronizando API...</span>`;
    } else if (store.serverOnline) {
      const codeLabel = store.lastHttp
        ? `HTTP ${store.lastHttp.status} ${store.lastHttp.statusText}`
        : "API activa";
      const dotClass = store.lastHttp?.status >= 400 ? "status-dot is-loading" : "status-dot";
      statusEl.innerHTML = `<span class="${dotClass}" aria-hidden="true"></span><span class="server-text tabular">${escapeHtml(codeLabel)}</span>`;
    } else {
      statusEl.innerHTML = `<span class="status-dot is-offline" aria-hidden="true"></span><span class="server-text">Sin conexión REST</span>`;
    }
  }
}
