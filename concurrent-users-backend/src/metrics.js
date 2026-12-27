const client = require('prom-client');

const FAST = [0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5];
const SLOW = [0.1, 0.25, 0.5, 1, 2.5, 5, 10, 20, 40, 80, 160];

/** What Prometheus reads from /metrics. */
function createMetrics() {
    const registry = new client.Registry();
    client.collectDefaultMetrics({ register: registry });
    const histogram = (name, help, buckets, labelNames = []) =>
        new client.Histogram({ name: `concusers_${name}`, help, buckets, labelNames, registers: [registry] });

    return {
        registry,
        httpSeconds: histogram('http_seconds', 'Time to answer HTTP requests', FAST, ['method', 'route', 'status']),
        eventSeconds: histogram('event_seconds', 'Time to handle live events, such as an edit', FAST, ['event']),
        querySeconds: histogram('query_seconds', 'Time for each database query', FAST, ['query']),
        clusterDelaySeconds: histogram('cluster_delay_seconds', 'Time for news to reach another server', FAST),
        runSeconds: histogram('run_seconds', 'Time to run a program', SLOW, ['language']),
        runWaitSeconds: histogram('run_wait_seconds', 'Time a program waited for its turn', SLOW),
        assistantSeconds: histogram('assistant_seconds', 'Time for the assistant to answer', SLOW, ['kind']),

        /** Counts something at the moment Prometheus asks. */
        gauge(name, help, count) {
            new client.Gauge({
                name: `concusers_${name}`,
                help,
                registers: [registry],
                collect() {
                    this.set(count());
                },
            });
        },

        /** Wraps the store, to time each of its queries. */
        timeQueries(store) {
            const timed = Object.entries(store).map(([query, action]) => [
                query,
                async (...args) => {
                    const done = this.querySeconds.startTimer({ query });
                    try {
                        return await action(...args);
                    } finally {
                        done();
                    }
                },
            ]);
            return Object.fromEntries(timed);
        },
    };
}

module.exports = { createMetrics };
