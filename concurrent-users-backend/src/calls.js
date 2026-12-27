const MAX_IN_CALL = 8;
const MAX_SIGNAL_LENGTH = 20_000;

/**
 * Voice calls. The sound goes straight between people's browsers. The server only keeps
 * the list of who is in the call, and passes on the messages that set up each connection.
 *
 * @param on registers a handler, as in sockets.js.
 */
function addCallEvents({ on, socket, getSpace, getIceServers }) {
    on('call-join', {}, async () => {
        const iceServers = await getIceServers();
        const space = getSpace();
        const connection = space.connections.get(socket.id);
        if (!connection) return 'not-joined';
        // Two microphones for one person would only make an echo.
        space.hangUp(connection.participant.id);
        const peers = [...space.wholeCall().keys()];
        if (peers.length >= MAX_IN_CALL) {
            space.presenceChanged();
            return 'call-full';
        }
        space.call.set(socket.id, { muted: false });
        space.presenceChanged();
        // The person who joins last calls everyone who is already there.
        return { peers, iceServers };
    });

    on('call-signal', { limited: false }, ({ to, signal }) => {
        const space = getSpace();
        if (!space.call.has(socket.id) || !space.wholeCall().has(to)) return 'not-in-call';
        if (JSON.stringify(signal ?? null).length > MAX_SIGNAL_LENGTH) return 'invalid';
        space.toSocket(to, 'call-signal', { from: socket.id, signal });
    });

    on('call-mute', {}, ({ muted }) => {
        const space = getSpace();
        if (!space.call.has(socket.id)) return 'not-in-call';
        space.call.set(socket.id, { muted: Boolean(muted) });
        space.presenceChanged();
    });

    on('call-leave', { limited: false }, () => {
        const space = getSpace();
        if (space.call.delete(socket.id)) space.presenceChanged();
    });
}

module.exports = { addCallEvents };
