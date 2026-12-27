# How much it can take

Measured on 28 December 2026 with `npm run load-test` in the backend, on one virtual machine with 4 processor cores (Intel Xeon) and 16 GB of memory. The servers, Postgres, Redis and the test itself all ran on that machine, so nothing here includes the internet between people and the server.

In every space, one person types 6 keys a second for 10 seconds and two others watch. The delay is from pressing a key until another person's browser would have it.

| Backends | People | Spaces | Edits a second | Half within | 95% within | 99% within | Processor, per backend |
| -------- | -----: | -----: | -------------: | ----------: | ---------: | ---------: | ---------------------: |
| 1        |  1,200 |    400 |          2,399 |      0.4 ms |     1.4 ms |     3.7 ms |                    54% |
| 1        |  2,400 |    800 |          4,792 |      1.0 ms |     4.6 ms |      15 ms |                    89% |
| 1        |  3,300 |  1,100 |          6,544 |       24 ms |     115 ms |     157 ms |                   115% |
| 2        |  2,400 |    800 |          4,796 |      0.7 ms |     3.4 ms |     6.7 ms |                    52% |
| 2        |  3,300 |  1,100 |          6,590 |      1.2 ms |     6.6 ms |      21 ms |                    62% |
| 2        |  4,800 |  1,600 |          9,574 |      8.3 ms |      36 ms |      71 ms |                    81% |

No edit got lost in any of these.

**One backend is full at about 2,400 people.** Node.js does nearly all its work on one core, and the delays shoot up once that core is busy. Most of that work is writing to people's connections.

**A second backend nearly doubles that.** At 4,800 people the whole machine was busy, with the test itself, so a real second machine should do a little better.

## Why the load balancer goes by space

With two backends and people spread at random, every edit also travels through Redis, and both backends have to process it. The same load, both ways:

| 3,300 people on 2 backends      | Half within | 95% within | 99% within | Processor |
| ------------------------------- | ----------: | ---------: | ---------: | --------: |
| Each space on one backend       |      1.2 ms |     6.6 ms |      21 ms |  61%, 62% |
| People in a space spread evenly |      4.6 ms |      83 ms |     153 ms |  94%, 56% |

So `nginx.conf` sends everyone in a space to the same backend. Redis is there for when that doesn't work out.

## The database

We timed each query with `EXPLAIN ANALYZE` on 30,000 spaces and 1.8 million events, one of them a two-hour session with 7,200 events.

| Query                                | Time    |
| ------------------------------------ | ------: |
| Find a space, or check someone's token | 0.03 ms |
| Read a space with 60 events          | 0.13 ms |
| Read the two-hour session            | 2.7 ms  |
| Find spaces that are due for deletion | 4.3 ms  |

All but the last use an index. The last one reads the whole table, but it runs once a day, and an index would make every visit to a space a little slower. We left it as it is.

The slow part was after the query. Applying the two-hour session's edits one by one kept the server busy for 130 to 180 ms, and nobody's typing gets through in that time. Applying them as one change takes 50 to 65 ms, so that is what it does now.

## Measure it yourself

```bash
cd concurrent-users-backend
METRICS_TOKEN=test npm start
npm run load-test -- --spaces 200 --metrics-token test http://localhost:4000
```

Name several servers to spread the spaces over them, and add `--spread` to split up the people in each space. Use a database that you can throw away, because the test leaves its spaces behind.
