import { useEffect, useState } from "react";
import {
  fetchBooks,
  createBook,
  replaceBook,
  patchBook,
  deleteBook,
} from "../api/books";
import { fetchAuthors, createAuthor, deleteAuthor } from "../api/authors";
import Filters from "../components/Filters";
import BookList from "../components/BookList";
import BookForm from "../components/BookForm";
import StatsPanel from "../components/StatsPanel";
import AuthorsPanel from "../components/AuthorsPanel";
import Pagination from "../components/Pagination";
import ErrorMessage from "../components/ErrorMessage";

const PAGE_SIZE = 10;

const INITIAL_FILTERS = {
  q: "",
  tag: "",
  author: "",
  genre: "",
  read: "",
  sort: "",
  order: "asc",
  page: 1,
  limit: PAGE_SIZE,
};

function toError(err) {
  return { message: err.message, details: err.details ?? [] };
}

function App() {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({
    key: null,
    books: [],
    total: 0,
    error: null,
  });
  const [authorsKey, setAuthorsKey] = useState(0);
  const [authorsResult, setAuthorsResult] = useState({
    key: null,
    authors: [],
    error: null,
  });
  const [authorBusy, setAuthorBusy] = useState(false);
  const [authorError, setAuthorError] = useState(null);
  const [form, setForm] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

  const requestKey = JSON.stringify([filters, reloadKey]);

  useEffect(() => {
    const controller = new AbortController();

    fetchBooks(filters, controller.signal)
      .then(({ books, total }) =>
        setResult({ key: requestKey, books, total, error: null }),
      )
      .catch((err) => {
        if (err.name === "AbortError") return;
        setResult({ key: requestKey, books: [], total: 0, error: err.message });
      });

    return () => controller.abort();
  }, [filters, requestKey]);

  useEffect(() => {
    const controller = new AbortController();

    fetchAuthors(controller.signal)
      .then((data) =>
        setAuthorsResult({ key: authorsKey, authors: data, error: null }),
      )
      .catch((err) => {
        if (err.name === "AbortError") return;
        setAuthorsResult({ key: authorsKey, authors: [], error: err.message });
      });

    return () => controller.abort();
  }, [authorsKey]);

  const loading = result.key !== requestKey;
  const error = loading ? null : result.error;
  const books = result.books;
  const total = result.total;
  const authors = authorsResult.authors;
  const authorsLoadError =
    authorsResult.key === authorsKey && authorsResult.error
      ? { message: authorsResult.error, details: [] }
      : null;

  const changeFilters = (changes) => {
    setFilters((current) => ({ ...current, ...changes, page: 1 }));
  };

  const changePage = (page) => {
    setFilters((current) => ({ ...current, page }));
  };

  const openForm = (book) => {
    setFormError(null);
    setForm({ book });
  };

  const closeForm = () => {
    setFormError(null);
    setForm(null);
  };

  const handleSubmit = async (data) => {
    setSubmitting(true);
    setFormError(null);

    try {
      if (form.book) {
        await replaceBook(form.book.id, data);
      } else {
        await createBook(data);
      }
      setForm(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setFormError(toError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const runAction = async (action) => {
    setBusy(true);
    setActionError(null);

    try {
      await action();
      setReloadKey((key) => key + 1);
    } catch (err) {
      setActionError(toError(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleRead = (book) =>
    runAction(() =>
      patchBook(
        book.id,
        book.read ? { read: false, rating: null } : { read: true },
      ),
    );

  const rateBook = (book, rating) =>
    runAction(() => patchBook(book.id, { rating }));

  const removeBook = (book) => {
    if (!window.confirm(`Delete "${book.title}"?`)) return;

    runAction(async () => {
      await deleteBook(book.id);
      if (books.length === 1 && filters.page > 1) {
        setFilters((current) => ({ ...current, page: current.page - 1 }));
      }
    });
  };

  const addAuthor = async (data) => {
    setAuthorBusy(true);
    setAuthorError(null);

    try {
      await createAuthor(data);
      setAuthorsKey((key) => key + 1);
      return true;
    } catch (err) {
      setAuthorError(toError(err));
      return false;
    } finally {
      setAuthorBusy(false);
    }
  };

  const removeAuthor = async (author) => {
    if (!window.confirm(`Delete author "${author.name}"?`)) return;

    setAuthorBusy(true);
    setAuthorError(null);

    try {
      await deleteAuthor(author.id);
      setAuthorsKey((key) => key + 1);
    } catch (err) {
      setAuthorError(toError(err));
    } finally {
      setAuthorBusy(false);
    }
  };

  return (
    <div className="app">
      <h1>Reading List</h1>

      <StatsPanel refreshKey={reloadKey} />

      <AuthorsPanel
        authors={authors}
        error={authorError ?? authorsLoadError}
        busy={authorBusy}
        onCreate={addAuthor}
        onDelete={removeAuthor}
      />

      {form ? (
        <BookForm
          key={form.book ? form.book.id : "new"}
          book={form.book}
          authors={authors}
          submitting={submitting}
          error={formError}
          onSubmit={handleSubmit}
          onCancel={closeForm}
        />
      ) : (
        <button onClick={() => openForm(null)}>Add book</button>
      )}

      <Filters filters={filters} authors={authors} onChange={changeFilters} />

      <ErrorMessage error={actionError} />

      {loading && <p>Loading books...</p>}

      {error && (
        <div className="error">
          <p>Could not load books: {error}</p>
          <button onClick={() => setReloadKey((key) => key + 1)}>
            Try again
          </button>
        </div>
      )}

      {!loading && !error && books.length === 0 && <p>No books found.</p>}

      {!loading && !error && books.length > 0 && (
        <BookList
          books={books}
          busy={busy}
          onEdit={openForm}
          onToggleRead={toggleRead}
          onRate={rateBook}
          onDelete={removeBook}
        />
      )}

      {!error && (
        <Pagination
          page={filters.page}
          total={total}
          limit={filters.limit}
          disabled={loading}
          onChange={changePage}
        />
      )}
    </div>
  );
}

export default App;

