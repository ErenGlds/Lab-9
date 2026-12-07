# Reading List: multi-user with bcrypt + JWT (Assignment 11)

A full-stack Reading List app. Every user has their own books. Passwords are hashed with bcrypt, sessions are JSON Web Tokens, and a separate admin role controls who may edit or delete authors.

- Server: Node.js (ES modules), Express 5, Mongoose, MongoDB 8 in Docker Compose, `bcrypt`, `jsonwebtoken`, `cors`
- Client: React (Vite), React Router, Context for the session
- Environment: `node --env-file=.env` (no dotenv)

## Setup

Run everything from the repository root unless a command says otherwise.

```powershell
docker compose up -d
```

Server:

```powershell
cd server
npm install
Copy-Item .env.example .env
```

Edit `server/.env` and fill in every value. `JWT_SECRET` must be a random string of at least 32 characters. One way to generate it:

```powershell
node -p "require('node:crypto').randomBytes(48).toString('hex')"
```

Variables in `.env.example`:

| Variable                        | Purpose                                                                                        |
| ------------------------------- | ---------------------------------------------------------------------------------------------- |
| `PORT`                          | Server port (3000)                                                                             |
| `CLIENT_ORIGIN`                 | The single origin allowed by CORS (`http://localhost:5173`)                                    |
| `MONGODB_URI`                   | Connection string for the Docker MongoDB                                                       |
| `JWT_SECRET`                    | HMAC secret for signing tokens (at least 32 characters, the server refuses to start otherwise) |
| `JWT_EXPIRES_IN`                | Token lifetime, default `1h`                                                                   |
| `SEED_PASSWORD`                 | Password for every account created by `seed.js`                                                |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Credentials used by `seed-admin.js`                                                            |

Seed data and start:

```powershell
node --env-file=.env seed.js
node --env-file=.env seed-admin.js
node --env-file=.env server.js
```

- `seed.js` empties users, authors and books, rebuilds the book index, and creates 3 users (`root@example.com` is an admin, `alice@example.com` and `bob@example.com` are regular users), 5 authors and 9 books split between alice and bob.
- `seed-admin.js` creates (or promotes and resets) one admin from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. If either value is missing it prints a message and exits without creating anything. It never touches books or authors.

Client, in a second terminal:

```powershell
cd client
npm install
npm run dev
```

Open `http://localhost:5173`.

## Project layout

```
compose.yaml
server/
  server.js              app wiring, routes, error handling, startup checks
  seed.js                demo data
  seed-admin.js          creates the admin account from the environment
  .env.example
  middleware/
    logger.js            request logger
    validateId.js        400 for malformed ObjectIds
    auth.js              signToken, requireAuth, requireRole
  models/
    User.js  Book.js  Author.js
    shared.js            toJSON transform (id, no passwordHash) and year validator
client/src/
  api/                   request.js (shared fetch helper), auth.js, books.js, authors.js
  auth/                  AuthProvider.jsx, authContext.js, useAuth.js, session.js
  pages/                 LoginPage.jsx, BooksPage.jsx
  components/            ProtectedRoute.jsx, SessionBar.jsx, AuthorsPanel.jsx, ...
```

Reasons for the split:

- Middleware that is reused across routes (`logger`, `validateId`, `auth`) lives in its own files so `server.js` only shows the order in which they run.
- The user model never exposes `passwordHash`: the field is `select: false`, so it is only loaded when login asks for it with `.select("+passwordHash")`, and the shared `toJSON` transform deletes it as a second layer.
- In the client, the context object, the hook and the provider are in separate files so React's fast refresh keeps working, and `session.js` has no React in it so the request helper can read the token before any component has rendered.

## Middleware order

