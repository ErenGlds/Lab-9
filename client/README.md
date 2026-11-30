# Assignment 10 - Reading List with MongoDB

The Reading List application from Assignment 9, now storing its data in MongoDB with Mongoose. It has two collections (authors and books), a Docker Compose file for the local database, a React client, and a REST API built with Node.js and Express 5. MongoDB runs locally in Docker (not Atlas).

## Install and run

Requirements: Node.js (LTS), npm, Git and Docker Desktop. Port `27017` must be free (stop any other MongoDB installed on the machine first).

### 1. Database

```bash
docker compose up -d
docker compose ps
```

This starts MongoDB 8 in a container named `readinglist-mongo`. The port is published only on `127.0.0.1:27017`, and the data is kept in the named volume `mongo-data`.

### 2. Server

```bash
cd server
npm install
cp .env.example .env
npm run seed
npm run dev
```

On Windows PowerShell use `Copy-Item .env.example .env`. `npm run seed` empties both collections and inserts 5 authors and 8 books, so it can be run as many times as needed. Use `npm start` for a normal run. The server listens on `http://localhost:3000`, and it connects to MongoDB before it starts listening.

| Variable        | Default                                 | Meaning                           |
| --------------- | --------------------------------------- | --------------------------------- |
| `PORT`          | `3000`                                  | Port of the server                |
| `CLIENT_ORIGIN` | `http://localhost:5173`                 | The single origin allowed by CORS |
| `MONGODB_URI`   | `mongodb://127.0.0.1:27017/readinglist` | Connection string of the database |

### 3. Client

```bash
cd client
npm install
cp .env.example .env
npm run dev
```

The client runs on `http://localhost:5173`.

| Variable       | Example                 | Meaning             |
| -------------- | ----------------------- | ------------------- |
| `VITE_API_URL` | `http://localhost:3000` | Base URL of the API |

## File organization

```
/
 ├─ compose.yaml          MongoDB service and named volume
 ├─ server/
 │   ├─ models/
 │   │   ├─ shared.js     toJSON transform (id instead of _id) and year check
 │   │   ├─ Author.js     Author schema with unique name
 │   │   └─ Book.js       Book schema, embedded tags, unique index with collation
 │   ├─ server.js         routes, error translation, fallbacks, connect-then-listen
 │   ├─ seed.js           idempotent seed script
 │   ├─ .env.example
 │   └─ package.json
 ├─ client/
 │   ├─ src/
 │   │   ├─ api/          request.js (shared helper), books.js, authors.js
 │   │   ├─ components/   Filters, BookList, BookForm, AuthorsPanel, StatsPanel, Pagination, ErrorMessage
 │   │   ├─ constants.js
 │   │   ├─ App.jsx
 │   │   └─ main.jsx
 │   ├─ .env.example
 │   └─ package.json
 ├─ .gitignore            node_modules/, .env, dist/
 └─ README.md
```

## API overview

| Method and path                              | Success                  | Errors                                 |
| -------------------------------------------- | ------------------------ | -------------------------------------- |
| `GET /api/authors`, `GET /api/authors/:id`   | 200                      | 400, 404                               |
| `POST /api/authors`                          | 201 with `Location`      | 400, 409                               |
| `PATCH /api/authors/:id`                     | 200                      | 400, 404, 409                          |
| `DELETE /api/authors/:id`                    | 204                      | 400, 404, 409 (author still has books) |
| `GET /api/books`                             | 200 with `X-Total-Count` | 400                                    |
| `GET /api/books/:id`                         | 200                      | 400, 404                               |
| `POST /api/books`                            | 201 with `Location`      | 400, 409                               |
| `PUT /api/books/:id`, `PATCH /api/books/:id` | 200                      | 400, 404, 409                          |
| `DELETE /api/books/:id`                      | 204                      | 400, 404                               |
| `GET /api/stats`                             | 200                      | none                                   |

`GET /api/books` accepts `genre`, `read`, `author`, `tag`, `q`, `sort` (`title`, `year`, `rating`, `createdAt`), `order`, `limit` and `page`. A wrong or repeated parameter is a `400`.

### Books without a rating when sorting by `rating`

Books without a rating are stored with `rating: null`. MongoDB orders `null` before every number, so with `sort=rating&order=asc` the unrated books come first, and with `order=desc` they come last (request 16 below shows the ascending case: four unrated books, then the rated ones). Books with the same value are ordered by `_id`, so the order is stable between pages.

