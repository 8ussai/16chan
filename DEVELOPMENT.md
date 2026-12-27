# Development

How to run, test and change 16chan. For what the site does, read [README.md](README.md).

## What you need

| Program | Version |
|---|---|
| Docker | any recent version, for PostgreSQL 17 |
| Go | 1.27.5 or newer |
| Node.js | 24 |
| Python | 3.12 |

You also need the **model files**. They are not in git, so copy them from a computer that has them, or train the models again (see [RaqeebNet](RaqeebNet/README.md) and [HayaNet](HayaNet/README.md)):

```
RaqeebNet/training/output/round_two/
├── RaqeebNet-MARBERTv2/      the whole folder
└── thresholds.json

HayaNet/training/output/round_one/
├── HayaNet.pt
└── threshold.json
```

## Set up once

**1. Settings.** Copy `.env.example` to `.env` in the main folder and fill it in:

```
POSTGRES_USER=chan
POSTGRES_PASSWORD=choose-a-password
POSTGRES_DB=chan

DATABASE_URL=postgres://chan:choose-a-password@localhost:5432/chan
PORT=8080
RAQEEB_URL=http://localhost:8000
```

| Setting | Meaning |
|---|---|
| `POSTGRES_*` | The user, password and database that Docker creates on the first start |
| `DATABASE_URL` | The same three values, for the backend |
| `PORT` | The port of the backend. The frontend expects 8080 |
| `RAQEEB_URL` | The address of ai-service, for both models |
| `TRUSTED_PROXY` | Optional: the IP of your proxy. The backend then reads the visitor's IP from the proxy's `X-Real-IP` header |

**2. ai-service.** The commands are for Windows. On Linux and macOS, use `source .venv/bin/activate`.

```
cd ai-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

**3. Frontend.**

```
cd frontend
npm install
npx playwright install chromium    # only for the browser tests
```

## Run the site

Start the database from the main folder, then each of the others in its own terminal:

| Part | Folder | Command | Address |
|---|---|---|---|
| Database | main folder | `docker compose up -d` | `localhost:5432` |
| ai-service | `ai-service/` | `.venv\Scripts\activate`, then `uvicorn main:app --port 8000` | http://localhost:8000 |
| Backend | `backend/` | `go run ./cmd/server` | http://localhost:8080 |
| Frontend | `frontend/` | `npm run dev` | http://localhost:5173 |

Open http://localhost:5173. The backend creates the tables and topics when it starts.

To stop, press Ctrl+C in each terminal, then run `docker compose stop`. The posts stay in the database.

## Tests

| Part | Folder | Commands | Needs |
|---|---|---|---|
| Backend | `backend/` | `gofmt -l .`, `go vet ./...`, `go test -p 1 ./...` | the database |
| Frontend | `frontend/` | `npm run lint`, `npm test`, `npm run build` | |
| Browser tests | `frontend/` | `npm run test:e2e` | the database, Go, the models and `ai-service/.venv` |
| ai-service | `ai-service/` | `pytest` | tests of the real models are skipped without the model files |

- `-p 1` runs the Go packages one at a time, because they share a database.
- The backend and browser tests use the database from `.env`. They add their own rows and delete them at the end, so don't point `.env` at a public site's database.
- The browser tests start their own servers on ports 5174, 8081 and 8001, so the site can stay open.
- The browser tests don't cover pictures yet.

GitHub runs everything except the browser tests on each push and pull request (`.github/workflows/tests.yml`).

## Where things are

```
backend/
├── cmd/server/           start, routes, and the cleaning of old pictures
├── db/                   migrations and topics.sql
└── internal/
    ├── api/              handlers, input checks and wait times
    ├── config/           reads the settings
    ├── moderation/       talks to ai-service
    └── store/            all the SQL

frontend/
├── e2e/                  browser tests
└── src/
    ├── api/              API client, loading, and the error messages
    ├── components/       the parts of the pages
    ├── image/            prepares and uploads pictures
    └── index.css         all the styles

ai-service/
├── main.py               the URLs
└── models/               one file for each model
```

## API

| Method and path | What it does |
|---|---|
| `GET /api/health` | Checks the server and the database |
| `GET /api/topics` | The topics |
| `GET /api/stats` | The total number of posts |
| `GET /api/topics/{slug}/threads?page=1` | The active threads of a topic, 20 on a page |
| `GET /api/threads/{id}` | A thread with its replies |
| `GET /api/images/{id}` | A picture |
| `POST /api/images` | Uploads one picture. The body is the JPEG itself |
| `POST /api/topics/{slug}/threads` | Publishes a thread |
| `POST /api/threads/{id}/replies` | Publishes a reply |

Pictures are uploaded first, and each one gets an `id`. The post then sends the ids in order:

```json
{
  "title": "عنوان الموضوع",
  "body": "نص الموضوع",
  "image_ids": ["3f2b8c1e-5d47-4a90-9e1b-7c6d2a8f0b35"],
  "image_position": "top"
}
```

A reply is the same without `title`. `image_position` is `top`, `bottom`, `left` or `right`, and is needed only when there is both text and a picture. `body` can be empty when there is a picture.

### Limits

| | Limit |
|---|---|
| Title | 100 characters |
| Text | 2,000 characters |
| Pictures | 7 in a thread, 1 in a reply |
| Uploaded picture | JPEG, 2 MB, 2000 pixels on each side. The frontend makes pictures smaller before uploading |
| New threads | one a minute, or 10 seconds after a refused one |
| Replies | one every 10 seconds |
| Uploads | 30 in 10 minutes, and a 10-second wait after a blocked picture |

The waits are for each IP. They are kept in memory only, so they start again when the server restarts.

### Errors

Errors look like `{"error": "invalid_input", "field": "title"}`. `field` is sent only when one field is wrong.

| Status | `error` | Meaning |
|---|---|---|
| 400 | `invalid_input` | Something is missing, too long or wrong |
| 400 | `not_arabic` | The text has other letters, or no Arabic letters |
| 400 | `invalid_image` | The picture is broken, too large in pixels or not a JPEG |
| 400 | `image_expired` | The picture was deleted before it was posted. Upload it again |
| 404 | `not_found` | It doesn't exist, or the thread has ended |
| 413 | `image_too_large` | The picture is over 2 MB |
| 422 | `rejected` | RaqeebNet refused the text. `labels` says why |
| 422 | `image_rejected` | HayaNet refused the picture |
| 429 | `rate_limited` | Too soon. The `Retry-After` header gives the seconds |
| 500 | `internal` | A mistake in the server. Look at its log |
| 503 | `moderation_unavailable` | ai-service is not answering, so nothing can be published |

## Good to know

- **Ended threads are hidden, not deleted.** Their text stays in the database. Their pictures are deleted about 5 minutes after the thread ends.
- **Unused pictures** that were uploaded but never posted are deleted after an hour.
- **Pictures are saved in the database**, not in a folder, so a backup of the database has everything.
- **The log** has no IPs and no post text.

## Common changes

- **Add or rename a topic:** edit `backend/db/topics.sql` and restart the backend. Removing a line doesn't remove the topic. To hide one, set `is_active` to `false` in the database.
- **Change the tables:** add a new file in `backend/db/migrations/` and run it in `backend/db/db.go`. All the files run on every start, so write them to be safe to repeat (`IF NOT EXISTS`).
- **Use another round of a model:** set `RAQEEBNET_DIR` or `HAYANET_DIR` to its folder before starting ai-service.