1. `requestLogger` first, so every request is logged, including rejected ones. It logs method, URL, status and duration, never the body or the `Authorization` header.
2. `cors` with a single allowed origin and `X-Total-Count` exposed. It runs before authentication because a browser sends the preflight `OPTIONS` request without credentials. If `requireAuth` came first, the preflight would get a 401 without CORS headers and the browser would block the real request (see experiment 5 below).
3. `express.json()` so bodies are parsed before any handler reads them.
4. Public routes: `POST /api/auth/register` and `POST /api/auth/login`.
5. `requireAuth` mounted on the prefixes `/api/books`, `/api/stats` and `/api/authors`. A prefix guard means a route added later under those paths is protected by default.
6. Route handlers, with `validateId` on `:id` routes and `requireRole("admin")` on the author write routes. `requireRole` comes before `validateId` so a regular user gets 403 whatever the id looks like.
7. The `/api` 404 fallback.
8. The four-argument error handler, last. It maps Mongoose validation errors to 400, cast errors to 400, duplicate keys to 409 and everything else to a generic 500.

## API

| Method                  | Path                               | Access    | Notes                                                                                                                       |
| ----------------------- | ---------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------- |
| POST                    | `/api/auth/register`               | public    | email + password only, `role` in the body is ignored                                                                        |
| POST                    | `/api/auth/login`                  | public    | returns `{ token, user }`                                                                                                   |
| GET                     | `/api/me`                          | signed in | current user                                                                                                                |
| GET                     | `/api/books`                       | signed in | only your books, filters: `q`, `tag`, `genre`, `read`, `author`, `sort`, `order`, `page`, `limit`; total in `X-Total-Count` |
| GET, PUT, PATCH, DELETE | `/api/books/:id`                   | owner     | someone else's book is a 404                                                                                                |
| POST                    | `/api/books`                       | signed in | owner is set from the token's user                                                                                          |
| GET                     | `/api/stats`                       | signed in | statistics for your books only                                                                                              |
| GET                     | `/api/authors`, `/api/authors/:id` | signed in |                                                                                                                             |
| POST                    | `/api/authors`                     | signed in |                                                                                                                             |
| PATCH, DELETE           | `/api/authors/:id`                 | admin     | delete is a 409 while any book uses the author                                                                              |

Status codes:

- 401: no token, malformed token, bad signature or expired token. Always with `WWW-Authenticate: Bearer`.
- 403: signed in but the role is not allowed.
- 404: the resource does not exist, or belongs to someone else.
- 409: duplicate email, duplicate author, duplicate book for the same owner and author, or an author that is still used.

## Authentication design

- Passwords: bcrypt with cost 12. Passwords must be at least 8 characters and at most 72 bytes (checked with `Buffer.byteLength`, not `.length`).
- Tokens: HS256, payload `sub` (user id) and `role`, lifetime from `JWT_EXPIRES_IN`. `jwt.verify` is called with `algorithms: ["HS256"]` so the algorithm in the token header is never trusted.
- The authorization decision uses the role stored in the database (`req.user`), not the role claim in the token. A demoted or deleted user loses access on the next request.
- Login answers `Invalid email or password` for both an unknown email and a wrong password, and always runs one bcrypt comparison (against a dummy hash when the user does not exist) so the response time does not reveal which emails exist.
- Email addresses are stored lowercase and have a unique index, so `CAROL@example.com` and `carol@example.com` are the same account.
- Books have a compound unique index on `owner + author + title` with a case-insensitive collation, so two users can both own "Foundation" but one user cannot add it twice.
- Client: the session (token and user only) is kept in `localStorage`, read before the first request. `ProtectedRoute` redirects to `/login` when there is no session. When the server answers 401 to a request that carried a token, the shared request helper clears the session and the user lands on the login page with "Your session has expired". Author edit and delete buttons are only rendered for admins, but the server enforces the rule either way.

## Evidence

All requests were run against the server started with `node --env-file=.env server.js` and the seeded Docker database. `<SEED_PASSWORD>` stands for the value in my local `.env`. Long list responses and tokens are shortened with `…`.

### 1. Register ignores a role in the body

