# ConcUsers

A code editor that several people use at the same time, made for interviews and pair programming.

- Edits merge as people type, with everyone's cursor and name
- Run JavaScript, Python, C, Rust and Java with shared input and output
- The host can make people view-only, remove them, or stop new people from joining
- A problem panel, a shared timer and chat
- Spaces are saved, and the host can replay the whole session

## Run it locally

You need Node.js 22.12 or newer.

1. Start the backend by following `concurrent-users-backend/readme.md`.
2. In a second terminal, start this app:

   ```bash
   npm install
   cp .env.example .env.local
   npm run dev
   ```

3. Open http://localhost:3000 and create a space. To try it as a second person, open the invite link in a private window or another browser.

## Checks

| Command             | What it does            |
| ------------------- | ----------------------- |
| `npm test`          | Runs the unit tests     |
| `npm run lint`      | Checks the code style   |
| `npm run typecheck` | Checks the types        |
| `npm run build`     | Makes a production build |

## How it fits together

Each browser keeps its own copy of the code in a [Yjs](https://github.com/yjs/yjs) document, which merges edits made at the same time, including ones made while offline. The backend holds the main copy, saves it, and enforces who can do what. `lib/collab-session.ts` is the connection between the two.

Joining a space stores a token in the browser. That token is what makes someone the host or lets them back in, so clearing the browser's data means joining as a new person.
