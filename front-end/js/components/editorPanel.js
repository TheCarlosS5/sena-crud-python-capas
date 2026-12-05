import { ENTITY_CONFIG, getMatriculaLabel } from "../config/entities.js";
import { birthDateLimits, today } from "../config/schema.js";
import { escapeHtml, fullName } from "../utils/formatters.js";
import { icons } from "../utils/icons.js";
import { parseFormValue, validateField, validateRecord } from "../utils/validators.js";

function getInitialValue(field, record) {
  if (record && record[field.name] !== undefined && record[field.name] !== null) {
    return String(record[field.name]);
  }
  if (typeof field.defaultValue === "function") return field.defaultValue();
  if (field.defaultValue !== undefined) return String(field.defaultValue);
  return "";
}

function referenceOptions(field, store, existingValue) {
  const target = field.targetEntity;
  return store.data[target].map((record) => {
    const value = String(record.id);
    const isCurrent = value === existingValue;
    if (target === "instructores") {
      return {
        value,
        label: fullName(record) + " — " + record.especialidad + (record.estado ? "" : " · Inactivo"),
        disabled: !isCurrent && !record.estado,
      };
    }
    if (target === "aprendices") {
      return {
        value,
        label: fullName(record) + " (" + record.documento + ") · " + record.estado,
        disabled: !isCurrent && record.estado !== "Activo",
      };
    }
    if (target === "cursos") {
      const hasActiveInstructor = store.getInstructorForCurso(record)?.estado === true;
      return {
        value,
        label: record.nombre + " (" + record.horas + " h) · " + record.estado +
          (record.estado === "Disponible" && !hasActiveInstructor ? " · Sin instructor activo" : ""),
        disabled: !isCurrent && (record.estado !== "Disponible" || !hasActiveInstructor),
      };
    }
    const grade = store.getCalificacionByMatricula(record.id);
    return {
      value,
      label: getMatriculaLabel(record, store) + (grade ? " · Con calificación" : " · " + record.estado),
      disabled: !isCurrent && (Boolean(grade) || record.estado === "Retirado"),
    };
  });
}

