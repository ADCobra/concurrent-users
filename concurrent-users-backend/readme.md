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

The API docs are at http://localhost:4000/docs.

## Optional parts

The server does everything on its own. Each of these is off until you set it up in `.env`:

| Setting                             | What it adds                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------- |
| `ASSISTANT_URL`, `ASSISTANT_TOKEN`  | An AI tab for hosts. See [the assistant](../concurrent-users-assistant/README.md)         |
| `REDIS_URL`                         | Several servers side by side, which share spaces                                          |
| `RUNNER=queue`, `AMQP_URL`          | Workers on other machines run the programs. Start one with `npm run worker`               |
| `METRICS_TOKEN`                     | Measurements at `/metrics` for Prometheus                                                 |

[`deploy`](../deploy/README.md) starts all of it with one command, and explains how it works together.

## Live events

Inside a space, the browser and the server talk over [Socket.IO](https://socket.io). Send `join` first, with the space's id, your token, and the id and state vector of your Yjs document. The server answers every event with `{ ok: true }` or `{ ok: false, error }`.

| Who may send it | Events                                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------------------- |
| Everyone        | `join`, `awareness` (cursors), `chat`, `call-join`, `call-signal`, `call-mute`, `call-leave`                   |
| Editors, hosts  | `edit`, `run`                                                                                                  |
| Hosts           | `set-problem`, `set-tests`, `library`, `use-problem`, `check-growth`, `assistant-info`, `assistant`            |
|                 | `host-sync`, `host-edit` (the notes), `timer`, `set-joining`, `set-role`, `remove`, `reset-access`             |

The server sends `edit`, `host-edit`, `awareness`, `chat` and `call-signal` on to the people they are for. `state` has everything else, such as who is here, the problem and the last run, with hidden tests left out unless you're a host. `removed` and `access-reset` come right before it disconnects you.

## Let an AI assistant write problems

The server speaks the [Model Context Protocol](https://modelcontextprotocol.io) at `/mcp`. In a space, the host opens **Invite**, then **Connect your AI assistant**, and copies the settings. In Claude Code, paste them into a file named `.mcp.json`. In Cursor, paste them into `.cursor/mcp.json`.

The assistant can then look at the interview, pick a problem from the library, or write one with tests. It works in that one space, and until the host replaces their link. Keep the settings out of Git, because they give host access.

## Tests

`npm test` runs everything. The Docker tests are skipped if Docker or its images are missing. These make it use real services instead of built-in ones:

- `TEST_DATABASE_URL` for Postgres, in the space and cluster tests
- `TEST_REDIS_URL` for Redis, in the cluster tests
- `TEST_AMQP_URL` for RabbitMQ. The queue tests are skipped without it

`npm run load-test -- http://localhost:4000` measures how fast edits arrive with many people. See [`PERFORMANCE.md`](../deploy/PERFORMANCE.md) for results.

## How it fits together

| File                | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `src/http.js`       | Creating and joining spaces, host links, and the replay              |
| `src/openapi.js`    | The API docs                                                         |
| `src/sockets.js`    | Everything live: edits, cursors, chat, runs, timer and host controls |
| `src/spaces.js`     | Open spaces in memory, who sees what in them, and saving them        |
| `src/cluster.js`    | News, locks and limits that servers share through Redis              |
| `src/test-cases.js` | Checking and running a space's tests                                 |
| `src/library/`      | The ready-made problems, with their tests and starter code           |
| `src/calls.js`      | Who is in the voice call, and the messages that connect them         |
| `src/ice.js`        | The servers that help people in a call reach each other              |
| `src/store.js`      | The database: Postgres, or a local one when `DATABASE_URL` isn't set |
| `src/runner/`       | Running code, in Docker, on Judge0 or through a queue                |
| `src/growth.js`     | How a solution's time and memory grow with its input                 |
| `src/interview.js`  | What an AI gets to see of an interview                               |
| `src/assistant.js`  | Asking the assistant service                                         |
| `src/mcp.js`        | What a host's own AI assistant can do                                |
| `src/metrics.js`    | The measurements                                                     |

The server keeps the main copy of each space's code and checks every action against the person's role, so view-only and removed people can't get around the app. Only hosts are sent the notes, the scorecard and what is in a hidden test. Joining gives the browser a secret token, and the database keeps only a hash of it.

Open spaces live in memory. To run more than one copy of this server, set `REDIS_URL`, or people on different copies won't see each other.

The speed check runs a solution with inputs of 100, 400, 1,600 and so on, up to 409,600, until it runs out of time. It compares the two largest measurements: if 4 times the input takes 16 times as long, the time is quadratic. That takes about 8 runs, and each one counts as a submission on Judge0.

## Add a problem to the library

1. Add it to `src/library/problems.js`, with at least 2 tests everyone sees and 3 hidden ones. The starter code is written from its `signature`.
2. Add large inputs for it to `src/library/sizes.js`, for the speed check.
3. Add a solution to `tests/solutions.js`, under the name in the signature.
4. Run `node --test tests/library.test.js`. It compares the expected outputs with your solution's answers, and runs the starter code in every language.
