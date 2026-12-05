import { ENTITY_CONFIG } from "../config/entities.js";
import { escapeHtml, normalizeText } from "../utils/formatters.js";
import { icons } from "../utils/icons.js";

function renderSkeleton() {
  const rows = Array.from({ length: 4 }, () => `
    <div class="skeleton-row">
      <div class="skeleton-bar"></div>
      <div class="skeleton-bar"></div>
      <div class="skeleton-bar"></div>
      <div class="skeleton-bar"></div>
      <div class="skeleton-bar"></div>
    </div>
  `).join("");
  return `<div aria-busy="true" aria-label="Cargando registros">${rows}</div>`;
}

export function renderTableView(store, handlers) {
  const container = document.getElementById("table-container");
  if (!container) return;

  if (store.loading) {
    container.innerHTML = renderSkeleton();
    return;
  }

  if (store.error) {
    container.innerHTML = `
      <div class="state-box">
        <p class="state-title">No fue posible cargar ${escapeHtml(store.activeEntity)}</p>
        <p class="state-text">${escapeHtml(store.error)} Inicia el backend Django y PostgreSQL en Docker, y vuelve a sincronizar.</p>
        <button type="button" id="btn-retry-load" class="m3-btn m3-btn-filled">Reintentar conexión</button>
      </div>
    `;
    container.querySelector("#btn-retry-load")?.addEventListener("click", handlers.onRetry);
    return;
  }

  const cfg = ENTITY_CONFIG[store.activeEntity];
  const allItems = store.data[store.activeEntity] || [];
  const query = normalizeText(store.search);
  const usingRemoteSearch = Boolean(query) && Array.isArray(store.searchResults);
  const sourceItems = usingRemoteSearch ? store.searchResults : allItems;

  let filtered = sourceItems.filter((item) => {
    if (!cfg.matchesStatus(item, store.statusFilter)) return false;
    if (!query || usingRemoteSearch) return true;
    return normalizeText(cfg.searchText(item, store)).includes(query);
  });

  if (store.sort.key) {
    const { key, dir } = store.sort;
    const colCfg = cfg.columns.find((c) => c.key === key);
    filtered = [...filtered].sort((a, b) => {
      const av = colCfg?.sortValue ? colCfg.sortValue(a, store) : (a[key] ?? "");
      const bv = colCfg?.sortValue ? colCfg.sortValue(b, store) : (b[key] ?? "");
      const cmp = typeof av === "number" && typeof bv === "number"
        ? av - bv
        : String(av).localeCompare(String(bv), "es", { sensitivity: "base", numeric: true });
      return dir === "asc" ? cmp : -cmp;
    });
  }

  if (allItems.length === 0) {
    container.innerHTML = `
      <div class="state-box">
        <p class="state-title">Aún no hay ${escapeHtml(cfg.label.toLowerCase())} registrados</p>
        <button type="button" id="btn-empty-create" class="m3-btn m3-btn-filled">+ ${escapeHtml(cfg.createLabel)}</button>
      </div>
    `;
    container.querySelector("#btn-empty-create")?.addEventListener("click", handlers.onCreate);
    return;
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="state-box">
        <p class="state-title">Sin coincidencias para tu búsqueda</p>
        <p class="state-text">Prueba otro término o limpia el chip de filtro para ver los ${allItems.length} registros disponibles.</p>
        <button type="button" id="btn-reset-filters" class="m3-btn m3-btn-tonal">Limpiar filtros</button>
      </div>
    `;
    container.querySelector("#btn-reset-filters")?.addEventListener("click", handlers.onResetFilters);
    return;
  }

  const headCells = cfg.columns
    .map((col) => {
      if (!col.sortable) return `<th>${escapeHtml(col.label)}</th>`;
      const active = store.sort.key === col.key;
      const ariaSort = active ? (store.sort.dir === "asc" ? "ascending" : "descending") : "none";
      return `
        <th aria-sort="${ariaSort}">
          <button type="button" class="sort-btn" data-sort-key="${escapeHtml(col.key)}">
            <span>${escapeHtml(col.label)}</span>
            ${icons.sort}
          </button>
        </th>
      `;
    })
    .join("");

  const bodyRows = filtered
    .map((item) => {
      const selected = store.mode !== "create" && String(store.selectedId) === String(item.id);
      const extraClass = cfg.rowClass ? cfg.rowClass(item, store) : "";
      const recordLabel = escapeHtml(cfg.recordLabel(item, store));
      const cells = cfg.columns.map((col) => `<td>${col.render(item, store)}</td>`).join("");
      return `
        <tr data-row-id="${escapeHtml(item.id)}" class="${selected ? "is-selected" : ""} ${extraClass}">
          ${cells}
          <td>
            <div class="row-actions">
              <button type="button" class="m3-icon-btn-sm" data-edit-id="${escapeHtml(item.id)}" aria-label="Editar ${escapeHtml(cfg.singular.toLowerCase())}: ${recordLabel}" title="Editar">
                ${icons.edit}
              </button>
              <button type="button" class="m3-icon-btn-sm" data-delete-id="${escapeHtml(item.id)}" aria-label="Eliminar ${escapeHtml(cfg.singular.toLowerCase())}: ${recordLabel}" title="Eliminar">
                ${icons.trash}
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  container.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          ${headCells}
          <th style="text-align: right;">Acciones</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>
  `;

  container.querySelectorAll("[data-sort-key]").forEach((btn) => {
    btn.addEventListener("click", () => handlers.onSort(btn.dataset.sortKey));
  });

  container.querySelectorAll("[data-toggle-id]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handlers.onToggleStatus?.(btn.dataset.toggleId);
    });
  });

  container.querySelectorAll("[data-jump-entity]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handlers.onJump(btn.dataset.jumpEntity, btn.dataset.jumpId);
    });
  });

  container.querySelectorAll("tbody tr").forEach((row) => {
    row.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      handlers.onSelect(row.dataset.rowId);
    });
  });

  container.querySelectorAll("[data-edit-id]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handlers.onSelect(btn.dataset.editId);
    });
  });

  container.querySelectorAll("[data-delete-id]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handlers.onAskDelete(btn.dataset.deleteId);
    });
  });
}