## Testing evidence

All requests use `curl --include`, so each block shows the status line, the headers and the body. The data was first reset with `npm run seed`. Requests 4 and 5 add one author and one book, and request 17 deletes the book again, which is why the statistics in requests 1 and 14 differ.

### 1. GET /api/stats (before changes)

```
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 111
ETag: W/"6f-qOBGZs4oPVflw1NLzayUUsr3aCY"
Date: Mon, 30 Nov 2026 14:22:10 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":8,"read":5,"unread":3,"averageRating":4.5,"byGenre":{"fantasy":2,"fiction":2,"history":2,"science":2}}
```

### 2. GET /api/books with genre, sort, order and limit (200, X-Total-Count)

```
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
X-Total-Count: 2
Content-Type: application/json; charset=utf-8
Content-Length: 286
ETag: W/"11e-ifwZca/SBkCoewcpXfcqgRsNinA"
Date: Mon, 30 Nov 2026 14:22:10 GMT
Connection: keep-alive
Keep-Alive: timeout=5

[{"title":"The Fellowship of the Ring","author":{"id":"6b0d83dd507bf8ed7cbdf57b","name":"J.R.R. Tolkien"},"year":1954,"genre":"fantasy","read":true,"rating":5,"tags":["epic"],"createdAt":"2026-11-30T14:10:37.289Z","updatedAt":"2026-11-30T14:10:37.289Z","id":"6b0d83dd507bf8ed7cbdf581"}]
```

### 3. GET /api/books/:id (200, populated author)

```
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 283
ETag: W/"11b-uYwPfScD1hUdT5Oc5qLxxcqFvsY"
Date: Mon, 30 Nov 2026 14:22:10 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"title":"The Hobbit","author":{"id":"6b0d83dd507bf8ed7cbdf57b","name":"J.R.R. Tolkien"},"year":1937,"genre":"fantasy","read":true,"rating":5,"tags":["adventure","classic"],"createdAt":"2026-11-30T14:10:37.288Z","updatedAt":"2026-11-30T14:10:37.288Z","id":"6b0d83dd507bf8ed7cbdf580"}
```

### 4. POST /api/authors (201)

```
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/authors/6b0d869221963ca410bfe606
Content-Type: application/json; charset=utf-8
Content-Length: 146
ETag: W/"92-bnKqCII4mLErCVCLmwJr2MMObws"
Date: Mon, 30 Nov 2026 14:22:10 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"name":"Frank Herbert","born":1920,"createdAt":"2026-11-30T14:22:10.676Z","updatedAt":"2026-11-30T14:22:10.676Z","id":"6b0d869221963ca410bfe606"}
```

### 5. POST /api/books (201, Location header)

```
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/books/6b0d869221963ca410bfe607
Content-Type: application/json; charset=utf-8
Content-Length: 277
ETag: W/"115-72glG8LEx23fCGyevctF8Rhzk8w"
Date: Mon, 30 Nov 2026 14:22:10 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"title":"Dune","author":{"id":"6b0d869221963ca410bfe606","name":"Frank Herbert"},"year":1965,"genre":"fiction","read":false,"rating":null,"tags":["sci-fi","classic"],"createdAt":"2026-11-30T14:22:10.778Z","updatedAt":"2026-11-30T14:22:10.778Z","id":"6b0d869221963ca410bfe607"}
```

### 6. POST /api/books with an invalid body (400 with details)

```
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 200
ETag: W/"c8-F42ExJ013APWA0Lni8x8nRCriLE"
Date: Mon, 30 Nov 2026 14:22:10 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["title is required","year must be an integer between 1000 and the current year","genre must be one of: fiction, non-fiction, science, history, fantasy, other"]}
```

### 7. POST /api/books with a rating for a book that is not read (400)

```
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 84
ETag: W/"54-RtLFNsYU7OR5GYvq+rBzhJIgbqs"
Date: Mon, 30 Nov 2026 14:22:10 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["rating is only allowed when read is true"]}
```

### 8. GET /api/books/abc (400 malformed id)

```
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 39
ETag: W/"27-SHUYEHc5ce2PyPGerjZ9lFeqHN0"
Date: Mon, 30 Nov 2026 14:22:10 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"id must be a valid ObjectId"}
```

### 9. GET /api/books/000000000000000000000000 (404 well-formed id that matches nothing)

