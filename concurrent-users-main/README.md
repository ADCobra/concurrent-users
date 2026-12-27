# ConcUsers

A code editor that several people use at the same time, made for interviews and pair programming.

- Edits merge as people type, with everyone's cursor and name
- Voice calls in the space, for up to 8 people
- JavaScript, Python, C, Rust and Java, with a formatter for each
- Tests that Run checks one by one. The host can hide some, so that others only see whether they passed
- A library of 15 problems with tests, and starter code in every language
- Notes and a scorecard that only hosts see. They download as one file with the final code
- A private host link, which opens the space as its host on any device
- An optional AI assistant that suggests follow-up questions and drafts the scorecard, for hosts only
- A speed check that shows how a solution's time and memory grow with its input
- An [MCP](https://modelcontextprotocol.io) address, so that a host's own AI assistant can write problems in the space
- The host can make people view-only, remove them, or stop new people from joining
- A shared timer, chat, and a replay of the whole session for the host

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

Browsers only allow the microphone on `https` pages and on `localhost`. Voice calls won't work if you open the app from another device through an address like `http://192.168.1.20:3000`.

## Checks

| Command             | What it does             |
| ------------------- | ------------------------ |
| `npm test`          | Runs the unit tests      |
| `npm run lint`      | Checks the code style    |
| `npm run typecheck` | Checks the types         |
| `npm run build`     | Makes a production build |

## How it fits together

Each browser keeps its own copy of the code in a [Yjs](https://github.com/yjs/yjs) document, which merges edits made at the same time, including ones made while offline. The backend holds the main copy, saves it, and enforces who can do what. `lib/collab-session.ts` is the connection between the two. Notes, the scorecard and the assistant's answers are in a second document, which the backend only sends to hosts.

Joining a space stores a token in the browser, and that token is what makes someone the host or lets them back in. The host link carries the host's token after its `#`, a part of the address that browsers don't send to servers. Replacing the link in the app gives the host a new token and signs out every other device that used the old one. Anyone else who clears their browser's data joins as a new person.

In a voice call (`lib/voice-call.ts`), sound goes straight from browser to browser over WebRTC. The backend only passes on the messages that connect them, so calls aren't recorded.

The formatters (`lib/format.ts`) are Prettier, Ruff, clang-format and rustfmt. They run in the browser, and each one downloads the first time someone formats that language.
