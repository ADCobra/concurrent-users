# Everything at once

`compose.yaml` in the folder above starts everything behind the app: two backends, a load balancer, a worker that runs programs, the assistant, Postgres, Redis and RabbitMQ. You don't need any of it to work on the app. The [backend](../concurrent-users-backend/readme.md) alone is enough for that.

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) and about 6 GB of disk space.

```bash
(cd concurrent-users-backend && npm install && npm run runner:setup)   # the language images
docker compose up --build
```

Then start [the app](../concurrent-users-main/README.md) as usual. It finds the load balancer on port 4000, where the backend would otherwise be, so stop that first.

| To                                | Do                                                                        |
| --------------------------------- | ------------------------------------------------------------------------- |
| Use a real model in the assistant | Put `MODEL` and the provider's key in a file named `.env` in the top folder |
| Run more programs at once         | `docker compose up -d --scale worker=3`                                   |
| Take more people                  | `docker compose up -d --scale backend=4`                                  |
| See the measurements              | `docker compose --profile monitoring up`, then open http://localhost:3030 |
| Stop, and delete the data         | `docker compose down -v`                                                  |

The passwords in `compose.yaml` are for your own computer. Before you put this anywhere else, change them, and give the worker a machine of its own. It controls Docker, which amounts to full control of the machine.

## How the servers share a space

```
browsers ── load balancer ─┬─ backend 1 ─┬─ Postgres   everything that has to last
                           └─ backend 2 ─┼─ Redis      news between backends
                                         └─ RabbitMQ ── worker ── a container per program
```

Everyone in a space normally reaches the same backend, because the load balancer picks one by the space's id. It isn't a requirement. When people in a space are on different backends, such as while one restarts, the backends tell each other what happens through a Redis channel for that space:

- **Edits** can arrive in any order. Yjs merges them to the same result everywhere.
- **Settings**, such as the problem and the tests, are in Postgres. A backend that changes one tells the others to read them again.
- **Runs** take a lock in Redis, so that two people can't start one at the same time.
- **Presence** goes out every 5 seconds. If a backend is silent for about 17 seconds, the others treat its people as gone and save the edits it may not have saved.

| If this stops | Then                                                                                                       |
| ------------- | ---------------------------------------------------------------------------------------------------------- |
| A backend     | Browsers connect to another one within seconds, and hand over any edits it doesn't have                     |
| A worker      | RabbitMQ gives its programs to another worker                                                              |
| Redis         | Each backend goes on with the people it has. When Redis is back, they catch up on edits, chat and settings |
| RabbitMQ      | Run says it isn't available. Everything else works                                                         |
| The assistant | The AI tab says it isn't running. Everything else works                                                    |
| Postgres      | Open spaces keep syncing edits, which are saved once it's back. Chat, runs and new spaces fail until then |

[`PERFORMANCE.md`](PERFORMANCE.md) has measurements of how much one and two backends can take.
