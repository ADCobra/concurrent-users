# Deploying ConcUsers

Two pieces:

- **Backend** (this repo) → **Render** (Express API + Socket.io on one port). No database required — state is in-memory.
- **Frontend** (`conc-users`, the Next.js repo) → **Vercel**.

Both Render and Vercel deploy from a Git repo, so each folder needs to be pushed
to GitHub first.

---

## 1. Push both projects to GitHub

From each project folder:

```bash
git init
git add .
git commit -m "Prepare for deployment"
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

Do this once for the backend repo and once for the frontend repo.

> `.env` and `node_modules` are gitignored, so no secrets are pushed.

---

## 2. Deploy the backend to Render

1. Go to <https://render.com> → **New +** → **Blueprint** (uses the included
   `render.yaml`), or **New +** → **Web Service** and select the backend repo.
2. If configuring manually: **Build Command** `npm install`,
   **Start Command** `npm start`, **Runtime** Node.
3. Deploy. Render assigns a URL like `https://concusers-backend.onrender.com`.
4. No environment variables are needed. (`PORT` is injected automatically.)

Test it: open the URL — you should see `{"message":"ConcUsers backend is running"}`.

> **Free-tier note:** the service sleeps after ~15 min idle and cold-starts on
> the next request (first hit takes a few seconds). Because collab state is
> in-memory, **active rooms are lost whenever the service restarts or sleeps.**
> Fine for a demo; for persistence you'd add a store (e.g. Redis) later.

---

## 3. Deploy the frontend to Vercel

1. Go to <https://vercel.com> → **Add New** → **Project** → import the frontend repo.
2. Framework preset auto-detects **Next.js**. Leave build settings default.
3. Under **Environment Variables**, add both (value = your Render URL from step 2):

   | Name                   | Value                                      |
   | ---------------------- | ------------------------------------------ |
   | `NEXT_PUBLIC_API_URI`  | `https://concusers-backend.onrender.com`   |
   | `NEXT_PUBLIC_WS_URI`   | `https://concusers-backend.onrender.com`   |

   Both point at the **same** URL — the HTTP API and Socket.io share one port.
4. Deploy. Vercel gives you a URL like `https://your-app.vercel.app`.

If you change env vars later, redeploy for them to take effect.

---

## Notes

- **Code execution is disabled.** `/execute` returns a "disabled" message. The
  original endpoint ran arbitrary user code on the server (remote code execution
  if public). To re-enable safely, sandbox each run (Docker/gVisor) or route to a
  hosted runner (Judge0 / Piston public API), then restore `api/execute_routes.js`
  and mount it in `server.js`.
- **Local development:** run the backend with `npm start` (serves API + WS on
  port 4000), and the frontend with `npm run dev`. `.env.local` already points at
  `http://localhost:4000` for both vars.
