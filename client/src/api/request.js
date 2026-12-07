import { clearSession, loadSession } from "../auth/session.js";

const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export async function send(path, { method = "GET", body, signal } = {}) {
  const session = loadSession();
  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err.name === "AbortError") {
      throw err;
    }
    throw new ApiError("Could not reach the server", 0);
  }

  if (response.ok) {
    const data = response.status === 204 ? null : await response.json();
    return { data, headers: response.headers };
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (response.status === 401 && session?.token) {
    clearSession();
    if (unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw new ApiError("Your session has expired. Please sign in again.", 401);
  }

  throw new ApiError(
    payload?.error ?? `Request failed with status ${response.status}`,
    response.status,
    payload?.details,
  );
}

export async function request(path, options) {
  const { data } = await send(path, options);
  return data;
}

export function buildQuery(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}
