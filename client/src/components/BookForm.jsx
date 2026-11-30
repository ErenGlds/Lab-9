import { useState } from "react";
import { GENRES } from "../constants";
import ErrorMessage from "./ErrorMessage";

function parseTags(text) {
  return text
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag !== "");
}

function BookForm({ book, authors, submitting, error, onSubmit, onCancel }) {
  const [title, setTitle] = useState(book ? book.title : "");
  const [authorId, setAuthorId] = useState(book ? book.author.id : "");
  const [year, setYear] = useState(book ? String(book.year) : "");
  const [genre, setGenre] = useState(book ? book.genre : "fiction");
  const [read, setRead] = useState(book ? book.read : false);
  const [rating, setRating] = useState(
    book && book.rating !== null ? String(book.rating) : "",
  );
  const [tagsText, setTagsText] = useState(book ? book.tags.join(", ") : "");

  const handleReadChange = (checked) => {
    setRead(checked);
    if (!checked) setRating("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({
      title,
      author: authorId,
      year: Number(year),
      genre,
      read,
      rating: rating === "" ? null : Number(rating),
      tags: parseTags(tagsText),
    });
  };

  return (
    <form className="book-form" onSubmit={handleSubmit}>
      <h2>{book ? "Edit book" : "Add book"}</h2>

      <label>
        Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>

      <label>
        Author
        <select value={authorId} onChange={(e) => setAuthorId(e.target.value)}>
          <option value="">Select author</option>
          {authors.map((author) => (
            <option key={author.id} value={author.id}>
              {author.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        Year
        <input
          type="number"
          value={year}
          onChange={(e) => setYear(e.target.value)}
        />
      </label>

      <label>
        Genre
        <select value={genre} onChange={(e) => setGenre(e.target.value)}>
          {GENRES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>

      <label>
        Tags (comma separated, up to 5)
        <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} />
      </label>

      <label className="inline">
        <input
          type="checkbox"
          checked={read}
          onChange={(e) => handleReadChange(e.target.checked)}
        />
        Read
      </label>

      <label>
        Rating
        <select
          value={rating}
          disabled={!read}
          onChange={(e) => setRating(e.target.value)}
        >
          <option value="">No rating</option>
          {[1, 2, 3, 4, 5].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>

      <ErrorMessage error={error} />

      <div className="actions">
        <button type="submit" disabled={submitting}>
          {submitting ? "Saving..." : "Save"}
        </button>
        <button type="button" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default BookForm;
