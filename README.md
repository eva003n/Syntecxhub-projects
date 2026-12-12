# Syntecxhub Projects

A REST API built with Express 5 and MongoDB. One server hosts several small backend projects that share the same authentication, validation and error handling:

- **Auth**: sign up and sign in with a username or email, using JWT bearer tokens
- **Users**: self-service profiles, plus admin-only user management
- **Products**: a catalogue with filtering and pagination
- **Notes**: private notes per user, with tags, search, archiving and a trash

## Tech stack

| Purpose | Library |
| --- | --- |
| HTTP server | Express 5 |
| Database | MongoDB with Mongoose 9 |
| Authentication | jsonwebtoken, bcryptjs |
| Validation | Zod 4 |
| Logging | Pino |
| Configuration | dotenv |
| Development | nodemon |

## Getting started

You need Node.js 24.22.2 or later, pnpm 12, and a MongoDB database (local or hosted).

1. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/eva003n/Syntecxhub-projects.git
   cd Syntecxhub-projects
   pnpm install
   ```

2. Copy the example environment file and fill in the values [described below](#environment-variables):

   ```bash
   cp .env.example .env
   ```

3. Start the development server, which restarts when files change:

   ```bash
   pnpm dev
   ```

   To run without nodemon, use `node src/server.js`.

The server is ready when it logs `Database connected`. If the connection fails, the error is logged but the server keeps running, and requests that need the database will fail.

### Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | MongoDB connection string, e.g. `mongodb://localhost:27017/syntecxhub` |
| `JWT_SECRET` | Yes | Secret used to sign tokens. The server won't start without it |
| `JWT_EXPIRES_IN` | No | Token lifetime. Defaults to `1h` |
| `PORT` | No | Port to listen on. Defaults to `3000` |
| `BASE_URL` | No | Host without the port, e.g. `http://localhost`. Only used in the startup message |
| `NODE_ENV` | No | Selects an extra file to load: `.env.<NODE_ENV>`, e.g. `.env.development` |

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Values in `.env.<NODE_ENV>` override those in `.env`, so use `.env` for shared defaults. Variables already set in the shell or by the host override both files.

### Creating the first admin

Sign-up always creates accounts with the `user` role, and only an admin can change roles. To create the first admin, sign up normally and then update the role in `mongosh`:

```js
db.users.updateOne({ email: "jane@example.com" }, { $set: { role: "admin" } })
```

## API reference

All paths are relative to `/api/v1`. Request bodies are JSON.

Protected routes need the token returned by sign-up or sign-in:

```
Authorization: Bearer <token>
```

### Auth

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/auth/sign-up` | Public | Create an account and return a token |
| POST | `/auth/sign-in` | Public | Return a token |
| GET | `/auth/me` | Signed in | Get the current user |

- **Sign up** takes `username` (3–30 letters, numbers or underscores), `email` and `password` (8–72 characters).
- **Sign in** takes `identifier` (email or username) and `password`.

```bash
curl -X POST http://localhost:3000/api/v1/auth/sign-up \
  -H "Content-Type: application/json" \
  -d '{"username":"jane_doe","email":"jane@example.com","password":"a-strong-password"}'
```

```json
{
  "data": {
    "username": "jane_doe",
    "email": "jane@example.com",
    "role": "user",
    "isActive": true,
    "createdAt": "2026-01-01T12:00:00.000Z",
    "updatedAt": "2026-01-01T12:00:00.000Z",
    "id": "665f1c2e8b3e4a0012345678"
  },
  "token": "<jwt>"
}
```

### Users

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/users/me` | Signed in | Get your profile |
| GET | `/users/me/notes` | Signed in | Get your profile with all your notes, except trashed ones |
| PATCH | `/users/me` | Signed in | Update your profile |
| GET | `/users` | Admin | List all users |
| POST | `/users` | Admin | Create a user |
| GET | `/users/:id` | Admin | Get a user. Add `?include=notes` to include their notes |
| PUT | `/users/:id` | Admin | Replace a user |
| PATCH | `/users/:id` | Admin | Update some of a user's fields |
| DELETE | `/users/:id` | Admin | Permanently delete a user and all their notes |