```
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 26
ETag: W/"1a-9K7Ys+5Z9m3qczPTmMk82VGBL7g"
Date: Mon, 30 Nov 2026 14:22:10 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book not found"}
```

### 10. POST /api/books with an author id that does not exist (400)

```
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 56
ETag: W/"38-CvfptQgkNiqkCGZsH+B1eAM2hIo"
Date: Mon, 30 Nov 2026 14:22:11 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"author does not exist: no author has this id"}
```

### 11. POST /api/books with the same title in other letter case (409 duplicate)

```
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 60
ETag: W/"3c-YJy0XpDp5agPe/8cl8QkvyagI8A"
Date: Mon, 30 Nov 2026 14:22:11 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"A book with this title and author already exists"}
```

### 12. DELETE /api/authors/:id for an author who still has books (409)

```
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 76
ETag: W/"4c-1o2rvSsrqD74K/N/FWg2K4bAyvQ"
Date: Mon, 30 Nov 2026 14:22:11 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Cannot delete \"J.R.R. Tolkien\": the author still has 2 book(s)"}
```

### 13. PATCH /api/books/:id (200)

```
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 273
ETag: W/"111-N/H2WSSpGvFcvpcPl15IKIXuCBE"
Date: Mon, 30 Nov 2026 14:22:11 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"title":"Dune","author":{"id":"6b0d869221963ca410bfe606","name":"Frank Herbert"},"year":1965,"genre":"fiction","read":true,"rating":5,"tags":["sci-fi","classic"],"createdAt":"2026-11-30T14:22:10.778Z","updatedAt":"2026-11-30T14:22:11.134Z","id":"6b0d869221963ca410bfe607"}
```

### 14. GET /api/stats (after the change)

```
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 111
ETag: W/"6f-nNfch/a44hJxqa9wOR9s318DndA"
Date: Mon, 30 Nov 2026 14:22:11 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":9,"read":6,"unread":3,"averageRating":4.6,"byGenre":{"fantasy":2,"fiction":3,"history":2,"science":2}}
```

### 15. GET /api/books?genre=fiction&genre=history (400 repeated parameter)

```
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 58
ETag: W/"3a-6mT0mDMdSpAfOdjXJoHaV9ooo4w"
Date: Mon, 30 Nov 2026 14:22:11 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Query parameter \"genre\" must not be repeated"}
```

### 16. GET /api/books?sort=rating&order=asc (books without a rating)

```
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
X-Total-Count: 9
Content-Type: application/json; charset=utf-8
Content-Length: 2466
ETag: W/"9a2-pGaK4H54IaRbd4MLajoowhRao3I"
Date: Mon, 30 Nov 2026 14:22:11 GMT
Connection: keep-alive
Keep-Alive: timeout=5

[{"title":"Animal Farm","author":{"id":"6b0d83dd507bf8ed7cbdf57c","name":"George Orwell"},"year":1945,"genre":"fiction","read":false,"rating":null,"tags":[],"createdAt":"2026-11-30T14:10:37.289Z","updatedAt":"2026-11-30T14:10:37.289Z","id":"6b0d83dd507bf8ed7cbdf583"},{"title":"Cosmos","author":{"id":"6b0d83dd507bf8ed7cbdf57e","name":"Carl Sagan"},"year":1980,"genre":"science","read":true,"rating":null,"tags":[],"createdAt":"2026-11-30T14:10:37.289Z","updatedAt":"2026-11-30T14:10:37.289Z","id":"6b0d83dd507bf8ed7cbdf585"},{"title":"Sapiens","author":{"id":"6b0d83dd507bf8ed7cbdf57f","name":"Yuval Noah Harari"},"year":2011,"genre":"history","read":false,"rating":null,"tags":[],"createdAt":"2026-11-30T14:10:37.289Z","updatedAt":"2026-11-30T14:10:37.289Z","id":"6b0d83dd507bf8ed7cbdf586"},{"title":"Homo Deus","author":{"id":"6b0d83dd507bf8ed7cbdf57f","name":"Yuval Noah Harari"},"year":2015,"genre":"history","read":false,"rating":null,"tags":["future"],"createdAt":"2026-11-30T14:10:37.289Z","updatedAt":"2026-11-30T14:10:37.289Z","id":"6b0d83dd507bf8ed7cbdf587"},{"title":"1984","author":{"id":"6b0d83dd507bf8ed7cbdf57c","name":"George Orwell"},"year":1949,"genre":"fiction","read":true,"rating":4,"tags":["dystopia","classic"],"createdAt":"2026-11-30T14:10:37.289Z","updatedAt":"2026-11-30T14:10:37.289Z","id":"6b0d83dd507bf8ed7cbdf582"},{"title":"A Brief History of Time","author":{"id":"6b0d83dd507bf8ed7cbdf57d","name":"Stephen Hawking"},"year":1988,"genre":"science","read":true,"rating":4,"tags":[],"createdAt":"2026-11-30T14:10:37.289Z","updatedAt":"2026-11-30T14:10:37.289Z","id":"6b0d83dd507bf8ed7cbdf584"},{"title":"The Hobbit","author":{"id":"6b0d83dd507bf8ed7cbdf57b","name":"J.R.R. Tolkien"},"year":1937,"genre":"fantasy","read":true,"rating":5,"tags":["adventure","classic"],"createdAt":"2026-11-30T14:10:37.288Z","updatedAt":"2026-11-30T14:10:37.288Z","id":"6b0d83dd507bf8ed7cbdf580"},{"title":"The Fellowship of the Ring","author":{"id":"6b0d83dd507bf8ed7cbdf57b","name":"J.R.R. Tolkien"},"year":1954,"genre":"fantasy","read":true,"rating":5,"tags":["epic"],"createdAt":"2026-11-30T14:10:37.289Z","updatedAt":"2026-11-30T14:10:37.289Z","id":"6b0d83dd507bf8ed7cbdf581"},{"title":"Dune","author":{"id":"6b0d869221963ca410bfe606","name":"Frank Herbert"},"year":1965,"genre":"fiction","read":true,"rating":5,"tags":["sci-fi","classic"],"createdAt":"2026-11-30T14:22:10.778Z","updatedAt":"2026-11-30T14:22:11.134Z","id":"6b0d869221963ca410bfe607"}]
```

