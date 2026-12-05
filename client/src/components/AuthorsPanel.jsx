import { useState } from "react";
import { useAuth } from "../auth/useAuth.js";
import ErrorMessage from "./ErrorMessage";

function AuthorsPanel({ authors, error, busy, onCreate, onDelete }) {
  const { isAdmin } = useAuth();
  const [name, setName] = useState("");
  const [born, setBorn] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    const ok = await onCreate({
      name,
      born: born === "" ? undefined : Number(born),
    });
    if (ok) {
      setName("");
      setBorn("");
    }
  };

  return (
    <section className="authors">
      <h2>Authors</h2>

      <form className="author-form" onSubmit={handleSubmit}>
        <input
          placeholder="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          type="number"
          placeholder="Born (year)"
          value={born}
          onChange={(e) => setBorn(e.target.value)}
        />
        <button type="submit" disabled={busy}>
          Add author
        </button>
      </form>

      <ErrorMessage error={error} />

      {authors.length === 0 ? (
        <p>No authors yet.</p>
      ) : (
        <ul className="author-list">
          {authors.map((author) => (
            <li key={author.id}>
              <span>
                {author.name}
                {author.born ? ` (${author.born})` : ""}
              </span>
              {isAdmin && (
                <button onClick={() => onDelete(author)} disabled={busy}>
                  Delete
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default AuthorsPanel;
