// In-memory room state and input validation for the collaboration server.
// Pure functions only, so they can be unit tested without Socket.IO.
const { DEFAULT_LANGUAGE, isSupportedLanguage } = require('../src/languages');

const LIMITS = {
  roomId: 100,
  username: 32,
  code: 100 * 1024, // 100 KB of source per room
  doubt: 500,
};

const cleanString = (value, max) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
};

const validateJoin = ({ roomId, username } = {}) => {
  const room = cleanString(roomId, LIMITS.roomId);
  const name = cleanString(username, LIMITS.username);
  if (!room) return { error: `Room ID is required (max ${LIMITS.roomId} characters)` };
  if (!name) return { error: `Username is required (max ${LIMITS.username} characters)` };
  return { roomId: room, username: name };
};

const isValidCode = (code) =>
  typeof code === 'string' && Buffer.byteLength(code, 'utf8') <= LIMITS.code;

class RoomStore {
  constructor() {
    this.rooms = new Map();
  }

  get(roomId) {
    return this.rooms.get(roomId);
  }

  getOrCreate(roomId) {
    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, {
        code: '',
        language: DEFAULT_LANGUAGE,
        locked: false,
        hostId: null,
        members: new Map(), // socketId -> username, in join order
        doubts: {}, // username -> latest doubt
      });
    }
    return this.rooms.get(roomId);
  }

  addMember(roomId, socketId, username) {
    const room = this.getOrCreate(roomId);
    room.members.set(socketId, username);
    if (!room.hostId) room.hostId = socketId;
    return room;
  }

  // Removes a member, hands the host role to the next member and deletes
  // the room when it is empty. Returns the room or null if it was deleted.
  removeMember(roomId, socketId) {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    room.members.delete(socketId);
    if (room.members.size === 0) {
      this.rooms.delete(roomId);
      return null;
    }
    if (room.hostId === socketId) {
      room.hostId = room.members.keys().next().value;
      room.locked = false; // a new host starts with an unlocked editor
    }
    return room;
  }

  clients(roomId) {
    const room = this.rooms.get(roomId);
    if (!room) return [];
    return Array.from(room.members, ([socketId, username]) => ({
      socketId,
      username,
      isHost: socketId === room.hostId,
    }));
  }

  // Code changes are rejected when the host has locked the editor.
  canEdit(roomId, socketId) {
    const room = this.rooms.get(roomId);
    if (!room || !room.members.has(socketId)) return false;
    return !room.locked || room.hostId === socketId;
  }

  setCode(roomId, socketId, code) {
    if (!isValidCode(code) || !this.canEdit(roomId, socketId)) return false;
    this.rooms.get(roomId).code = code;
    return true;
  }

  setLocked(roomId, socketId, locked) {
    const room = this.rooms.get(roomId);
    if (!room || room.hostId !== socketId) return false;
    room.locked = Boolean(locked);
    return true;
  }

  setLanguage(roomId, socketId, language) {
    const room = this.rooms.get(roomId);
    if (!room || !isSupportedLanguage(language) || !this.canEdit(roomId, socketId)) return false;
    room.language = language;
    return true;
  }

  addDoubt(roomId, socketId, doubt) {
    const room = this.rooms.get(roomId);
    const text = cleanString(doubt, LIMITS.doubt);
    if (!room || !room.members.has(socketId) || !text) return null;
    const username = room.members.get(socketId);
    room.doubts[username] = text;
    return username;
  }

  snapshot(roomId) {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    return {
      code: room.code,
      language: room.language,
      locked: room.locked,
      hostId: room.hostId,
      doubts: { ...room.doubts },
    };
  }
}

module.exports = { RoomStore, validateJoin, isValidCode, cleanString, LIMITS };