### 17. DELETE /api/books/:id (204)

```
HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Date: Mon, 30 Nov 2026 14:22:11 GMT
Connection: keep-alive
Keep-Alive: timeout=5

```

### 18. DELETE /api/books/:id again (404)

```
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 26
ETag: W/"1a-9K7Ys+5Z9m3qczPTmMk82VGBL7g"
Date: Mon, 30 Nov 2026 14:22:11 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book not found"}
```

### mongosh: db.books.findOne()

```
{
  _id: ObjectId('6b0d83dd507bf8ed7cbdf580'),
  title: 'The Hobbit',
  author: ObjectId('6b0d83dd507bf8ed7cbdf57b'),
  year: 1937,
  genre: 'fantasy',
  read: true,
  rating: 5,
  tags: [
    'adventure',
    'classic'
  ],
  __v: 0,
  createdAt: ISODate('2026-11-30T14:10:37.288Z'),
  updatedAt: ISODate('2026-11-30T14:10:37.288Z')
}
```

### mongosh: db.authors.findOne()

```
{
  _id: ObjectId('6b0d83dd507bf8ed7cbdf57b'),
  name: 'J.R.R. Tolkien',
  born: 1892,
  __v: 0,
  createdAt: ISODate('2026-11-30T14:10:37.282Z'),
  updatedAt: ISODate('2026-11-30T14:10:37.282Z')
}
```

### mongosh: db.books.getIndexes()

```
[
  {
    v: 2,
    key: {
      _id: 1
    },
    name: '_id_'
  },
  {
    v: 2,
    key: {
      author: 1,
      title: 1
    },
    name: 'author_1_title_1',
    unique: true,
    collation: {
      locale: 'en',
      caseLevel: false,
      caseFirst: 'off',
      strength: 2,
      numericOrdering: false,
      alternate: 'non-ignorable',
      maxVariable: 'punct',
      normalization: false,
      backwards: false,
      version: '57.1'
    }
  }
]
```

### What the `mongosh` output shows

- **`db.books.findOne()`:** the `author` field is only an `ObjectId`, a reference to a document of the `authors` collection, and not the author's name. The `tags` array is stored inside the book document itself (embedded).
- **`db.authors.findOne()`:** an author is a small document with `name`, `born`, and the `createdAt` and `updatedAt` timestamps created by Mongoose.
- **`db.books.getIndexes()`:** besides the default `_id_` index there is `author_1_title_1`. It is a compound index on `author` and `title` with `unique: true` and a `collation` with `strength: 2`, which makes the comparison of titles case-insensitive. This index is what rejects duplicate books (request 11).
