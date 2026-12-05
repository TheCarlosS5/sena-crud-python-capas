export const ID_PATTERN = /^[A-Za-z0-9_-]{1,48}$/;
export const MIN_DATE = "1900-01-01";
export const MIN_APPRENTICE_AGE = 14;
export const MAX_APPRENTICE_AGE = 120;

const namePattern = /^\p{L}[\p{L}\p{M}]*(?:[ '’\-]\p{L}[\p{L}\p{M}]*)*$/u;
const lettersAndNumbers = /^[\p{L}\p{N}]/u;
const statuses = (...values) => values.map((value) => ({ value, label: value }));
const activeOptions = [
  { value: "true", label: "Activo" },
  { value: "false", label: "Inactivo" },
];
const dateFormat = new Intl.DateTimeFormat("en", {
  timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
});

function field(name, label, type, options = {}) {
  return { name, label, type, required: true, ...options };
}

function nameFields() {
  return [["nombres", "Nombres", "Juan David"], ["apellidos", "Apellidos", "Pérez López"]]
    .map(([name, label, placeholder]) => field(name, label, "text", {
      minLength: 2, maxLength: 60, pattern: namePattern,
      patternMessage: "Usa letras separadas por espacios, guiones o apóstrofos.", placeholder,
    }));
}

const documentField = field("documento", "Documento", "text", {
  minLength: 5, maxLength: 15, pattern: /^(?!0+$)[0-9]+$/,
  patternMessage: "Usa solo dígitos e incluye al menos uno distinto de cero.",
  uniqueMessage: "Este número de documento ya está registrado.",
  inputMode: "numeric", placeholder: "1001234567",
});

function emailField(label, placeholder, maxLength = 254) {
  return field("correo", label, "email", {
    minLength: 5, maxLength, span: 2, placeholder,
    uniqueMessage: "Este correo ya está registrado.",
  });
}

function dateField(name, label, options = {}) {
  return field(name, label, "date", { min: MIN_DATE, ...options });
}

export function today(now = new Date()) {
  const parts = dateFormat.formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function yearsBefore(date, years) {
  const [year, month, day] = date.split("-").map(Number);
  const targetYear = year - years;
  const lastDay = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, month - 1, Math.min(day, lastDay)));
}

export function birthDateLimits(date = today()) {
  const lastTooOld = yearsBefore(date, MAX_APPRENTICE_AGE + 1);
  lastTooOld.setUTCDate(lastTooOld.getUTCDate() + 1);
  return {
    min: lastTooOld.toISOString().slice(0, 10),
    max: yearsBefore(date, MIN_APPRENTICE_AGE).toISOString().slice(0, 10),
  };
}

export const RECORD_FIELDS = {
  programas: [
    field("nombre", "Nombre del programa", "text", {
      minLength: 4, maxLength: 120, span: 2, pattern: lettersAndNumbers,
      patternMessage: "Empieza con una letra o un número.", placeholder: "Ej. Análisis y Desarrollo de Software",
    }),
    field("codigo", "Código", "text", {
      minLength: 2, maxLength: 20, pattern: /^[0-9]+$/,
      patternMessage: "El código debe contener solo dígitos.",
      uniqueMessage: "Ya existe un programa con este código.",
      inputMode: "numeric", placeholder: "Ej. 1001", help: "Entre 2 y 20 dígitos.",
    }),
    field("nivel", "Nivel de formación", "select", {
      options: statuses("Tecnólogo", "Técnico", "Especialización", "Curso Corto"),
    }),
    field("duracion", "Duración (meses)", "number", { min: 1, max: 48, step: 1, placeholder: "24" }),
    field("estado", "Estado del programa", "boolean", { defaultValue: true, options: activeOptions }),
  ],
  aprendices: [
    ...nameFields(),
    documentField,
    field("telefono", "Teléfono", "text", {
      minLength: 7, maxLength: 16, pattern: /^\+?(?!0+$)[0-9]{7,15}$/,
      patternMessage: "Usa de 7 a 15 dígitos y evita números compuestos solo de ceros. El prefijo + es opcional.",
      inputMode: "tel", placeholder: "3001234567",
    }),
    emailField("Correo electrónico", "aprendiz@example.com", 150),
    dateField("fechaNacimiento", "Fecha de nacimiento", {
      help: "Edad permitida en esta práctica: de 14 a 120 años.",
    }),
    field("ciudad", "Ciudad", "text", {
      minLength: 2, maxLength: 60, pattern: /^\p{L}(?=[^\p{L}]*\p{L})[\p{L}\p{M}\p{N} .,'’()-]*$/u,
      patternMessage: "Ingresa un nombre de ciudad que empiece con una letra.", placeholder: "Neiva",
    }),
    field("estado", "Estado académico", "radio", { span: 2, defaultValue: "Activo", options: statuses("Activo", "Inactivo") }),
  ],
  instructores: [
    ...nameFields(),
    documentField,
    field("especialidad", "Especialidad", "text", {
      minLength: 3, maxLength: 120, pattern: lettersAndNumbers,
      patternMessage: "Empieza con una letra o un número.", placeholder: "Desarrollo de Software",
    }),
    emailField("Correo institucional", "instructor@example.com"),
    field("estado", "Disponibilidad", "boolean", { span: 2, defaultValue: true, options: activeOptions }),
  ],
  cursos: [
    field("nombre", "Nombre del curso", "text", {
      minLength: 3, maxLength: 120, span: 2, pattern: lettersAndNumbers,
      patternMessage: "Empieza con una letra o un número.", placeholder: "Fundamentos de Java",
    }),
    field("horas", "Intensidad horaria", "number", { min: 4, max: 500, step: 1, placeholder: "60" }),
    field("estado", "Estado del curso", "select", { defaultValue: "Disponible", options: statuses("Disponible", "En curso", "Cerrado") }),
    field("instructorId", "Instructor responsable", "fk", { targetEntity: "instructores", span: 2 }),
    field("descripcion", "Descripción", "textarea", {
      minLength: 6, maxLength: 1000, span: 2, placeholder: "Objetivo y alcance del curso...",
    }),
  ],
  matriculas: [
    field("aprendizId", "Aprendiz", "fk", { targetEntity: "aprendices", span: 2, lockOnEdit: true }),
    field("cursoId", "Curso", "fk", { targetEntity: "cursos", span: 2, lockOnEdit: true }),
    dateField("fechaMatricula", "Fecha de matrícula", {
      defaultValue: today,
      automaticDate: true,
      help: "La API asigna la fecha de registro en hora de Colombia.",
    }),
    field("estado", "Estado de matrícula", "select", {
      defaultValue: "Matriculado", initialOptionOnly: true, options: statuses("Matriculado", "Finalizado", "Retirado"),
    }),
  ],
  calificaciones: [
    field("matriculaId", "Matrícula asociada", "fk", { targetEntity: "matriculas", span: 2, lockOnEdit: true }),
    field("nota", "Nota (0.0 a 5.0)", "number", {
      min: 0, max: 5, step: 0.1, help: "Se aprueba desde 3.0 en adelante.", placeholder: "4.5",
    }),
    dateField("fecha", "Fecha de evaluación", { defaultValue: today }),
    field("observacion", "Observación docente", "textarea", {
      minLength: 3, maxLength: 1000, span: 2, placeholder: "Excelente desempeño en las entregas del módulo...",
    }),
  ],
};

export const ENTITY_KEYS = ["programas", "aprendices"];

export function getDependencies(data, entity, id) {
  return Object.fromEntries(ENTITY_KEYS.flatMap((key) => {
    const references = RECORD_FIELDS[key].filter((field) => field.targetEntity === entity);
    if (!references.length) return [];
    const matches = data[key].filter((record) => references.some(({ name }) => String(record[name]) === String(id)));
    return matches.length ? [[key, matches]] : [];
  }));
}
