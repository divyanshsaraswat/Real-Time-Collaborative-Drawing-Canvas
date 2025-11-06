'use strict';

function createRoomsManager() {
  /** @type {Record<string, Record<string, { id: string, name: string, color: string }>>} */
  const roomToUsers = {};

  function ensureRoom(roomId) {
    if (!roomToUsers[roomId]) roomToUsers[roomId] = {};
    return roomToUsers[roomId];
  }

  function randomColor(seed) {
    // Simple deterministic-ish color by id fragment
    const colors = ['#e74c3c', '#8e44ad', '#3498db', '#16a085', '#27ae60', '#f39c12', '#d35400', '#2c3e50', '#e67e22', '#1abc9c'];
    const idx = Math.abs(hashCode(seed)) % colors.length;
    return colors[idx];
  }

  function hashCode(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = (h << 5) - h + str.charCodeAt(i);
      h |= 0;
    }
    return h;
  }

  return {
    addUser(roomId, userId, name) {
      const users = ensureRoom(roomId);
      users[userId] = { id: userId, name, color: randomColor(userId) };
    },
    removeUser(roomId, userId) {
      const users = ensureRoom(roomId);
      delete users[userId];
    },
    getUsers(roomId) {
      const users = ensureRoom(roomId);
      return Object.values(users);
    },
    getUser(roomId, userId) {
      const users = ensureRoom(roomId);
      return users[userId];
    }
  };
}

module.exports = { createRoomsManager };


