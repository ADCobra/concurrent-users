# ConcUsers backend

The API and live collaboration server for ConcUsers.

## Run it locally

You need Node.js 22.12 or newer.

```bash
npm install
cp .env.example .env
npm start
```

It listens on port 4000 and saves spaces in `./data`.

**To make Run work**, install and start [Docker Desktop](https://www.docker.com/products/docker-desktop/), download the language images once, set `RUNNER=docker` in `.env`, and restart:

```bash
npm run runner:setup
```

## Tests

`npm test` runs everything. The Docker tests are skipped if Docker or its images are missing. Set `TEST_DATABASE_URL` to run the space tests against a real Postgres database instead of the built-in one.

## How it fits together

| File                | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `src/http.js`       | Creating and joining spaces, host links, and the replay              |
| `src/sockets.js`    | Everything live: edits, cursors, chat, runs, timer and host controls |
| `src/spaces.js`     | Open spaces in memory, who sees what in them, and saving them        |
| `src/test-cases.js` | Checking and running a space's tests                                 |
| `src/library/`      | The ready-made problems, with their tests and starter code           |
| `src/calls.js`      | Who is in the voice call, and the messages that connect them         |
| `src/ice.js`        | The servers that help people in a call reach each other              |
| `src/store.js`      | The database: Postgres, or a local one when `DATABASE_URL` isn't set |
| `src/runner/`       | Running code, in Docker or on Judge0                                 |

The server keeps the main copy of each space's code and checks every action against the person's role, so view-only and removed people can't get around the app. Only hosts are sent the notes, the scorecard and what is in a hidden test. Joining gives the browser a secret token, and the database keeps only a hash of it.

Run one copy of this server at a time, because open spaces live in its memory.

## Add a problem to the library

1. Add it to `src/library/problems.js`, with at least 2 tests everyone sees and 3 hidden ones. The starter code is written from its `signature`.
2. Add a solution to `tests/solutions.js`, under the name in the signature.
3. Run `node --test tests/library.test.js`. It compares the expected outputs with your solution's answers, and runs the starter code in every language.
