const BASE_URL = import.meta.env.VITE_API_URL;

export class ApiError extends Error {
  constructor(message, details = []) {
    super(message);
    this.name = "ApiError";
    this.details = details;
  }
}

export function buildQuery(params) {
  const search = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== "" && value !== undefined && value !== null) {
      search.set(key, String(value));
    }
  });

  const text = search.toString();
  return text ? `?${text}` : "";
}

export async function send(path, { method = "GET", body, signal } = {}) {
  const options = { method, signal };

  if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${BASE_URL}${path}`, options);

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const message =
      data && typeof data.error === "string"
        ? data.error
        : `Request failed with status ${response.status}`;
    const details = data && Array.isArray(data.details) ? data.details : [];
    throw new ApiError(message, details);
  }

  const data = response.status === 204 ? null : await response.json();
  return { data, headers: response.headers };
}

export async function request(path, options) {
  const { data } = await send(path, options);
  return data;
}
