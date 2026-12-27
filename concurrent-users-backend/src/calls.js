const MAX_IN_CALL = 8;
const MAX_SIGNAL_LENGTH = 20_000;

/**
 * Voice calls. The sound goes straight between people's browsers. The server only keeps
 * the list of who is in the call, and passes on the messages that set up each connection.
 *
 * @param on registers a handler, as in sockets.js.
 */
function addCallEvents({ on, io, socket, getSpace, sendState, getIceServers }) {
    on('call-join', {}, async () => {
        const iceServers = await getIceServers();
        const space = getSpace();
        const connection = space.connections.get(socket.id);
        if (!connection) return 'not-joined';
        // Two microphones for one person would only make an echo.
        for (const id of space.socketsOf(connection.participant.id)) space.call.delete(id);
        if (space.call.size >= MAX_IN_CALL) return 'call-full';
        const peers = [...space.call.keys()];
        space.call.set(socket.id, { muted: false });
        sendState(space);
        // The person who joins last calls everyone who is already there.
        return { peers, iceServers };
    });

    on('call-signal', { limited: false }, ({ to, signal }) => {
        const { call } = getSpace();
        if (!call.has(socket.id) || !call.has(to)) return 'not-in-call';
        if (JSON.stringify(signal ?? null).length > MAX_SIGNAL_LENGTH) return 'invalid';
        io.to(to).emit('call-signal', { from: socket.id, signal });
    });

    on('call-mute', {}, ({ muted }) => {
        const space = getSpace();
        if (!space.call.has(socket.id)) return 'not-in-call';
        space.call.set(socket.id, { muted: Boolean(muted) });
        sendState(space);
    });

    on('call-leave', { limited: false }, () => {
        const space = getSpace();
        if (space.call.delete(socket.id)) sendState(space);
    });
}

module.exports = { addCallEvents };
