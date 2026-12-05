import { escapeHtml, fullName, normalizeText } from "../utils/formatters.js";

export function renderOfertaView(store, handlers) {
  const container = document.getElementById("table-container");
  if (!container) return;

  if (store.loading) {
    container.innerHTML = `<div class="state-box"><p class="state-text">Cargando oferta académica…</p></div>`;
    return;
  }

  if (store.error) {
    container.innerHTML = `
      <div class="state-box">
        <p class="state-title">No se pudo cargar la oferta académica</p>
        <button type="button" id="btn-retry-offer" class="m3-btn m3-btn-filled">Reintentar conexión</button>
      </div>
    `;
    container.querySelector("#btn-retry-offer")?.addEventListener("click", handlers.onRetry);
    return;
  }

  const query = normalizeText(store.search);
  const filter = store.statusFilter; // "all" | "programas" | "cursos"

  const programasDisponibles = (store.data.programas || [])
    .filter((p) => Boolean(p.estado))
    .filter((p) => {
      if (!query) return true;
      return normalizeText(`${p.codigo} ${p.nombre} ${p.nivel} ${p.duracion}`).includes(query);
    });

  const cursosDisponibles = (store.data.cursos || [])
    .filter((c) => c.estado === "Disponible")
    .filter((c) => {
      if (!query) return true;
      const inst = store.getInstructorForCurso(c);
      const instName = fullName(inst);
      return normalizeText(`${c.nombre} ${c.descripcion} ${c.horas} ${instName}`).includes(query);
    });

  const showProgramas = filter === "all" || filter === "programas";
  const showCursos = filter === "all" || filter === "cursos";

  if ((!showProgramas || programasDisponibles.length === 0) && (!showCursos || cursosDisponibles.length === 0)) {
    container.innerHTML = `
      <div class="state-box">
        <p class="state-title">Sin coincidencias en la oferta académica</p>
        <p class="state-text">Prueba otro término o limpia el filtro para ver programas y cursos disponibles.</p>
        <button type="button" id="btn-reset-oferta" class="m3-btn m3-btn-tonal">Limpiar filtros</button>
      </div>
    `;
    container.querySelector("#btn-reset-oferta")?.addEventListener("click", handlers.onResetFilters);
    return;
  }

  const programasSection = showProgramas
    ? `
      <section class="offer-section" aria-label="Programas de formación vigentes">
        <header class="offer-section-head">
          <h3 class="offer-section-title">Programas vigentes</h3>
          <span class="badge badge-success tabular">${programasDisponibles.length} disponibles</span>
        </header>
        <div class="offer-grid">
          ${programasDisponibles
            .map(
              (p) => `
                <article class="offer-card" data-jump-entity="programas" data-jump-id="${escapeHtml(p.id)}" tabindex="0" role="button" aria-label="Ver programa ${escapeHtml(p.nombre)}">
                  <div class="offer-card-top">
                    <span class="badge badge-neutral tabular">${escapeHtml(p.codigo)}</span>
                    <span class="badge badge-success">Activo</span>
                  </div>
                  <h4 class="offer-card-title">${escapeHtml(p.nombre)}</h4>
                  <p class="offer-card-meta">${escapeHtml(p.nivel)}</p>
                  <div class="offer-card-footer">
                    <span class="offer-stat-label">Duración</span>
                    <strong class="offer-stat-value tabular">${escapeHtml(p.duracion)} meses</strong>
                  </div>
                </article>
              `
            )
            .join("") || `<p class="offer-empty">No hay programas vigentes que coincidan.</p>`}
        </div>
      </section>
    `
    : "";

  const cursosSection = showCursos
    ? `
      <section class="offer-section" aria-label="Cursos disponibles">
        <header class="offer-section-head">
          <h3 class="offer-section-title">Cursos disponibles</h3>
          <span class="badge badge-success tabular">${cursosDisponibles.length} disponibles</span>
        </header>
        <div class="offer-grid">
          ${cursosDisponibles
            .map((c) => {
              const inst = store.getInstructorForCurso(c);
              const instName = fullName(inst) || "Instructor no encontrado";
              return `
                <article class="offer-card" data-jump-entity="cursos" data-jump-id="${escapeHtml(c.id)}" tabindex="0" role="button" aria-label="Ver curso ${escapeHtml(c.nombre)}">
                  <div class="offer-card-top">
                    <span class="badge badge-success">${escapeHtml(c.estado)}</span>
                  </div>
                  <h4 class="offer-card-title">${escapeHtml(c.nombre)}</h4>
                  <p class="offer-card-meta">${escapeHtml(instName)} · ${escapeHtml(c.descripcion)}</p>
                  <div class="offer-card-footer">
                    <span class="offer-stat-label">Intensidad horaria</span>
                    <strong class="offer-stat-value tabular">${escapeHtml(c.horas)} horas</strong>
                  </div>
                </article>
              `;
            })
            .join("") || `<p class="offer-empty">No hay cursos disponibles que coincidan.</p>`}
        </div>
      </section>
    `
    : "";

  container.innerHTML = `<div class="offer-stack">${programasSection}${cursosSection}</div>`;

  container.querySelectorAll(".offer-card[data-jump-entity]").forEach((card) => {
    const go = () => handlers.onJump(card.dataset.jumpEntity, card.dataset.jumpId);
    card.addEventListener("click", go);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        go();
      }
    });
  });
}
