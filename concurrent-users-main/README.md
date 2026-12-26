# ConcUsers - Collaborative Code Editor

Welcome to ConcUsers, your go-to collaborative code editor for seamless coding with your peers! Share code, collaborate in real-time.

Explore ConcUsers: https://concurrent-users.vercel.app/

## Features

### Real-time Collaboration
ConcUsers enables you to code collaboratively in real-time with your team members or interviewer. Multiple users can edit the same file simultaneously, making it easy to work together on interview problems and solving programming problems.

### Multi-Language Support
Code in your preferred programming language! ConcUsers supports a wide range of programming languages, ensuring flexibility for all languages.

# How To Set Up Locally

This project consists of two codebases (frontend (this repo) and backend):

Backend Repo: https://github.com/ADCobra/concurrent-users-backend

You need Node.js 22.12 or newer.

1. Start the backend. It serves the API and the live connection on port 4000.

   ```bash
   git clone https://github.com/ADCobra/concurrent-users-backend
   cd concurrent-users-backend
   npm install
   npm start
   ```

2. In a second terminal, start this app from its own folder.

   ```bash
   npm install
   cp .env.example .env.local
   npm run dev
   ```

3. Open http://localhost:3000, create a space, and open its link in another browser to try it with two people.

The backend currently answers every Run with "Code execution is disabled in this deployment." Its `DEPLOY.md` explains how to turn code execution back on safely.

## Checks

| Command             | What it does            |
| ------------------- | ----------------------- |
| `npm test`          | Runs the unit tests     |
| `npm run lint`      | Checks the code style   |
| `npm run typecheck` | Checks the types        |
| `npm run build`     | Makes a production build |

## How Collaboration Works

Each browser keeps its own copy of the code in a [Yjs](https://github.com/yjs/yjs) document, which merges edits made at the same time. The backend passes the changes between browsers through its `send-code-change` event and doesn't store the code, so a space's code is gone once everyone has left it. See `lib/collab-sync.ts` and `lib/collab-session.ts`.