```
POST /api/auth/register
{"email":"carol@example.com","password":"CarolPass123","role":"admin"}

{"email":"carol@example.com","role":"user","createdAt":"2026-12-07T09:59:05.404Z","updatedAt":"2026-12-07T09:59:05.404Z","id":"6b1683696ef220c1881169ed"}
HTTP 201
```

The new account is a regular user and the response has no password hash.

### 2. Duplicate email, different letter case

```
POST /api/auth/register
{"password":"CarolPass123","email":"CAROL@example.com"}

{"error":"An account with this email already exists"}
HTTP 409
```

### 3. Password too short

```
POST /api/auth/register
{"password":"short","email":"dave@example.com"}

{"error":"Password must be at least 8 characters"}
HTTP 400
```

### 4. Wrong password

```
POST /api/auth/login
{"password":"WrongPass123","email":"alice@example.com"}

HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8

{"error":"Invalid email or password"}
```

### 5. Login

```
POST /api/auth/login
{"password":"<SEED_PASSWORD>","email":"alice@example.com"}

{"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOi…","user":{"email":"alice@example.com","role":"user","createdAt":"2026-12-07T09:58:29.989Z","updatedAt":"2026-12-07T09:58:29.989Z","id":"6b1683451d5919abb00dac01"}}
HTTP 200
```

### 6. Current user

```
GET /api/me          Authorization: Bearer <alice's token>

{"email":"alice@example.com","role":"user","createdAt":"2026-12-07T09:58:29.989Z","updatedAt":"2026-12-07T09:58:29.989Z","id":"6b1683451d5919abb00dac01"}
HTTP 200
```

### 7. No token

```
GET /api/books

HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer

{"error":"Authentication required"}
```

### 8. Alice's books

```
GET /api/books       Authorization: Bearer <alice's token>

[{"title":"The Dispossessed","author":{"id":"6b1683451d5919abb00dac03","name":"Ursula K. Le Guin"},"owner":"6b1683451d5919abb00dac01","year":1974,"genre":"fiction","read":true,"rating":5,"tags":["utopia","classic"], …}, … 3 more books, all with owner 6b1683451d5919abb00dac01]
HTTP 200
```

### 9. Bob's books

```
GET /api/books       Authorization: Bearer <bob's token>

[{"title":"Foundation", … "owner":"6b1683451d5919abb00dac02", …}, … 4 more books, all with owner 6b1683451d5919abb00dac02]
HTTP 200
```

The two lists share no book, and both contain a book called "Foundation" because the uniqueness is per owner.

### 10. Alice asks for one of bob's books by id

```
GET /api/books/6b1683461d5919abb00dac0d     Authorization: Bearer <alice's token>

{"error":"Book not found"}
HTTP 404
```

The server answers 404 and not 403, so it does not even confirm that the id exists.

### 11. Alice creates a book and sends bob as the owner

```
POST /api/books      Authorization: Bearer <alice's token>
{"author":"6b1683451d5919abb00dac07","owner":"6b1683451d5919abb00dac02","year":2020,"genre":"fiction","read":false,"title":"Evidence Book"}

{"title":"Evidence Book","author":{"id":"6b1683451d5919abb00dac07","name":"Frank Herbert"},"owner":"6b1683451d5919abb00dac01", … ,"id":"6b16836a6ef220c1881169ef"}
HTTP 201
```

The `owner` in the body (`…dac02`, bob) was ignored. The stored owner is alice (`…dac01`).

### 12. Tampered token

One character in the middle of the signature of alice's valid token was changed.

```
GET /api/books       Authorization: Bearer <tampered token>

HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer

{"error":"Authentication required"}
```

The signature no longer matches the HMAC of header and payload, so `jwt.verify` throws `JsonWebTokenError: invalid signature` and the middleware answers 401. The response does not say why, so a caller learns nothing about the secret or the algorithm.

### 13. A regular user edits an author

