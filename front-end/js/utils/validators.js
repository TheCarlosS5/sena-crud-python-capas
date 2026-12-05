import {
  birthDateLimits, ID_PATTERN, MAX_APPRENTICE_AGE, MIN_APPRENTICE_AGE, RECORD_FIELDS, today,
} from "../config/schema.js";

const nonPrinting = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;
const emailLocal = /^[A-Za-z0-9.!#$%&'*+/=?^_\x60{|}~-]+$/;
const domainLabel = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

export function isId(value) {
  return typeof value === "string" && ID_PATTERN.test(value);
}

export function sameId(left, right) {
  return String(left) === String(right);
}

function isReference(value) {
  return isId(value) || (Number.isSafeInteger(value) && value > 0);
}

export function parseFormValue(field, raw) {
  if (field.type === "number" && /^-?[0-9]+(?:\.[0-9]+)?$/.test(raw)) return Number(raw);
  if (field.type === "boolean" && (raw === "true" || raw === "false")) return raw === "true";
  return raw;
}

function validEmail(email) {
  const [local, host, extra] = email.split("@");
  if (extra !== undefined || !host || !emailLocal.test(local) || local.length > 64) return false;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  const labels = host.split(".");
  return labels.length > 1 && labels.every((label) => domainLabel.test(label)) && /^[A-Za-z]{2,63}$/.test(labels.at(-1));
}

export function validateField(field, value, currentDate = today()) {
  if (value === undefined || value === null || value === "") return "Completa este campo.";
  if (field.type === "fk") return isReference(value) ? "" : "Selecciona un identificador válido.";
  if (field.type === "boolean") return typeof value === "boolean" ? "" : "Selecciona un estado válido.";

  if (field.type === "number") {
    if (!Number.isFinite(value)) return "Ingresa un número válido.";
    if (value < field.min || value > field.max) return "El valor permitido va de " + field.min + " a " + field.max + ".";
    if (field.step === 1 && !Number.isInteger(value)) return "Ingresa un número entero.";
    if (field.step === 0.1 && !Number.isInteger(value * 10)) return "Usa como máximo un decimal.";
    return "";
  }

  if (typeof value !== "string") return "Ingresa un texto válido.";
  if (field.options) return field.options.some(({ value: option }) => option === value) ? "" : "Selecciona una opción válida.";

  if (field.type === "date") {
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return "Ingresa una fecha válida.";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return "Ingresa una fecha válida.";
    if (value > currentDate) return "La fecha no puede estar en el futuro.";
    if (field.name === "fechaNacimiento") {
      const { min, max } = birthDateLimits(currentDate);
      if (value > max) return "El aprendiz debe tener al menos " + MIN_APPRENTICE_AGE + " años.";
      if (value < min) return "La edad máxima permitida es " + MAX_APPRENTICE_AGE + " años.";
    } else if (value < field.min) {
      return "La fecha mínima es " + field.min + ".";
    }
    return "";
  }

  if (value.length > field.maxLength) return "El máximo es de " + field.maxLength + " caracteres.";
  const printable = field.type === "textarea" ? value.replace(/\r\n|[\n\t]/g, "") : value;
  if (nonPrinting.test(printable)) return "El texto contiene caracteres de control o invisibles.";
  const trimmed = value.trim().normalize("NFC");
  if (trimmed.length > field.maxLength) return "El máximo es de " + field.maxLength + " caracteres.";
  if (!trimmed) return "Completa este campo.";
  if (trimmed.length < field.minLength) return "Escribe al menos " + field.minLength + " caracteres.";
  if (field.pattern && !field.pattern.test(trimmed)) return field.patternMessage;
  if (field.type === "email" && !validEmail(trimmed)) return "Ingresa un correo con un dominio válido.";
  if (field.type === "textarea" && !/[\p{L}\p{N}]/u.test(trimmed)) return "Incluye al menos una letra o un número.";
  return "";
}

function comparable(value) {
  return String(value).trim().normalize("NFC").toLowerCase();
}

function findReference(data, entity, id) {
  return data[entity].find((item) => sameId(item.id, id));
}

function canonicalReference(id) {
  const number = Number(id);
  return Number.isSafeInteger(number) && number > 0 && String(number) === String(id) ? number : String(id);
}

function validateRelations(entity, record, current, data, linked, errors, currentDate) {
  if (entity === "cursos") {
    const assigning = !current || !sameId(current.instructorId, record.instructorId);
    if (assigning && !linked.instructorId.estado) errors.instructorId = "Selecciona un instructor activo.";
  }

  if (entity === "aprendices" && current && record.fechaNacimiento !== current.fechaNacimiento) {
    const enrollments = data.matriculas.filter((item) => sameId(item.aprendizId, current.id));
    if (enrollments.some((item) => record.fechaNacimiento > birthDateLimits(item.fechaMatricula).max)) {
      errors.fechaNacimiento = "El aprendiz debe tener al menos " + MIN_APPRENTICE_AGE + " años en la fecha de sus matrículas.";
    }
  }

  if (entity === "matriculas") {
    if (!current && record.fechaMatricula !== currentDate) {
      errors.fechaMatricula = "Las matrículas nuevas se registran con la fecha de hoy en Colombia.";
    }
    if (!current && record.estado !== "Matriculado") {
      errors.estado = "Una matrícula nueva debe iniciar en estado Matriculado.";
    }
    if (current) {
      if (record.fechaMatricula !== current.fechaMatricula) errors.fechaMatricula = "La fecha de matrícula ya registrada no se puede cambiar.";
      if (!sameId(record.aprendizId, current.aprendizId)) errors.aprendizId = "El aprendiz de una matrícula registrada no se puede cambiar.";
      if (!sameId(record.cursoId, current.cursoId)) errors.cursoId = "El curso de una matrícula registrada no se puede cambiar.";
    }
    if (record.estado === "Matriculado" && current?.estado !== "Matriculado") {
      if (linked.aprendizId.estado !== "Activo") errors.aprendizId = "Selecciona un aprendiz activo.";
      if (linked.cursoId.estado !== "Disponible") {
        errors.cursoId = "Selecciona un curso disponible.";
      } else if (!findReference(data, "instructores", linked.cursoId.instructorId)?.estado) {
        errors.cursoId = "El curso debe tener un instructor activo para nuevas matrículas o reactivaciones.";
      }
    }
    if (!errors.fechaMatricula && linked.aprendizId.fechaNacimiento > birthDateLimits(record.fechaMatricula).max) {
      errors.fechaMatricula = "El aprendiz debe tener al menos " + MIN_APPRENTICE_AGE + " años en la fecha de matrícula.";
    }
  }

  if (entity === "calificaciones") {
    if (!current && linked.matriculaId.estado === "Retirado") errors.matriculaId = "Selecciona una matrícula que no esté retirada.";
    if (current && !sameId(current.matriculaId, record.matriculaId)) {
      errors.matriculaId = "La matrícula asociada a una calificación registrada no se puede cambiar.";
    }
    if (record.fecha < linked.matriculaId.fechaMatricula) errors.fecha = "La evaluación no puede ser anterior a la matrícula.";
  }
}

export function validateRecord(entity, input, data, current = null) {
  const value = {};
  const errors = {};
  const linked = {};
  const currentDate = today();

  for (const field of RECORD_FIELDS[entity]) {
    const raw = field.automaticDate && !current && input[field.name] === undefined ? currentDate : input[field.name];
    const message = validateField(field, raw, currentDate);
    if (message) {
      errors[field.name] = message;
      continue;
    }
    if (field.targetEntity) {
      const target = findReference(data, field.targetEntity, raw);
      if (!target) {
        errors[field.name] = "El registro seleccionado no existe.";
        continue;
      }
      linked[field.name] = target;
      value[field.name] = canonicalReference(target.id);
    } else {
      value[field.name] = typeof raw === "string" ? raw.trim().normalize("NFC") : raw;
    }
  }

  if (Object.keys(errors).length) return { errors, value, conflict: false };

  validateRelations(entity, value, current, data, linked, errors, currentDate);
  if (Object.keys(errors).length) return { errors, value, conflict: false };

  const others = data[entity].filter((item) => !sameId(item.id, current?.id));
  for (const field of RECORD_FIELDS[entity]) {
    if (field.uniqueMessage && others.some((item) => comparable(item[field.name]) === comparable(value[field.name]))) {
      errors[field.name] = field.uniqueMessage;
    }
  }
  if (entity === "matriculas" && others.some((item) => sameId(item.aprendizId, value.aprendizId) && sameId(item.cursoId, value.cursoId))) {
    errors.cursoId = "Este aprendiz ya tiene una matrícula en el curso.";
  }
  if (entity === "calificaciones" && others.some((item) => sameId(item.matriculaId, value.matriculaId))) {
    errors.matriculaId = "Esta matrícula ya tiene una calificación.";
  }

  return { errors, value, conflict: Object.keys(errors).length > 0 };
}
