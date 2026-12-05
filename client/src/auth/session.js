const STORAGE_KEY = "readinglist.session";

export function loadSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const session = JSON.parse(raw);
    return session && typeof session.token === "string" && session.user
      ? session
      : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ token: session.token, user: session.user }),
    );
  } catch {
    return;
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}