```
PATCH /api/authors/6b1683451d5919abb00dac07     Authorization: Bearer <alice's token>
{"born":1929}

{"error":"You do not have permission to do this"}
HTTP 403
```

### 14. An admin edits the same author

```
PATCH /api/authors/6b1683451d5919abb00dac07     Authorization: Bearer <root's token>
{"born":1929}

{"name":"Frank Herbert","born":1929,"createdAt":"2026-12-07T09:58:29.996Z","updatedAt":"2026-12-07T09:59:06.326Z","id":"6b1683451d5919abb00dac07"}
HTTP 200
```

### 15. An admin deletes an author that books still use

```
DELETE /api/authors/6b1683451d5919abb00dac07    Authorization: Bearer <root's token>

{"error":"Author is used by books and cannot be deleted"}
HTTP 409
```

### 16. Statistics for alice

```
GET /api/stats       Authorization: Bearer <alice's token>

{"total":5,"read":2,"unread":3,"averageRating":4.5,"byGenre":[{"genre":"fiction","count":3},{"genre":"non-fiction","count":1},{"genre":"science","count":1}]}
HTTP 200
```

### 17. Statistics for bob

```
GET /api/stats       Authorization: Bearer <bob's token>

{"total":5,"read":2,"unread":3,"averageRating":4.5,"byGenre":[{"genre":"fiction","count":1},{"genre":"non-fiction","count":2},{"genre":"science","count":2}]}
HTTP 200
```

The totals happen to match, but the genre counts differ because each aggregation is filtered by the caller's `owner` first. Alice's total includes the extra "Evidence Book" from request 11.

### 18. Malformed id

```
GET /api/books/not-an-id     Authorization: Bearer <alice's token>

{"error":"id must be a valid ObjectId"}
HTTP 400
```

### 19. Expired token

The server was restarted with `JWT_EXPIRES_IN=2s`. Alice logged in, called `/api/me`, waited three seconds and called it again with the same token.

```
GET /api/me
{"email":"alice@example.com","role":"user", … ,"id":"6b1683451d5919abb00dac01"}
HTTP 200

(3 seconds later)

GET /api/me
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer

{"error":"Authentication required"}
```

`jwt.verify` throws `TokenExpiredError` (a subclass of `JsonWebTokenError`) and the same 401 path handles it. An expired token and a forged token look identical to the caller on purpose.

### 20. What is stored in MongoDB

```
> db.users.findOne({email:'alice@example.com'})
{
  _id: ObjectId('6b1683451d5919abb00dac01'),
  email: 'alice@example.com',
  passwordHash: '$2b$12$fZyTyCBiMOOEuctdzC8MI.v3Z.OfTzZBTymsIOwRLAm9L.S/nkAeS',
  role: 'user',
  createdAt: ISODate('2026-12-07T09:58:29.989Z'),
  updatedAt: ISODate('2026-12-07T09:58:29.989Z'),
  __v: 0
}

> db.books.findOne({title:'The Dispossessed'})
{
  _id: ObjectId('6b1683451d5919abb00dac08'),
  title: 'The Dispossessed',
  author: ObjectId('6b1683451d5919abb00dac03'),
  owner: ObjectId('6b1683451d5919abb00dac01'),
  year: 1974,
  genre: 'fiction',
  read: true,
  rating: 5,
  tags: [ 'utopia', 'classic' ],
  createdAt: ISODate('2026-12-07T09:58:30.001Z'),
  updatedAt: ISODate('2026-12-07T09:58:30.001Z'),
  __v: 0
}
```

The password is stored only as a bcrypt hash: `$2b` is the algorithm version, `12` is the cost factor, then the 22-character salt and the hash. The book stores the owner as an ObjectId reference to the user.

### 21. CORS preflight

A request with an `Authorization` header is not "simple", so the browser first sends an `OPTIONS` request without credentials:

