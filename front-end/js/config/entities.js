import { RECORD_FIELDS } from "./schema.js";
import { escapeHtml, formatDate, formatNota, fullName } from "../utils/formatters.js";
import { icons } from "../utils/icons.js";

function renderStatusBadge(label, variant) {
  return `<span class="badge badge-${variant}">${escapeHtml(label)}</span>`;
}

function renderMeter(value, max, label, tone = "success") {
  const pct = Math.max(6, Math.min(100, Math.round((Number(value) / max) * 100)));
  const toneClass = tone === "success" ? "" : `is-${tone}`;
  return `
    <span class="meter-group tabular">
      <span class="meter-track" aria-hidden="true">
        <span class="meter-fill ${toneClass}" style="width: ${pct}%"></span>
      </span>
      <span>${escapeHtml(label)}</span>
    </span>
  `;
}

export function getMatriculaLabel(matricula, store) {
  if (!matricula) return "Matrícula no encontrada";
  const apprentice = store.getAprendizForMatricula(matricula);
  const course = store.getCursoForMatricula(matricula);
  return `${fullName(apprentice) || "Aprendiz no encontrado"} · ${course?.nombre ?? "Curso no encontrado"}`;
}

function getCalificacionLabel(item, store) {
  return getMatriculaLabel(store.getMatriculaForCalificacion(item), store);
}

