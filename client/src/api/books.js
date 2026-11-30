import { buildQuery, request, send } from "./request";

export async function fetchBooks(params = {}, signal) {
  const { data, headers } = await send(`/api/books${buildQuery(params)}`, {
    signal,
  });
  const total = Number(headers.get("X-Total-Count") ?? 0);
  return { books: data, total };
}

export function fetchStats(signal) {
  return request("/api/stats", { signal });
}

export function createBook(book) {
  return request("/api/books", { method: "POST", body: book });
}

export function replaceBook(id, book) {
  return request(`/api/books/${id}`, { method: "PUT", body: book });
}

export function patchBook(id, changes) {
  return request(`/api/books/${id}`, { method: "PATCH", body: changes });
}

export function deleteBook(id) {
  return request(`/api/books/${id}`, { method: "DELETE" });
}
