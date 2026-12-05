import { useEffect, useState } from "react";
import {
  login as loginRequest,
  register as registerRequest,
} from "../api/auth.js";
import { setUnauthorizedHandler } from "../api/request.js";
import { AuthContext } from "./authContext.js";
import { clearSession, loadSession, saveSession } from "./session.js";

export function AuthProvider({ children }) {
  const [session, setSession] = useState(loadSession);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSession(null);
      setSessionExpired(true);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  async function login(email, password) {
    const data = await loginRequest(email, password);
    const next = { token: data.token, user: data.user };
    saveSession(next);
    setSession(next);
    setSessionExpired(false);
    return next.user;
  }

  async function register(email, password) {
    await registerRequest(email, password);
    return login(email, password);
  }

  function logout() {
    clearSession();
    setSession(null);
    setSessionExpired(false);
  }

  const value = {
    user: session?.user ?? null,
    isAuthenticated: session !== null,
    isAdmin: session?.user?.role === "admin",
    sessionExpired,
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