export const ENTITY_CONFIG = {
  programas: {
    key: "programas",
    recordLabel: (item) => item.nombre,
    label: "Programas",
    singular: "Programa",
    color: "var(--entity-programas)",
    title: "Programas de Formación",
    description: "Catálogo de programas SENA con código, nivel académico, duración en meses y vigencia.",
    createLabel: "Nuevo Programa",
    searchPlaceholder: "Buscar nombre, código o nivel...",
    statusOptions: [
      { value: "true", label: "Activos" },
      { value: "false", label: "Inactivos" },
    ],
    matchesStatus: (item, filter) => filter === "all" || String(Boolean(item.estado)) === filter,
    searchText: (item) => `${item.id} ${item.codigo} ${item.nombre} ${item.nivel}`,
    getMetrics: (items) => {
      const activos = items.filter((p) => Boolean(p.estado)).length;
      const tecnologos = items.filter((p) => p.nivel === "Tecnólogo").length;
      const avgDur = items.length
        ? Math.round(items.reduce((acc, p) => acc + Number(p.duracion || 0), 0) / items.length)
        : 0;
      return [
        { label: "Total programas", value: items.length },
        { label: "Vigentes", value: activos, tone: "success" },
        { label: "Tecnólogos", value: tecnologos },
        { label: "Duración promedio", value: `${avgDur} meses` },
      ];
    },
    columns: [
      {
        key: "codigo",
        label: "Código",
        sortable: true,
        render: (item) => `<span class="cell-primary tabular">${escapeHtml(item.codigo)}</span>`,
      },
      {
        key: "nombre",
        label: "Programa",
        sortable: true,
        render: (item) => `<span class="cell-primary">${escapeHtml(item.nombre)}</span>`,
      },
      {
        key: "nivel",
        label: "Nivel",
        sortable: true,
        render: (item) => renderStatusBadge(item.nivel, "neutral"),
      },
      {
        key: "duracion",
        label: "Duración",
        sortable: true,
        render: (item) => renderMeter(item.duracion, 30, `${item.duracion} meses`),
      },
      {
        key: "estado",
        label: "Estado",
        sortable: true,
        render: (item) =>
          item.estado
            ? renderStatusBadge("Activo", "success")
            : renderStatusBadge("Inactivo", "neutral"),
      },
    ],
    fields: RECORD_FIELDS.programas,
    getRelations: () => [],
  },

  aprendices: {
    key: "aprendices",
    recordLabel: fullName,
    label: "Aprendices",
    singular: "Aprendiz",
    color: "var(--entity-aprendices)",
    title: "Directorio de Aprendices",
    description: "Consulta, registra, busca y actualiza aprendices en PostgreSQL vía Django REST.",
    createLabel: "Nuevo Aprendiz",
    searchPlaceholder: "Buscar por nombre, apellido o documento...",
    statusOptions: [
      { value: "Activo", label: "Activos" },
      { value: "Inactivo", label: "Inactivos" },
    ],
    matchesStatus: (item, filter) => filter === "all" || item.estado === filter,
    searchText: (item) =>
      `${item.id} ${item.documento} ${item.nombres} ${item.apellidos} ${item.correo} ${item.ciudad}`,
    getMetrics: (items) => {
      const activos = items.filter((a) => a.estado === "Activo").length;
      const inactivos = items.length - activos;
      const ciudades = new Set(items.map((a) => a.ciudad).filter(Boolean)).size;
      return [
        { label: "Total aprendices", value: items.length },
        { label: "Activos", value: activos, tone: "success" },
        { label: "Inactivos", value: inactivos, tone: inactivos > 0 ? "warning" : "default" },
        { label: "Ciudades", value: ciudades },
      ];
    },
    columns: [
      {
        key: "documento",
        label: "Documento",
        sortable: true,
        render: (item) => `<span class="cell-primary tabular">${escapeHtml(item.documento)}</span>`,
      },
      {
        key: "nombres",
        label: "Aprendiz",
        sortable: true,
        render: (item) =>
          `<span class="cell-primary">${escapeHtml(`${item.nombres} ${item.apellidos}`)}</span><span class="cell-secondary">${escapeHtml(item.correo)}</span>`,
      },
      {
        key: "ciudad",
        label: "Ciudad y teléfono",
        sortable: true,
        render: (item) =>
          `<span class="cell-primary">${escapeHtml(item.ciudad)}</span><span class="cell-secondary tabular">${escapeHtml(item.telefono)}</span>`,
      },
      {
        key: "fechaNacimiento",
        label: "Fecha nac.",
        sortable: true,
        render: (item) => `<span class="tabular">${escapeHtml(formatDate(item.fechaNacimiento))}</span>`,
      },
      {
        key: "estado",
        label: "Estado",
        sortable: true,
        render: (item) => {
          const isActivo = item.estado === "Activo";
          const next = isActivo ? "Inactivo" : "Activo";
          const label = item.estado || "Inactivo";
          return `
            <button
              type="button"
              class="badge badge-toggle ${isActivo ? "badge-success" : "badge-neutral"}"
              data-toggle-id="${escapeHtml(item.id)}"
              title="Cambiar estado a ${next}"
              aria-label="Alternar estado de ${escapeHtml(item.nombres)} ${escapeHtml(item.apellidos)} a ${next}"
            >
              <span>${escapeHtml(label)}</span>
              ${icons.swap}
            </button>
          `;
        },
      },
    ],
    getTogglePayload: (item) => ({ estado: item.estado === "Activo" ? "Inactivo" : "Activo" }),
    fields: RECORD_FIELDS.aprendices,
    getRelations: (item, store) => {
      const matriculas = store.getMatriculasByAprendiz(item.id);
      return matriculas.map((m) => {
        const curso = store.getCursoForMatricula(m);
        const nota = store.getCalificacionByMatricula(m.id);
        const notaTxt = nota ? ` · Nota ${formatNota(nota.nota)}` : "";
        return {
          entity: "matriculas",
          id: m.id,
          label: `${curso?.nombre ?? "Curso no encontrado"} (${m.estado}${notaTxt})`,
        };
      });
    },
  },

  instructores: {
    key: "instructores",
    recordLabel: fullName,
    label: "Instructores",
    singular: "Instructor",
    color: "var(--entity-instructores)",
    title: "Planta de Instructores",
    description: "Docentes técnicos registrados, su especialidad y los cursos asignados a su cargo.",
    createLabel: "Nuevo Instructor",
    searchPlaceholder: "Buscar nombre, doc. o área...",
    statusOptions: [
      { value: "true", label: "Activos" },
      { value: "false", label: "Inactivos" },
    ],
    matchesStatus: (item, filter) => filter === "all" || String(Boolean(item.estado)) === filter,
    searchText: (item) =>
      `${item.id} ${item.documento} ${item.nombres} ${item.apellidos} ${item.especialidad} ${item.correo}`,
    getMetrics: (items, store) => {
      const activos = items.filter((i) => Boolean(i.estado)).length;
      const cursosAsignados = store.data.cursos.length;
      const especialidades = new Set(items.map((i) => i.especialidad).filter(Boolean)).size;
      return [
        { label: "Total instructores", value: items.length },
        { label: "Activos", value: activos, tone: "success" },
        { label: "Especialidades", value: especialidades },
        { label: "Cursos asignados", value: cursosAsignados },
      ];
    },
    columns: [
      {
        key: "documento",
        label: "Documento",
        sortable: true,
        render: (item) => `<span class="cell-primary tabular">${escapeHtml(item.documento)}</span>`,
      },
      {
        key: "nombres",
        label: "Instructor",
        sortable: true,
        render: (item) =>
          `<span class="cell-primary">${escapeHtml(`${item.nombres} ${item.apellidos}`)}</span><span class="cell-secondary">${escapeHtml(item.correo)}</span>`,
      },
      {
        key: "especialidad",
        label: "Especialidad",
        sortable: true,
        render: (item) => `<span class="cell-primary">${escapeHtml(item.especialidad)}</span>`,
      },
      {
        key: "cursos",
        label: "Cursos a cargo",
        sortable: false,
        render: (item, store) => {
          const count = store.getCursosByInstructor(item.id).length;
          return `<span class="tabular">${count} ${count === 1 ? "curso" : "cursos"}</span>`;
        },
      },
      {
        key: "estado",
        label: "Estado",
        sortable: true,
        render: (item) =>
          item.estado
            ? renderStatusBadge("Activo", "success")
            : renderStatusBadge("Inactivo", "neutral"),
      },
    ],
    fields: RECORD_FIELDS.instructores,
    getRelations: (item, store) =>
      store.getCursosByInstructor(item.id).map((curso) => ({
        entity: "cursos",
        id: curso.id,
        label: `${curso.nombre} (${curso.horas}h)`,
      })),
  },

  cursos: {
    key: "cursos",
    recordLabel: (item) => item.nombre,
    label: "Cursos",
    singular: "Curso",
    color: "var(--entity-cursos)",
    title: "Catálogo de Cursos",
    description: "Cursos formativos, intensidad horaria e instructor responsable asignado.",
    createLabel: "Nuevo Curso",
    searchPlaceholder: "Buscar curso o instructor...",
    statusOptions: [
      { value: "Disponible", label: "Disponible" },
      { value: "En curso", label: "En curso" },
      { value: "Cerrado", label: "Cerrado" },
    ],
    matchesStatus: (item, filter) => filter === "all" || item.estado === filter,
    searchText: (item, store) => {
      const inst = store.getInstructorForCurso(item);
      const instName = inst ? `${inst.nombres} ${inst.apellidos}` : "";
      return `${item.id} ${item.nombre} ${item.descripcion} ${instName}`;
    },
    getMetrics: (items, store) => {
      const disponibles = items.filter((c) => c.estado === "Disponible").length;
      const totalHoras = items.reduce((sum, c) => sum + Number(c.horas || 0), 0);
      const totalMatriculas = store.data.matriculas.length;
      return [
        { label: "Total cursos", value: items.length },
        { label: "Disponibles", value: disponibles, tone: "success" },
        { label: "Carga horaria total", value: `${totalHoras} h` },
        { label: "Matrículas asociadas", value: totalMatriculas },
      ];
    },
    columns: [
      {
        key: "nombre",
        label: "Curso",
        sortable: true,
        render: (item) =>
          `<span class="cell-primary">${escapeHtml(item.nombre)}</span><span class="cell-secondary">${escapeHtml(item.descripcion)}</span>`,
      },
      {
        key: "instructorId",
        label: "Instructor",
        sortable: true,
        sortValue: (item, store) => {
          const inst = store.getInstructorForCurso(item);
          return fullName(inst);
        },
        render: (item, store) => {
          const inst = store.getInstructorForCurso(item);
          if (!inst) {
            return renderStatusBadge("Instructor no encontrado", "warning");
          }
          return `<button type="button" class="relation-chip" data-jump-entity="instructores" data-jump-id="${escapeHtml(inst.id)}">${escapeHtml(`${inst.nombres} ${inst.apellidos}`)}</button>`;
        },
      },
      {
        key: "horas",
        label: "Intensidad",
        sortable: true,
        render: (item) => renderMeter(item.horas, 80, `${item.horas} horas`),
      },
      {
        key: "estado",
        label: "Estado",
        sortable: true,
        render: (item) => {
          const tone = item.estado === "Disponible" ? "success" : item.estado === "En curso" ? "warning" : "neutral";
          return renderStatusBadge(item.estado, tone);
        },
      },
    ],
    fields: RECORD_FIELDS.cursos,
    getRelations: (item, store) => {
      const links = [];
      const inst = store.getInstructorForCurso(item);
      if (inst) {
        links.push({
          entity: "instructores",
          id: inst.id,
          label: `Instructor: ${inst.nombres} ${inst.apellidos}`,
        });
      }
      store.getMatriculasByCurso(item.id).forEach((m) => {
        const apr = store.getAprendizForMatricula(m);
        links.push({
          entity: "matriculas",
          id: m.id,
          label: `${fullName(apr) || "Aprendiz no encontrado"} · ${m.estado}`,
        });
      });
      return links;
    },
  },

  matriculas: {
    key: "matriculas",
    recordLabel: getMatriculaLabel,
    label: "Matrículas",
    singular: "Matrícula",
    color: "var(--entity-matriculas)",
    title: "Registro de Matrículas",
    description: "Inscripciones activas y retiradas que conectan aprendices con cada curso.",
    createLabel: "Nueva Matrícula",
    searchPlaceholder: "Buscar aprendiz, curso o fecha...",
    statusOptions: [
      { value: "Matriculado", label: "Matriculados" },
      { value: "Finalizado", label: "Finalizados" },
      { value: "Retirado", label: "Retirados" },
    ],
    matchesStatus: (item, filter) => filter === "all" || item.estado === filter,
    searchText: (item, store) => {
      const apr = store.getAprendizForMatricula(item);
      const cur = store.getCursoForMatricula(item);
      return `${item.id} ${item.fechaMatricula} ${formatDate(item.fechaMatricula)} ${item.estado} ${fullName(apr)} ${apr?.documento ?? ""} ${cur?.nombre ?? ""}`;
    },
    getMetrics: (items, store) => {
      const activas = items.filter((m) => m.estado === "Matriculado").length;
      const retiradas = items.filter((m) => m.estado === "Retirado").length;
      const calificadas = items.filter((m) => store.getCalificacionByMatricula(m.id)).length;
      return [
        { label: "Total matrículas", value: items.length },
        { label: "Matriculados", value: activas, tone: "success" },
        { label: "Con calificación", value: calificadas },
        { label: "Retirados", value: retiradas, tone: retiradas > 0 ? "warning" : "default" },
      ];
    },
    columns: [
      {
        key: "aprendizId",
        label: "Aprendiz",
        sortable: true,
        sortValue: (item, store) => fullName(store.getAprendizForMatricula(item)),
        render: (item, store) => {
          const apr = store.getAprendizForMatricula(item);
          if (!apr) return renderStatusBadge("Aprendiz no encontrado", "warning");
          return `<button type="button" class="relation-chip" data-jump-entity="aprendices" data-jump-id="${escapeHtml(apr.id)}">${escapeHtml(fullName(apr))}</button>
            <span class="cell-secondary tabular">Doc. ${escapeHtml(apr.documento)}</span>`;
        },
      },
      {
        key: "cursoId",
        label: "Curso",
        sortable: true,
        sortValue: (item, store) => {
          const cur = store.getCursoForMatricula(item);
          return cur?.nombre ?? "";
        },
        render: (item, store) => {
          const cur = store.getCursoForMatricula(item);
          if (!cur) return renderStatusBadge("Curso no encontrado", "warning");
          return `<button type="button" class="relation-chip" data-jump-entity="cursos" data-jump-id="${escapeHtml(cur.id)}">${escapeHtml(cur.nombre)}</button>`;
        },
      },
      {
        key: "fechaMatricula",
        label: "Fecha",
        sortable: true,
        render: (item) => `<span class="tabular">${escapeHtml(formatDate(item.fechaMatricula))}</span>`,
      },
      {
        key: "estado",
        label: "Estado",
        sortable: true,
        render: (item) => {
          const tone =
            item.estado === "Matriculado" ? "success" : item.estado === "Retirado" ? "danger" : "neutral";
          return renderStatusBadge(item.estado, tone);
        },
      },
    ],
    fields: RECORD_FIELDS.matriculas,
    getRelations: (item, store) => {
      const links = [];
      const apr = store.getAprendizForMatricula(item);
      const cur = store.getCursoForMatricula(item);
      const cal = store.getCalificacionByMatricula(item.id);
      if (apr) links.push({ entity: "aprendices", id: apr.id, label: `Aprendiz: ${apr.nombres} ${apr.apellidos}` });
      if (cur) links.push({ entity: "cursos", id: cur.id, label: `Curso: ${cur.nombre}` });
      if (cal) links.push({ entity: "calificaciones", id: cal.id, label: `Nota registrada: ${formatNota(cal.nota)}` });
      return links;
    },
  },

  calificaciones: {
    key: "calificaciones",
    recordLabel: getCalificacionLabel,
    label: "Calificaciones",
    singular: "Calificación",
    color: "var(--entity-calificaciones)",
    title: "Calificaciones y Desempeño",
    description: "Evaluaciones numéricas (0.0 a 5.0) asociadas a cada matrícula con observaciones docentes.",
    createLabel: "Nueva Calificación",
    searchPlaceholder: "Buscar aprendiz, curso o nota...",
    statusOptions: [
      { value: "aprobada", label: "Aprobadas (>= 3.0)" },
      { value: "refuerzo", label: "Requiere refuerzo (< 3.0)" },
    ],
    matchesStatus: (item, filter) => {
      if (filter === "all") return true;
      const nota = Number(item.nota);
      return filter === "aprobada" ? nota >= 3.0 : nota < 3.0;
    },
    searchText: (item, store) => {
      const mat = store.getMatriculaForCalificacion(item);
      const apr = mat ? store.getAprendizForMatricula(mat) : null;
      const cur = mat ? store.getCursoForMatricula(mat) : null;
      return `${item.id} ${item.matriculaId} ${item.nota} ${formatNota(item.nota)} ${item.observacion} ${item.fecha} ${formatDate(item.fecha)} ${fullName(apr)} ${apr?.documento ?? ""} ${cur?.nombre ?? ""}`;
    },
    getMetrics: (items) => {
      const notas = items.map((c) => Number(c.nota)).filter((n) => !Number.isNaN(n));
      const aprobadas = notas.filter((n) => n >= 3.0).length;
      const refuerzo = notas.filter((n) => n < 3.0).length;
      const avg = notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1) : "—";
      return [
        { label: "Total notas", value: items.length },
        { label: "Promedio", value: `${avg} / 5.0` },
        { label: "Aprobadas", value: aprobadas, tone: "success" },
        { label: "En refuerzo", value: refuerzo, tone: refuerzo > 0 ? "warning" : "default" },
      ];
    },
    rowClass: (item) => (Number(item.nota) < 3.0 ? "is-low-grade" : ""),
    columns: [
      {
        key: "matriculaId",
        label: "Aprendiz y curso",
        sortable: true,
        sortValue: getCalificacionLabel,
        render: (item, store) => {
          const mat = store.getMatriculaForCalificacion(item);
          if (!mat) return renderStatusBadge("Matrícula no encontrada", "warning");
          const apprentice = store.getAprendizForMatricula(mat);
          const course = store.getCursoForMatricula(mat);
          const name = escapeHtml(fullName(apprentice) || "Aprendiz no encontrado");
          const courseName = escapeHtml(course?.nombre ?? "Curso no encontrado");
          return `<button type="button" class="relation-chip" data-jump-entity="matriculas" data-jump-id="${escapeHtml(mat.id)}" aria-label="Ver matrícula de ${name} en ${courseName}">${name}</button>
            <span class="cell-secondary">${courseName}</span>`;
        },
      },
      {
        key: "nota",
        label: "Nota",
        sortable: true,
        render: (item) => {
          const n = Number(item.nota);
          const tone = n >= 3.5 ? "success" : n >= 3.0 ? "warn" : "danger";
          const meter = renderMeter(n, 5, `${formatNota(n)} / 5.0`, tone);
          if (n < 3.0) {
            return `<div class="grade-highlight-cell">${meter}<span class="badge badge-danger">Bajo desempeño (&lt; 3.0)</span></div>`;
          }
          return meter;
        },
      },
      {
        key: "observacion",
        label: "Observación",
        sortable: true,
        render: (item) => `<span>${escapeHtml(item.observacion)}</span>`,
      },
      {
        key: "fecha",
        label: "Fecha",
        sortable: true,
        render: (item) => `<span class="tabular">${escapeHtml(formatDate(item.fecha))}</span>`,
      },
    ],
    fields: RECORD_FIELDS.calificaciones,
    getRelations: (item, store) => {
      const links = [];
      const mat = store.getMatriculaForCalificacion(item);
      if (mat) {
        links.push({ entity: "matriculas", id: mat.id, label: `Matrícula · ${mat.estado}` });
        const apr = store.getAprendizForMatricula(mat);
        const cur = store.getCursoForMatricula(mat);
        if (apr) links.push({ entity: "aprendices", id: apr.id, label: `Aprendiz: ${apr.nombres} ${apr.apellidos}` });
        if (cur) links.push({ entity: "cursos", id: cur.id, label: `Curso: ${cur.nombre}` });
      }
      return links;
    },
  },
};