```
OPTIONS /api/books
Origin: http://localhost:5173
Access-Control-Request-Method: GET
Access-Control-Request-Headers: authorization

HTTP/1.1 204 No Content
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin, Access-Control-Request-Headers
Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE
Access-Control-Allow-Headers: authorization
Access-Control-Expose-Headers: X-Total-Count
```

The same `OPTIONS` request, answered with 204, is visible in the browser's Network tab before the first authenticated `GET /api/books`.

## Reasoning questions and experiments

### 1. Why must `cors` run before `requireAuth`?

I built two tiny Express apps with the same protected route: one with `requireAuth` before `cors`, one with `cors` first, and sent the browser's preflight request to both.

| Order                       | Result                                                         |
| --------------------------- | -------------------------------------------------------------- |
| `requireAuth` before `cors` | HTTP 401, `Access-Control-Allow-Origin: (missing)`             |
| `cors` before `requireAuth` | HTTP 204, `Access-Control-Allow-Origin: http://localhost:5173` |

A preflight never carries the `Authorization` header, so authentication cannot succeed for it. If the auth middleware sees it first, the browser gets a 401 with no CORS headers and refuses to send the real request. The user then sees a generic CORS error in the console instead of an authentication problem. `cors` has to answer the preflight and add its headers to every response, including error responses, before anything can reject the request.

### 2. What does the bcrypt cost factor trade off?

Average time of one hash on my machine (3 runs each):

| Cost | Time per hash |
| ---- | ------------- |
| 10   | 50.6 ms       |
| 12   | 211.7 ms      |
| 14   | 731.7 ms      |

Each increase of 1 doubles the work (roughly 4x from 10 to 12 and 3.5x from 12 to 14 here). A higher cost makes every guess slower for an attacker who stole the hashes, but it also makes every login and every registration slower for real users and uses more CPU on the server, so a burst of login requests becomes easier to use for denial of service. I used 12: a login takes about 0.2 seconds, which is not noticeable for a person but makes a large offline guessing attack expensive. Cost 14 would add roughly half a second to each login for little extra benefit in this app.

### 3. Why can a client not give itself the admin role by editing the token?

I decoded alice's token, changed the role claim from `user` to `admin`, re-encoded the payload and kept the original signature.

```
original claims: {"sub":"6b1683451d5919abb00dac01","role":"user","iat":1796641627,"exp":1796645227}
jwt.decode(forged).role = admin
jwt.verify(forged): rejected (invalid signature)
PATCH /api/authors/:id with forged token: HTTP 401
PATCH /api/authors/:id with genuine user token: HTTP 403
```

`jwt.decode` only base64-decodes the payload and happily shows `admin`, because the payload is not encrypted, only signed. `jwt.verify` recomputes the HMAC with the secret and the signature no longer matches. The server never uses `jwt.decode` for decisions. Even a perfectly valid token would not be enough for admin work, because `requireRole` checks the role loaded from the database, as the last line shows: the real token of a regular user gets 403.

### 4. Why does login take the same time for unknown and known emails?

Average of 10 requests each:

| Case                        | Time     |
| --------------------------- | -------- |
| Unknown email               | 185.8 ms |
| Known email, wrong password | 184.0 ms |

If the server returned immediately when the email does not exist, an attacker could tell registered emails from unregistered ones by measuring the response time (bcrypt takes about 200 ms, a missed lookup takes about 1 ms). The login route therefore always runs one `bcrypt.compare`, against a dummy hash created at startup when there is no user. Both cases then also return the same message and status, so neither the body nor the timing reveals whether the account exists.

### 5. What does "sign out" do with JWTs?

The client deletes the session from `localStorage` and `ProtectedRoute` sends the user to the login page. The server keeps no session, so it does not know about the logout:

```
GET /api/me with the old token: HTTP 200
```

A copy of the token (for example one that was stolen before the logout) keeps working until `exp`. That is the cost of stateless tokens. The mitigation I use is a short lifetime (1 hour by default). Real systems add a server-side denylist of revoked token ids, or short-lived access tokens combined with refresh tokens that can be revoked; I did not build those here.

