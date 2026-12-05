import { apiClient, HttpError } from "../api/client.js";
import { ENTITY_KEYS, getDependencies } from "../config/schema.js";

export { ENTITY_KEYS };

class AcademicStore {
  constructor() {
    this.data = {
      programas: [],
      aprendices: [],
      instructores: [],
      cursos: [],
      matriculas: [],
      calificaciones: [],
    };
    this.activeEntity = "aprendices";
    this.activeView = "entity"; // "entity" | "oferta"
    this.selectedId = null;
    this.mode = "inspect"; // "create" | "edit" | "inspect"
    this.search = "";
    this.searchResults = null;
    this.statusFilter = "all";
    this.sort = { key: null, dir: "asc" };
    this.loading = true;
    this.saving = false;
    this.error = null;
    this.serverOnline = false;
    this.lastHttp = null; // { status, statusText, method, url }
    this.httpAlert = null; // Friendly non-blocking alert (e.g., 404 probe)
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) {
      listener(this);
    }
  }

  setState(patch) {
    Object.assign(this, patch);
    this.notify();
  }

  async loadAll() {
    this.setState({ loading: true, error: null });
    try {
      const responses = await Promise.all(ENTITY_KEYS.map((key) => apiClient.list(key)));
      const nextData = {
        programas: [],
        aprendices: [],
        instructores: [],
        cursos: [],
        matriculas: [],
        calificaciones: [],
      };
      ENTITY_KEYS.forEach((key, index) => {
        const res = responses[index];
        nextData[key] = Array.isArray(res?.data) ? res.data : [];
      });

      const lastRes = responses[responses.length - 1];
      this.data = nextData;
      this.serverOnline = true;
      this.loading = false;
      this.lastHttp = lastRes?.http || { status: 200, statusText: "OK", method: "GET", url: "/aprendices" };
      this.syncSelection();
      this.notify();
      return this.lastHttp;
    } catch (err) {
      this.loading = false;
      this.serverOnline = false;
      this.error = err.message || "No se pudo conectar con la API.";
      if (err instanceof HttpError) {
        this.lastHttp = { status: err.status, statusText: err.statusText, method: err.method, url: err.url };
      }
      this.notify();
      throw err;
    }
  }

  syncSelection() {
    const list = this.data[this.activeEntity] || [];
    if (this.mode === "create") return;
    const stillExists = list.some((item) => String(item.id) === String(this.selectedId));
    if (!stillExists) {
      this.selectedId = list.length > 0 ? String(list[0].id) : null;
      this.mode = this.selectedId ? "edit" : "create";
    }
  }

  switchEntity(entityKey, targetId = null) {
    if (!ENTITY_KEYS.includes(entityKey)) return;
    this.activeView = "entity";
    this.activeEntity = entityKey;
    this.search = "";
    this.searchResults = null;
    this.statusFilter = "all";
    this.sort = { key: null, dir: "asc" };
    const list = this.data[entityKey] || [];
    if (targetId !== null) {
      this.selectedId = String(targetId);
      this.mode = "edit";
    } else {
      this.selectedId = list.length > 0 ? String(list[0].id) : null;
      this.mode = this.selectedId ? "edit" : "create";
    }
    this.notify();
  }

  switchToOferta() {
    this.activeView = "oferta";
    this.search = "";
    this.searchResults = null;
    this.statusFilter = "all";
    this.notify();
  }

  selectRecord(id) {
    this.activeView = "entity";
    this.selectedId = String(id);
    this.mode = "edit";
    this.notify();
  }

  startCreate() {
    this.activeView = "entity";
    this.selectedId = null;
    this.mode = "create";
    this.notify();
  }

  getById(entityKey, id) {
    const list = this.data[entityKey] || [];
    return list.find((item) => String(item.id) === String(id)) || null;
  }

  getActiveRecord() {
    if (!this.selectedId) return null;
    return this.getById(this.activeEntity, this.selectedId);
  }

  async createRecord(entityKey, payload) {
    this.setState({ saving: true });
    try {
      const { data: created, http } = await apiClient.create(entityKey, payload);
      this.data[entityKey] = [...this.data[entityKey], created];
      this.activeView = "entity";
      this.activeEntity = entityKey;
      this.selectedId = String(created.id);
      this.mode = "edit";
      this.saving = false;
      this.serverOnline = true;
      this.lastHttp = http;
      this.notify();
      return { record: created, http };
    } catch (err) {
      this.saving = false;
      if (err instanceof HttpError) {
        this.lastHttp = { status: err.status, statusText: err.statusText, method: err.method, url: err.url };
      }
      this.notify();
      throw err;
    }
  }

  async updateRecord(entityKey, id, payload) {
    this.setState({ saving: true });
    try {
      const { data: updated, http } = await apiClient.update(entityKey, id, payload);
      this.data[entityKey] = this.data[entityKey].map((item) =>
        String(item.id) === String(id) ? updated : item
      );
      this.selectedId = String(updated.id);
      this.mode = "edit";
      this.saving = false;
      this.serverOnline = true;
      this.lastHttp = http;
      this.notify();
      return { record: updated, http };
    } catch (err) {
      this.saving = false;
      if (err instanceof HttpError) {
        this.lastHttp = { status: err.status, statusText: err.statusText, method: err.method, url: err.url };
      }
      this.notify();
      throw err;
    }
  }

  async toggleRecordStatus(entityKey, id, nextStatus) {
    const current = this.getById(entityKey, id);
    if (!current) {
      return this.updateRecord(entityKey, id, { estado: nextStatus });
    }
    const { id: _ignored, ...rest } = current;
    return this.updateRecord(entityKey, id, { ...rest, estado: nextStatus });
  }

  async searchRemote(entityKey, texto) {
    const trimmed = String(texto || "").trim();
    if (!trimmed) {
      this.searchResults = null;
      this.notify();
      return;
    }
    try {
      const { data, http } = await apiClient.search(entityKey, trimmed);
      if (this.activeEntity === entityKey && this.search.trim() === trimmed) {
        this.searchResults = Array.isArray(data) ? data : [];
        this.serverOnline = true;
        this.lastHttp = http;
        this.notify();
      }
    } catch (err) {
      if (err instanceof HttpError) {
        this.lastHttp = { status: err.status, statusText: err.statusText, method: err.method, url: err.url };
        this.notify();
      }
    }
  }

  async deleteRecord(entityKey, id) {
    this.setState({ saving: true });
    try {
      const { http } = await apiClient.remove(entityKey, id);
      this.data[entityKey] = this.data[entityKey].filter(
        (item) => String(item.id) !== String(id)
      );
      if (String(this.selectedId) === String(id)) {
        this.selectedId = null;
      }
      this.saving = false;
      this.serverOnline = true;
      this.lastHttp = http;
      this.syncSelection();
      this.notify();
      return { http };
    } catch (err) {
      this.saving = false;
      if (err instanceof HttpError) {
        this.lastHttp = { status: err.status, statusText: err.statusText, method: err.method, url: err.url };
      }
      this.notify();
      throw err;
    }
  }

  async probeNotFound(entityKey = "aprendices") {
    const fakeId = "999999";
    try {
      const { http } = await apiClient.getById(entityKey, fakeId);
      this.lastHttp = http;
      this.notify();
      return { status: http.status, statusText: http.statusText, url: http.url };
    } catch (err) {
      if (err instanceof HttpError) {
        const http = {
          status: err.status,
          statusText: err.statusText || "Not Found",
          method: err.method,
          url: err.url,
        };
        this.lastHttp = http;
        this.httpAlert = {
          code: err.status,
          title: `Error ${err.status} ${http.statusText} capturado sin bloquear la app`,
          detail: `Se consultó ${http.method} ${http.url} y la API respondió ${err.status} ${http.statusText}. La interfaz manejó la excepción de forma segura y los datos permanecen intactos.`,
        };
        this.notify();
        return http;
      }
      throw err;
    }
  }

  clearHttpAlert() {
    this.httpAlert = null;
    this.notify();
  }

  // Relational lookup helpers
  getInstructorForCurso(curso) {
    return this.getById("instructores", curso?.instructorId);
  }

  getAprendizForMatricula(matricula) {
    return this.getById("aprendices", matricula?.aprendizId);
  }

  getCursoForMatricula(matricula) {
    return this.getById("cursos", matricula?.cursoId);
  }

  getMatriculaForCalificacion(calificacion) {
    return this.getById("matriculas", calificacion?.matriculaId);
  }

  getMatriculasByAprendiz(aprendizId) {
    return (this.data.matriculas || []).filter((m) => String(m.aprendizId) === String(aprendizId));
  }

  getCursosByInstructor(instructorId) {
    return (this.data.cursos || []).filter((c) => String(c.instructorId) === String(instructorId));
  }

  getMatriculasByCurso(cursoId) {
    return (this.data.matriculas || []).filter((m) => String(m.cursoId) === String(cursoId));
  }

  getCalificacionByMatricula(matriculaId) {
    return (this.data.calificaciones || []).find((c) => String(c.matriculaId) === String(matriculaId)) || null;
  }

  getDependencyCount(entityKey, id) {
    return Object.values(getDependencies(this.data, entityKey, id))
      .reduce((count, rows) => count + rows.length, 0);
  }
}

export const store = new AcademicStore();