- **Your own profile:** you can change `username`, `email`, `phoneNumber` and `profilePicture`. Any other field is rejected.
- **Admin fields:** admins can also set `role` and `isActive`. Creating a user requires `username`, `email` and `password`.
- **PUT resets defaults:** leaving out `role` or `isActive` sets them to `user` and `true`. Use PATCH to leave them unchanged.
- **Disabled accounts:** users with `isActive: false` can't sign in, and their existing tokens stop working.
- **Passwords:** no endpoint currently changes an existing password.

### Products

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/products` | Public | List products, newest first |
| GET | `/products/:id` | Public | Get a product |
| POST | `/products` | Admin | Create a product |
| PUT | `/products/:id` | Admin | Update a product, sending all required fields |
| PATCH | `/products/:id` | Admin | Update some fields |
| DELETE | `/products/:id` | Admin | Permanently delete a product |

**Fields:** `name`, `price` (a number, 0 or more) and `category` are required. `description` is optional. Categories are stored in lowercase.

**Query parameters for the list:**

| Parameter | Description |
| --- | --- |
| `category` | Exact category, case-insensitive |
| `minPrice`, `maxPrice` | Inclusive price range |
| `page`, `limit` | See [Pagination](#pagination) |

```bash
curl "http://localhost:3000/api/v1/products?category=books&maxPrice=50&page=1&limit=5"
```

### Notes

Every notes route requires sign-in and only reaches your own notes. Another user's note returns `404`, as if it didn't exist.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/notes` | List your notes, most recently updated first |
| POST | `/notes` | Create a note |
| GET | `/notes/:id` | Get a note with its owner's details |
| PUT | `/notes/:id` | Update a note, sending all required fields |
| PATCH | `/notes/:id` | Update some fields |
| PATCH | `/notes/:id/archive` | Archive a note |
| PATCH | `/notes/:id/unarchive` | Unarchive a note |
| DELETE | `/notes/:id` | Move a note to the trash |
| GET | `/notes/trash` | List trashed notes |
| POST | `/notes/:id/restore` | Restore a note from the trash |
| DELETE | `/notes/:id/permanent` | Permanently delete a note that is already in the trash |

**Fields:** `title` is required (up to 200 characters). `content` and `tags` (up to 20, stored in lowercase) are optional.

**Query parameters for `GET /notes`:**

| Parameter | Description |
| --- | --- |
| `archived` | `false` (default) for active notes, `true` for archived notes, `all` for both |
| `tag` | Only notes with this tag |
| `q` | Case-insensitive text search in the title and content |
| `page`, `limit` | See [Pagination](#pagination). Also supported by `/notes/trash` |

```bash
curl -X POST http://localhost:3000/api/v1/notes \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"title":"Shopping","content":"Milk and eggs","tags":["home"]}'
```

> For both products and notes, optional fields left out of a PUT request keep their current value.

### Responses

Successful responses put the result in `data`. Deletes return `204` with no body.

#### Pagination

`GET /products`, `GET /notes` and `GET /notes/trash` accept `page` (default 1) and `limit` (default 10, maximum 100), and return:

```json
{
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 0,
    "totalPages": 0,
    "hasNextPage": false,
    "hasPrevPage": false
  }
}
```

#### Errors

Errors have an `error` message. Validation errors also list the fields at fault:

```json
{
  "error": "Validation failed",
  "details": [{ "field": "id", "message": "Invalid id" }]
}
```

| Status | Meaning |
| --- | --- |
| 400 | Invalid JSON or failed validation |
| 401 | Missing, invalid or expired token, or wrong credentials |
| 403 | Admin role required, or the account is disabled |
| 404 | Record not found. Unknown routes return `{"message": "Resource not found"}` |
| 409 | Email or username already in use |
| 500 | Unexpected server error |

## Project structure

```
src/
├── server.js       Starts the HTTP server and connects to the database
├── app.js          Express app: middleware and route registration
├── config/         Environment variables and database connection
├── routes/         Endpoints, with their auth and validation
├── controllers/    Request handlers
├── models/         Mongoose models: User, Product, Note
├── middleware/     Authentication, validation, error and 404 handlers
├── lib/            Zod schemas and the logger
└── utils/          Async handler wrapper and ApiError class
```

A request passes through route → `requireAuth` (if protected) → `validate(schema)` → controller. `validate` combines the body, URL parameters and query string, and puts the checked result in `req.validated`. Errors thrown along the way are formatted by the error middleware.

To add a resource, create its model, Zod schemas, controller and route file, then register the router in `src/app.js`.

## Tests

There are no automated tests yet; `pnpm test` is a placeholder that exits with an error.