function renderFieldControl(field, value, store, record) {
  const id = `field-${field.name}`;
  const errorId = `error-${field.name}`;
  const locked = record && field.lockOnEdit;
  const description = `${field.help || field.maxLength || locked ? "help-" + field.name + " " : ""}${errorId}`;
  const required = field.required ? "required" : "";
  const lengths = field.maxLength ? `minlength="${field.minLength}" maxlength="${field.maxLength}"` : "";

  if (field.type === "textarea") {
    return `<textarea id="${id}" name="${field.name}" class="form-control" placeholder="${escapeHtml(field.placeholder || "")}" ${required} ${lengths} aria-describedby="${description}">${escapeHtml(value)}</textarea>`;
  }

  if (field.type === "select" || field.type === "fk") {
    let opts = field.type === "fk" ? referenceOptions(field, store, value) : field.options;
    if (field.initialOptionOnly && !record) {
      opts = opts.filter(({ value: option }) => option === field.defaultValue);
    }
    const prompt = field.type === "fk" && !opts.some((option) => !option.disabled)
      ? "No hay registros disponibles"
      : "Selecciona una opción…";
    const optionTags = [
      `<option value="">${prompt}</option>`,
      ...opts.map(
        (opt) =>
          `<option value="${escapeHtml(opt.value)}" ${opt.value === value ? "selected" : ""} ${opt.disabled ? "disabled" : ""}>${escapeHtml(opt.label)}</option>`
      ),
    ].join("");
    return `<select id="${id}" name="${field.name}" class="form-control" ${required} ${locked ? "disabled" : ""} aria-describedby="${description}">${optionTags}</select>`;
  }

  if (field.type === "radio" || field.type === "boolean") {
    const radios = field.options
      .map((opt) => {
        const checked = String(opt.value) === String(value);
        return `
          <label class="connected-option">
            <input type="radio" name="${field.name}" value="${escapeHtml(opt.value)}" ${checked ? "checked" : ""} ${required} aria-describedby="${description}" />
            ${checked ? icons.check : ""}
            <span>${escapeHtml(opt.label)}</span>
          </label>
        `;
      })
      .join("");
    return `<div id="${id}" class="connected-group" role="radiogroup" aria-labelledby="label-${field.name}">${radios}</div>`;
  }

  const inputType = field.type === "email" ? "email" : field.type === "date" ? "date" : field.type === "number" ? "number" : "text";
  let { min, max } = field;
  if (field.type === "date") {
    max = today();
    if (field.name === "fechaNacimiento") ({ min, max } = birthDateLimits(max));
    if (field.automaticDate) min = max = value;
    if (field.name === "fecha" && record) min = store.getMatriculaForCalificacion(record)?.fechaMatricula ?? min;
  }
  const attrs = [
    min !== undefined ? `min="${min}"` : "",
    max !== undefined ? `max="${max}"` : "",
    field.step !== undefined ? `step="${field.step}"` : "",
    field.inputMode ? `inputmode="${field.inputMode}"` : "",
    field.automaticDate ? "readonly" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `<input id="${id}" name="${field.name}" type="${inputType}" value="${escapeHtml(value)}" class="form-control" placeholder="${escapeHtml(field.placeholder || "")}" ${required} ${lengths} ${attrs} aria-describedby="${description}" />`;
}

export function renderEditorPanel(store, handlers) {
  const panel = document.getElementById("editor-panel");
  if (!panel) return;

  const cfg = ENTITY_CONFIG[store.activeEntity];
  const isCreate = store.mode === "create";
  const record = isCreate ? null : store.getActiveRecord();

  if (!isCreate && !record) {
    panel.innerHTML = `
      <div class="editor-header">
        <div>
          <h3 id="editor-modal-title" class="editor-title" tabindex="-1">${escapeHtml(cfg.createLabel)}</h3>
          <p class="editor-subtitle">Selecciona un registro para editarlo.</p>
        </div>
        <button type="button" id="btn-close-modal" class="m3-icon-btn" aria-label="Cerrar ventana" title="Cerrar">
          ${icons.close}
        </button>
      </div>
    `;
    panel.querySelector("#btn-close-modal")?.addEventListener("click", handlers.onClose);
    return;
  }

  const title = isCreate ? cfg.createLabel : `Editar ${cfg.singular.toLowerCase()}`;
  const subtitle = isCreate ? "" : cfg.recordLabel(record, store);

  const fieldsHtml = cfg.fields
    .map((field) => {
      const value = getInitialValue(field, record);
      const optNote = field.required ? "" : ` <span class="form-optional">(opcional)</span>`;
      const help = record && field.lockOnEdit ? "Este vínculo se fija al guardar el registro." :
        field.help || (field.maxLength ? `Hasta ${field.maxLength} caracteres.` : "");
      const helpHtml = help ? `<span id="help-${field.name}" class="form-help">${escapeHtml(help)}</span>` : "";
      const fullClass = field.span === 2 ? "is-full" : "";
      return `
        <div class="form-field ${fullClass}">
          <label id="label-${field.name}" class="form-label" for="field-${field.name}">${escapeHtml(field.label)}${optNote}</label>
          ${renderFieldControl(field, value, store, record)}
          ${helpHtml}
          <span id="error-${field.name}" class="field-error" aria-live="polite" hidden></span>
        </div>
      `;
    })
    .join("");

  const relations = !isCreate ? cfg.getRelations(record, store) : [];
  const relationsHtml =
    relations.length > 0
      ? `
        <div class="relations-box">
          <span class="relations-title">Registros relacionados</span>
          <div class="relations-list">
            ${relations
              .map(
                (rel) => `
                  <button type="button" class="relation-chip" data-jump-entity="${escapeHtml(rel.entity)}" data-jump-id="${escapeHtml(rel.id)}">
                    <span>${escapeHtml(rel.label)}</span>
                    ${icons.arrowRight}
                  </button>
                `
              )
              .join("")}
          </div>
        </div>
      `
      : "";

  panel.innerHTML = `
    <div class="editor-header">
      <div>
        <h3 id="editor-modal-title" class="editor-title" tabindex="-1">${escapeHtml(title)}</h3>
        ${subtitle ? `<p class="editor-subtitle">${escapeHtml(subtitle)}</p>` : ""}
      </div>
      <button type="button" id="btn-close-modal" class="m3-icon-btn" aria-label="Cerrar ventana" title="Cerrar">
        ${icons.close}
      </button>
    </div>

    <form id="crud-form" class="editor-form" novalidate>
      <div class="editor-body">
        <div class="form-grid">
          ${fieldsHtml}
        </div>
        ${relationsHtml}
      </div>

      <div class="editor-footer">
        <div class="editor-btn-row">
          ${
            !isCreate
              ? `<button type="button" id="btn-ask-delete" class="m3-btn m3-btn-danger-outlined" ${store.saving ? "disabled" : ""}>Eliminar</button>`
              : ""
          }
          <button type="button" id="btn-cancel-modal" class="m3-btn m3-btn-outlined">Cancelar</button>
          <button type="submit" class="m3-btn m3-btn-filled" ${store.saving ? "disabled" : ""}>
            ${store.saving ? "Guardando..." : isCreate ? "Crear registro" : "Guardar cambios"}
          </button>
        </div>
      </div>
    </form>
  `;

  const form = panel.querySelector("#crud-form");
  const submitButton = form.querySelector('[type="submit"]');
  const gradeEnrollment = form.querySelector("#field-matriculaId");
  if (gradeEnrollment && isCreate) {
    const dateControl = form.querySelector("#field-fecha");
    const defaultMin = dateControl.min;
    gradeEnrollment.addEventListener("change", () => {
      const enrollment = store.getById("matriculas", gradeEnrollment.value);
      dateControl.min = enrollment?.fechaMatricula ?? defaultMin;
    });
  }

  function setFieldError(name, message) {
    const errEl = panel.querySelector(`#error-${name}`);
    if (errEl) {
      errEl.textContent = message;
      errEl.hidden = !message;
    }
    form.querySelectorAll(`[name="${name}"]`).forEach((control) => {
      control.classList.toggle("is-invalid", Boolean(message));
      control.setAttribute("aria-invalid", String(Boolean(message)));
    });
  }

  function readFormValues() {
    const raw = {};
    const fd = new FormData(form);
    for (const field of cfg.fields) {
      if (isCreate && field.automaticDate) continue;
      raw[field.name] = record && field.lockOnEdit ? record[field.name] : parseFormValue(field, fd.get(field.name) ?? "");
    }
    return raw;
  }

  cfg.fields.forEach((field) => {
    const controls = panel.querySelectorAll(`[name="${field.name}"]`);
    controls.forEach((ctrl) => {
      ctrl.addEventListener("blur", () => {
        const values = readFormValues();
        const message = validateField(field, field.automaticDate && isCreate ? today() : values[field.name]);
        if (message) setFieldError(field.name, message);
      });
      ctrl.addEventListener("input", () => {
        if (ctrl.classList.contains("is-invalid")) setFieldError(field.name, "");
      });
    });
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (store.saving) return;
    const { errors, value } = validateRecord(cfg.key, readFormValues(), store.data, record);
    if (showErrors(errors)) {
      handlers.onValidationError?.(Object.values(errors)[0]);
      return;
    }
    if (isCreate) {
      for (const field of cfg.fields) {
        if (field.automaticDate) delete value[field.name];
      }
    }

    const enabledControls = Array.from(form.elements).filter((control) => !control.disabled);
    enabledControls.forEach((control) => { control.disabled = true; });
    const label = submitButton.textContent;
    submitButton.textContent = "Guardando...";
    form.setAttribute("aria-busy", "true");
    let serverErrors;
    try {
      serverErrors = await handlers.onSubmit(value, isCreate ? null : record.id);
    } finally {
      enabledControls.forEach((control) => { control.disabled = false; });
      submitButton.textContent = label;
      form.removeAttribute("aria-busy");
    }
    if (serverErrors) showErrors(serverErrors);
  });

  function showErrors(errors) {
    const invalid = cfg.fields.filter(({ name }) => errors[name]);
    cfg.fields.forEach(({ name }) => setFieldError(name, errors[name] || ""));
    if (invalid.length) form.querySelector(`[name="${invalid[0].name}"]`)?.focus();
    return invalid.length > 0;
  }

  panel.querySelector("#btn-close-modal")?.addEventListener("click", handlers.onClose);
  panel.querySelector("#btn-cancel-modal")?.addEventListener("click", handlers.onClose);
  panel.querySelector("#btn-ask-delete")?.addEventListener("click", () => {
    if (record) handlers.onOpenDeleteModal(record.id);
  });

  panel.querySelectorAll("[data-jump-entity]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (store.saving) return;
      handlers.onJump(btn.dataset.jumpEntity, btn.dataset.jumpId);
    });
  });
}
