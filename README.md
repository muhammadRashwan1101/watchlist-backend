# 🎬 The Watchlist — Database Layer

> MongoDB · Mongoose · Node.js / Express  
> Database backend for *The Watchlist — Curated Chaos*

---

## Project Structure

```
watchlist-db/
├── config/
│   └── db.js               ← MongoDB connection
├── middleware/
│   └── auth.js             ← JWT protect, adminOnly, optionalAuth
├── models/
│   ├── User.js             ← Users & the admin/curator
│   ├── Movie.js            ← The 9 curated titles
│   └── Review.js           ← Reviews + embedded admin replies
├── routes/
│   ├── auth.js             ← Register, login, profile
│   ├── movies.js           ← Movie list, stats
│   └── reviews.js          ← Reviews + threaded admin replies
├── seed/
│   └── seed.js             ← Creates admin + all 9 movies
├── .env.example
├── package.json
└── server.js               ← Express entry point
```

---

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
MONGODB_URI=mongodb://localhost:27017/watchlist
JWT_SECRET=your_super_secret_key_here
JWT_EXPIRES_IN=7d
PORT=3001
```

For MongoDB Atlas use your connection string:
```
MONGODB_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/watchlist
```

### 3. Seed the database

```bash
node seed/seed.js
```

This creates:
- ✅ The **admin/curator** account
- ✅ All **9 curated movies**

### 4. Start the server

```bash
# Development (with auto-reload)
npm run dev

