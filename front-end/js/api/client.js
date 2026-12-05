import { API_ORIGIN } from "./origen.js";

const API_BASE = `${API_ORIGIN}/api`;

const DEFAULT_STATUS_TEXT = {
  200: "OK",
  201: "Created",
  204: "No Content",
  400: "Bad Request",
  404: "Not Found",
  413: "Content Too Large",
  429: "Too Many Requests",
  500: "Internal Server Error",
  503: "Service Unavailable",
};

export class HttpError extends Error {
  constructor({ status, statusText, method, url, message, fields }) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.statusText = statusText;
    this.method = method;
    this.url = url;
    this.fields = fields;
  }
}

async function request(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const url = `${API_BASE}/${path}`;
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const statusText = response.statusText || DEFAULT_STATUS_TEXT[response.status] || "";

  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    const reason = typeof problem?.message === "string" ? " · " + problem.message : "";
    const retryAfter = response.headers.get("Retry-After") || "";
    const wait = (response.status === 429 || response.status === 503) && /^[0-9]+$/.test(retryAfter)
      ? " Espera " + retryAfter + " s antes de volver a intentar."
      : "";
    throw new HttpError({
      status: response.status,
      statusText,
      method,
      url: "/" + path,
      message: "HTTP " + response.status + " " + statusText + reason + wait,
      fields: problem?.fields,
    });
  }

  let data = null;
  if (response.status !== 204) {
    const text = await response.text();
    data = text ? JSON.parse(text) : null;
  }

  return {
    data,
    nextId: response.headers.get("X-Siguiente-Id"),
    http: {
      status: response.status,
      statusText,
      method,
      url: `/${path}`,
    },
  };
}

async function readPages(path, params = {}) {
  const query = new URLSearchParams(params);
  const records = [];
  let lastId = 0n;
  let http;
  while (true) {
    const suffix = query.size ? "?" + query : "";
    const page = await request(path + suffix);
    http ||= page.http;
    records.push(...page.data);

    const next = page.nextId;
    if (next === null) return { data: records, http };

    if (!/^[0-9]{1,19}$/.test(next) || BigInt(next) <= lastId) {
      throw new Error("La API devolvió un cursor inválido.");
    }
    lastId = BigInt(next);
    query.set("despuesDe", next);
  }
}

export const apiClient = {
  health() {
    return fetch(`${API_ORIGIN}/health`).then(async (res) => ({
      data: await res.json().catch(() => null),
      status: res.status,
    }));
  },
  list(resource) {
    return readPages(resource);
  },
  search(resource, texto) {
    return readPages(`${resource}/buscar`, { texto });
  },
  getById(resource, id) {
    return request(`${resource}/${encodeURIComponent(id)}`);
  },
  create(resource, payload) {
    return request(resource, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  update(resource, id, payload) {
    return request(`${resource}/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  remove(resource, id) {
    return request(`${resource}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
};