### 6. Why does the API answer 404 and not 403 for another user's book?

A 403 would confirm that a book with that id exists and only the permission is missing. With 404 the answer is the same for "does not exist" and "belongs to someone else", so ids cannot be probed. The ownership check is part of the query itself (`findOne({ _id, owner })`), so there is no code path that loads someone else's book and forgets to compare.

### 7. Why is the role read from the database and not from the token?

The token proves who the user is (`sub`); the database says what the user may do right now. If the role in the token were trusted, a user demoted from admin would keep admin rights until the token expires. The price is one extra `findById` per request, which also means a deleted user is rejected immediately.

## Self-study notes

- **bcrypt's 72-byte limit.** bcrypt only uses the first 72 bytes of the password. Longer passwords are silently truncated, so two different long passwords with the same first 72 bytes would be equal. Characters like `ç` or emoji use several bytes, so I measure `Buffer.byteLength(password, "utf8")` and not `.length`.
- **Timing attacks.** See experiment 4. The goal is that the work done by the server does not depend on a secret fact (whether the email exists).
- **Cryptographically secure secrets.** A guessable `JWT_SECRET` lets anyone sign valid tokens, so it has to come from a cryptographic random generator (`crypto.randomBytes`), not be a word. The server checks the length at startup and exits with a message when the secret is missing or shorter than 32 characters.
- **`jwt.verify` errors.** `TokenExpiredError` (past `exp`), `JsonWebTokenError` (bad signature, malformed token, wrong algorithm) and `NotBeforeError` (before `nbf`) are all treated as 401. Any other error is a server problem and goes to the error handler as a 500.
- **`WWW-Authenticate`.** A 401 response is expected to say which authentication scheme the server wants. Every 401 here sends `WWW-Authenticate: Bearer`.
- **Expired token testing.** Waiting an hour is not practical, so I restarted the server with `JWT_EXPIRES_IN=2s` (see request 19).
- **Refresh tokens (explanation only).** A short-lived access token is sent with every request; a long-lived refresh token is kept more carefully and used only to get a new access token. The server can store and revoke refresh tokens, so logout and theft are manageable without making every request hit a session store. I did not implement them, as the assignment asks only for an explanation.
- **Token storage in the browser.** `localStorage` is easy to use but readable by any script that runs on the page, so an XSS bug would leak the token. An `httpOnly` cookie avoids that but brings CSRF concerns and cookie settings for cross-origin development. I kept `localStorage` because the brief asks for a token in the client session.

## Challenges

- **Two MongoDB instances.** The Windows MongoDB service was still running on `127.0.0.1:27017` and answered before the Docker container. My seed data and all requests went to the Windows database, and `mongosh` inside the container showed `null` for a user the API could clearly log in. `netstat -ano` showed the service's process id on that port. After stopping the service and setting it to manual start, I seeded again and re-ran every request against the Docker database.
- **Server not restarted.** A change to `server.js` did nothing in the browser until the running Node process was stopped and started again. A leftover server from the expired-token test (2-second lifetime) also kept answering on port 3000 and produced 401 errors a few seconds after login. Stopping all Node processes and starting one server fixed both.
- **Shared request helper.** After adding auth I replaced the shared request helper, and the books page crashed because the existing `fetchBooks` expected `{ data, headers }` from `send`, and aborted requests have to keep their `AbortError` name for the page's cleanup logic. I changed `send` to return both and to rethrow aborts unchanged.
- **Moving data and indexes.** The books collection already had a unique index on `author + title` from the previous assignment. With per-user books it had to become `owner + author + title`, so the old index had to be dropped (`syncIndexes` in `seed.js` keeps indexes aligned afterwards).
- **Linter and Node globals.** The editor linter used the client's browser-oriented config for server files and flagged `process` and `Buffer`. Importing them from `node:process` and `node:buffer` fixed it without special configuration.
