// Socket.IO event names shared by the client and server.js (CommonJS on purpose).
const ACTIONS = {
    JOIN: 'join',
    JOINED: 'joined',
    DISCONNECTED: 'disconnected',
    CODE_CHANGE: 'code-change',
    SYNC_CODE: 'sync-code',
    LEAVE: 'leave',
    DOUBT: 'doubt',
    LOCK_ACCESS: 'lock_access',
    LANGUAGE_CHANGE: 'language-change',
}

module.exports = ACTIONS;
