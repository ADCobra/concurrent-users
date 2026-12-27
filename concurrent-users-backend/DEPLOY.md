# Putting ConcUsers online

Deploy the backend first, then the app. This version of each only works with this version of the other.

## 1. Database

Create a free Postgres database at [Neon](https://neon.com) and copy its connection string. Render's own free database is deleted after 30 days, so avoid it for this.

## 2. Code runner

Choose one.

- **Judge0 (works with Render).** Subscribe to Judge0 CE on [RapidAPI](https://rapidapi.com/judge0-official/api/judge0-ce) and copy your key. Use `JUDGE0_URL=https://judge0-ce.p.rapidapi.com`. Every test counts as a submission, so pressing Run on a problem with 6 tests uses 6. Check the plan's daily limit with that in mind. On Judge0, Java programs must name their class `Main`, like the starter code does.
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

Vercel's addresses use `https`, which browsers insist on before they allow the microphone. If you host the app somewhere else, use `https` there too, and set [`metadataBase`](https://nextjs.org/docs/app/api-reference/functions/generate-metadata#metadatabase) in `app/layout.tsx` to its address. Otherwise shared links show no picture.

## 5. Voice calls on strict networks (optional)

Calls connect people's browsers directly. That works on most home networks, but some offices block it, and people there see "No sound. One of your networks is blocking the call." A relay gets through:

1. In [Cloudflare](https://dash.cloudflare.com/?to=/:account/realtime/turn), open **Realtime**, then **TURN Server**, and create a key. It shows the secret only once.
2. In Render, open the backend's **Environment** and add `TURN_KEY_ID` (the key's ID) and `TURN_KEY_API_TOKEN` (its secret).

The first 1,000 GB are free, and after that Cloudflare [charges $0.05 per GB](https://developers.cloudflare.com/realtime/turn/faq/). Only calls that can't connect directly use the relay.

## 6. The AI assistant (optional)

1. In Render, choose **New +**, then **Web Service**, and pick this repo. Set **Root Directory** to `concurrent-users-assistant` and **Language** to Docker.
2. Add `MODEL` (such as `anthropic:claude-opus-5-6`), that provider's key, `ASSISTANT_TOKEN` (a random text), `BACKEND_URL` (the backend's address) and `PORT=5050`.
3. In the backend's **Environment**, add the same `ASSISTANT_TOKEN`, and `ASSISTANT_URL` with the assistant's address.

A host can ask 20 things an hour in each space. Set a spending limit with your provider too.

## 7. More than one backend (optional)

One backend takes [about 2,400 people](../deploy/PERFORMANCE.md), so you probably don't need this. If you do, `compose.yaml` shows what it takes, and [`deploy`](../deploy/README.md) explains it. The backends need the same `DATABASE_URL` and `REDIS_URL`, and a load balancer that sends everyone with the same `space` in the address to the same backend.
