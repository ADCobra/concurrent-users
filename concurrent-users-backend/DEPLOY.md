# Putting ConcUsers online

Deploy the backend first, then the app. This version of each only works with this version of the other.

## 1. Database

Create a free Postgres database at [Neon](https://neon.com) and copy its connection string. Render's own free database is deleted after 30 days, so avoid it for this.

## 2. Code runner

Choose one.

- **Judge0 (works with Render).** Subscribe to Judge0 CE on [RapidAPI](https://rapidapi.com/judge0-official/api/judge0-ce) and copy your key. Check the plan's daily limit, because each Run uses one or more requests. Use `JUDGE0_URL=https://judge0-ce.p.rapidapi.com`. On Judge0, Java programs must name their class `Main`.
- **Docker (needs your own virtual server).** Set `RUNNER=docker` and run `npm run runner:setup`. Each run gets a throwaway container with no network, no access to the server's files, and limits on time, memory and processes. The backend can control Docker, so give it a server with nothing else important on it.
- **Neither.** Remove `RUNNER`. Everything else works, and the app says that running code is turned off.

Never run people's code directly on the server.

## 3. Backend on Render

1. In [Render](https://dashboard.render.com), choose **New +**, then **Blueprint**, and pick this repo. It reads `render.yaml`.
2. Fill in `DATABASE_URL`, `JUDGE0_URL` and `JUDGE0_KEY`.
3. Open the service's address. You should see `"message":"ConcUsers backend is running"` and `"canRunCode":true`.

On the free plan the service sleeps after about 15 minutes without visitors, and the next visit takes up to a minute to wake it. Saved spaces are not affected.

## 4. App on Vercel

1. In [Vercel](https://vercel.com/new), import this repo and set **Root Directory** to `concurrent-users-main`.
2. Add `NEXT_PUBLIC_API_URI` and `NEXT_PUBLIC_WS_URI`, both set to the backend's address from Render.
3. Deploy. If you change these values later, deploy again.
