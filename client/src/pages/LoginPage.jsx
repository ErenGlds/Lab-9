import { useState } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "../auth/useAuth.js";

export default function LoginPage() {
  const { isAuthenticated, sessionExpired, login, register } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  if (isAuthenticated) {
    return <Navigate to={location.state?.from ?? "/"} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(email, password);
      }
    } catch (err) {
      setError(err);
      setPending(false);
    }
  }

  function switchMode() {
    setMode(mode === "login" ? "register" : "login");
    setError(null);
  }

  const details = error?.details ? Object.values(error.details) : [];

  return (
    <main>
      <h1>{mode === "login" ? "Sign in" : "Create account"}</h1>

      {sessionExpired && !error && (
        <p role="alert">Your session has expired. Please sign in again.</p>
      )}

      {error && (
        <div role="alert">
          <p>{error.message}</p>
          {details.length > 0 && (
            <ul>
              {details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            minLength={mode === "register" ? 8 : undefined}
            required
          />
        </label>
        <button type="submit" disabled={pending}>
          {pending
            ? "Please wait..."
            : mode === "login"
              ? "Sign in"
              : "Create account"}
        </button>
      </form>

      <p>
        {mode === "login" ? "No account yet?" : "Already have an account?"}{" "}
        <button type="button" onClick={switchMode} disabled={pending}>
          {mode === "login" ? "Create one" : "Sign in"}
        </button>
      </p>
    </main>
  );
}
