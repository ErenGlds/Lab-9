import { useAuth } from "../auth/useAuth.js";

export default function SessionBar() {
  const { user, logout } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <header>
      <span>
        Signed in as {user.email} ({user.role})
      </span>{" "}
      <button type="button" onClick={logout}>
        Sign out
      </button>
    </header>
  );
}