# Production
npm start
```

---

## Data Models

### Thread Structure

```
Movie
└── Review  (User → Movie)
      ├── likes[]          (User _ids who liked it)
      └── adminReply       (Embedded — Curator's response)
            ├── author     (Admin User _id)
            ├── body
            └── editedAt
```

### User Schema

| Field         | Type     | Notes                                  |
|---------------|----------|----------------------------------------|
| `username`    | String   | Unique, shown on reviews               |
| `email`       | String   | Unique, never exposed in review output |
| `password`    | String   | Bcrypt hashed, select: false           |
| `role`        | String   | `'user'` or `'admin'`                  |
| `bio`         | String   | Optional blurb, max 200 chars          |
| `reviewCount` | Number   | Denormalised for speed                 |

Admin is **only created via the seed script** — the register API always forces `role: 'user'`.

### Movie Schema

| Field              | Type   | Notes                                        |
|--------------------|--------|----------------------------------------------|
| `slug`             | String | URL-safe ID matching the frontend tab (`oldboy`, `severance`…) |
| `title`            | String |                                              |
| `type`             | String | `'show'` or `'movie'`                        |
| `year`             | Number |                                              |
| `genre`            | String |                                              |
| `platform`         | String | e.g. `'Apple TV+'`, `'Netflix'`              |
| `director`         | String |                                              |
| `vibeDescription`  | String | The curator's one-liner                      |
| `imdbUrl`          | String |                                              |
| `letterboxdUrl`    | String |                                              |
| `trailerId`        | String | YouTube video ID                             |
| `previewId`        | String | YouTube preview ID                           |
| `ratingStats`      | Object | `{ average, count, distribution{1..5} }`    |

`ratingStats` is **auto-updated** every time a review is saved or deleted via Mongoose post-save hooks.

### Review Schema

| Field          | Type       | Notes                                     |
|----------------|------------|-------------------------------------------|
| `movie`        | ObjectId   | Ref: Movie                                |
| `author`       | ObjectId   | Ref: User                                 |
| `rating`       | Number     | 1–5                                       |
| `body`         | String     | Max 800 chars                             |
| `likes`        | ObjectId[] | Array of User _ids                        |
| `postedAsAdmin`| Boolean    | True if admin posted it                   |
| `isDeleted`    | Boolean    | Soft-delete flag                          |
| `adminReply`   | Object     | Embedded sub-document (null if no reply)  |

**Unique index:** `{ movie, author }` — one review per user per movie.

### Admin Reply (embedded in Review)

| Field      | Type     | Notes                         |
|------------|----------|-------------------------------|
| `author`   | ObjectId | Ref: User (the admin)         |
| `body`     | String   | Max 800 chars                 |
| `editedAt` | Date     | Set when curator edits        |
| `createdAt`| Date     | Auto via timestamps           |

---

## API Reference

All routes are prefixed with `/api`.

### Auth

| Method | Route            | Auth     | Description                      |
|--------|------------------|----------|----------------------------------|
| POST   | `/auth/register` | Public   | Create user account              |
| POST   | `/auth/login`    | Public   | Login, get JWT                   |
| GET    | `/auth/me`       | 🔒 User  | Get own profile                  |
| PATCH  | `/auth/me`       | 🔒 User  | Update username / bio            |

**Register body:**
```json
{ "username": "Rustam", "email": "r@example.com", "password": "secret123" }
```

**Login response:**
```json
{
  "success": true,
  "token": "eyJhbGci...",
  "user": { "_id": "...", "username": "Rustam", "role": "user" }
}
```

Pass the token as: `Authorization: Bearer <token>`

---

### Movies

| Method | Route                     | Auth       | Description                |
|--------|---------------------------|------------|----------------------------|
| GET    | `/movies`                 | Public     | All 9 titles + stats       |
| GET    | `/movies/:slug`           | Public     | Single title               |
| GET    | `/movies/:slug/stats`     | Public     | Rating distribution        |
| POST   | `/movies`                 | 🔒 Admin   | Add new title              |
| PATCH  | `/movies/:slug`           | 🔒 Admin   | Update title metadata      |

---

### Reviews + Thread

| Method | Route                                   | Auth       | Description                   |
|--------|-----------------------------------------|------------|-------------------------------|
| GET    | `/reviews/:movieSlug`                   | Optional   | All reviews for a movie        |
| POST   | `/reviews/:movieSlug`                   | 🔒 User   | Post a new review              |
| GET    | `/reviews/:movieSlug/:reviewId`         | Optional   | Single review + reply thread   |
| PATCH  | `/reviews/:movieSlug/:reviewId`         | 🔒 User   | Edit own review (admin: any)   |
| DELETE | `/reviews/:movieSlug/:reviewId`         | 🔒 User   | Soft-delete (admin: any)       |
| POST   | `/reviews/:movieSlug/:reviewId/like`    | 🔒 User   | Toggle like/unlike             |
| POST   | `/reviews/:movieSlug/:reviewId/reply`   | 🔒 Admin  | **Curator posts reply**        |
| PATCH  | `/reviews/:movieSlug/:reviewId/reply`   | 🔒 Admin  | **Curator edits reply**        |
| DELETE | `/reviews/:movieSlug/:reviewId/reply`   | 🔒 Admin  | **Curator removes reply**      |

**Example: post a review**
```bash
POST /api/reviews/oldboy
Authorization: Bearer <token>
Content-Type: application/json

{ "rating": 5, "body": "I was not prepared. Nobody is ever prepared." }
```

**Example: curator posts a reply**
```bash
POST /api/reviews/oldboy/<reviewId>/reply
Authorization: Bearer <admin-token>

{ "body": "Told you. I warned you. The emoji was right there." }
```

**Example thread response shape:**
```json
{
  "success": true,
  "review": {
    "_id": "...",
    "author": { "username": "Rustam", "role": "user" },
    "rating": 5,
    "body": "I was not prepared. Nobody is ever prepared.",
    "likeCount": 3,
    "didILike": true,
    "createdAt": "2025-01-15T20:00:00.000Z",
    "adminReply": {
      "_id": "...",
      "author": { "username": "curator", "role": "admin" },
      "body": "Told you. I warned you. The emoji was right there.",
      "createdAt": "2025-01-15T21:00:00.000Z",
      "editedAt": null
    }
  }
}
```

---

## The 9 Seeded Movies

| Slug             | Title                   | Type  |
|------------------|-------------------------|-------|
| `severance`      | Severance               | show  |
| `mindhunter`     | Mindhunter              | show  |
| `leftovers`      | The Leftovers           | show  |
| `truedetective`  | True Detective Season 1 | show  |
| `nightcrawler`   | Nightcrawler            | movie |
| `prisoners`      | Prisoners               | movie |
| `enemy`          | Enemy                   | movie |
| `nocountry`      | No Country for Old Men  | movie |
| `oldboy`         | Oldboy                  | movie |

---

## Security Notes

- Passwords hashed with **bcrypt** (12 rounds)
- JWT secret must be strong and kept in `.env`
- `role: 'admin'` cannot be set through the register API
- Reviews are **soft-deleted** (data preserved, `isDeleted: true`)
- Password field has `select: false` — never returned in queries
- One review per user per movie enforced by compound unique index
