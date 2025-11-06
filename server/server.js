'use strict';

const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { createRoomsManager } = require('./rooms');
const { createDrawingState } = require('./drawing-state');

const PORT = process.env.PORT || 3000;

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*'
  }
});

// Serve static client
app.use(express.static(path.join(__dirname, '..', 'client')));

const roomsManager = createRoomsManager();
const drawingState = createDrawingState();

io.on('connection', (socket) => {
  const { room: requestedRoom, username } = socket.handshake.query;
  const roomId = (requestedRoom && String(requestedRoom)) || 'lobby';
  const userName = (username && String(username)) || `user-${socket.id.slice(0, 4)}`;

  roomsManager.addUser(roomId, socket.id, userName);
  socket.join(roomId);

  // Send initial state
  const initPayload = drawingState.getInitState(roomId);
  socket.emit('state:init', initPayload);

  // Notify presence
  io.to(roomId).emit('presence:users', roomsManager.getUsers(roomId));

  // Cursor updates
  socket.on('presence:cursor', (cursor) => {
    drawingState.setCursor(roomId, socket.id, cursor);
    socket.to(roomId).emit('presence:cursor', { userId: socket.id, cursor });
  });

  // Stroke begin
  socket.on('stroke:begin', (data) => {
    const payload = drawingState.beginStroke(roomId, socket.id, data);
    socket.to(roomId).emit('stroke:begin', { userId: socket.id, stroke: payload });
  });

  // Stroke points (streamed)
  socket.on('stroke:points', (points) => {
    const appended = drawingState.appendPoints(roomId, socket.id, points);
    if (appended && appended.length) {
      socket.to(roomId).emit('stroke:points', { userId: socket.id, points: appended });
    }
  });

  // Stroke end (commit operation)
  socket.on('stroke:end', () => {
    const op = drawingState.endStroke(roomId, socket.id);
    if (op) {
      io.to(roomId).emit('stroke:commit', op);
    }
  });

  // Global undo
  socket.on('op:undo', () => {
    const undoResult = drawingState.undo(roomId);
    if (undoResult) {
      io.to(roomId).emit('op:undo', undoResult);
    }
  });

  // Global redo
  socket.on('op:redo', () => {
    const redoResult = drawingState.redo(roomId);
    if (redoResult) {
      io.to(roomId).emit('op:redo', redoResult);
    }
  });

  socket.on('disconnect', () => {
    roomsManager.removeUser(roomId, socket.id);
    drawingState.removeCursor(roomId, socket.id);
    io.to(roomId).emit('presence:users', roomsManager.getUsers(roomId));
    socket.to(roomId).emit('presence:cursor:remove', { userId: socket.id });
  });
});

server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server listening on http://localhost:${PORT}`);
});


