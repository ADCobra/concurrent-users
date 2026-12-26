// Combined HTTP API + Socket.io server.
//
// Previously this project ran two separate processes (HTTP API on 4000 and a
// Socket.io server on 4001). Most hosting platforms (Render, Railway, Fly)
// expose only a single port via process.env.PORT, so both are merged here into
// one server on one port. Collab state lives in an in-memory Map inside
// api/collab_routes.js, which both the HTTP routes and the socket handlers now
// share within this single process.

const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
const PORT = process.env.PORT || 4000;
// Used by the socket handlers to call this same server's HTTP routes.
const SELF_URL = process.env.SELF_URL || `http://127.0.0.1:${PORT}`;

const userRouter = require('./api/user_routes');
const collabRouter = require('./api/collab_routes');

app.use(cors());

app.use('/users', userRouter);
app.use('/collab', collabRouter);

// Code execution is DISABLED in this deployment. The original /execute
// endpoint ran arbitrary user-submitted code (node/python3/cc) directly on the
// server, which is remote code execution when exposed publicly. We return a
// Piston-shaped response so the frontend's "Run" button shows a clear message
// instead of erroring. To re-enable, restore ./api/execute_routes and sandbox
// each run (see DEPLOY.md).
app.post('/execute', (req, res) => {
    res.json({
        run: {
            code: 1,
            stdout: '',
            stderr: 'Code execution is disabled in this deployment.',
            signal: null,
        },
    });
});

app.get('/', (req, res) => {
    res.json({ message: 'ConcUsers backend is running' });
});

const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: '*' },
    pingTimeout: 30000000,
});

io.on('connection', (socket) => {
    console.log('New connection');

    // handle room-join
    socket.on('join-room', async (message) => {
        console.log(`${socket.id} joined collab ${message.collabId} with username ${message.user}`);
        socket.join(message.collabId);
        // broadcast new user joining
        socket.broadcast.to(message.collabId).emit('user-joined', message.user);

        // update active users in the shared collection
        try {
            await fetch(`${SELF_URL}/collab/activeHook`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ activeUser: message.user, collabId: message.collabId }),
            });
        } catch (e) {
            console.log('activeHook failed');
            console.log(e);
        }

        socket.on('send-code-change', (codeChange) => {
            // broadcast the code changes
            socket.broadcast.to(message.collabId).emit('receive-code-change', codeChange);
            console.log(`${codeChange.user} wrote: ${codeChange.code}`);
        });

        socket.on('send-left-room', async (userLeft) => {
            console.log(`${userLeft} left the room`);
            socket.broadcast.to(message.collabId).emit('receive-left-room', userLeft);

            try {
                await fetch(`${SELF_URL}/collab/leftHook`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ userLeft: userLeft, collabId: message.collabId }),
                });
            } catch (e) {
                console.log('leftHook failed');
                console.log(e);
            }
        });
    });
});

server.listen(PORT, () => {
    console.log(`ConcUsers backend (HTTP + WS) listening on ${PORT}`);
});
