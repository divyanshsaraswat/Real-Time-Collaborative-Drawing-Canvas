'use strict';

(function () {
  const usersList = document.getElementById('users');
  const latencyEl = document.getElementById('latency');
  const roomEl = document.getElementById('room');

  const params = new URLSearchParams(window.location.search);
  const room = params.get('room') || 'lobby';
  const username = params.get('name') || '';
  roomEl.textContent = `Room: ${room}`;

  const socket = io('/', { transports: ['websocket'], query: { room, username } });

  function renderUsers(users) {
    usersList.innerHTML = '';
    users.forEach((u) => {
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = 'user-dot';
      dot.style.background = u.color;
      li.appendChild(dot);
      li.appendChild(document.createTextNode(u.name || u.id));
      usersList.appendChild(li);
    });
  }

  // Simple ping to measure latency
  let lastPing = 0;
  setInterval(() => {
    lastPing = performance.now();
    socket.emit('presence:cursor', { x: -100, y: -100 }); // piggyback minimal data
  }, 3000);

  socket.on('connect', () => {
    // no-op
  });

  socket.on('state:init', (data) => {
    window.AppCanvas.setInit(data.ops || [], mapCursorsToColored(data.cursors || {}));
  });

  socket.on('presence:users', renderUsers);

  socket.on('presence:cursor', ({ userId, cursor }) => {
    const color = '#666';
    window.AppCanvas.setCursor(userId, { x: cursor.x, y: cursor.y, color });
    const latency = Math.max(0, Math.round(performance.now() - lastPing));
    latencyEl.textContent = `Latency: ${latency} ms`;
  });

  socket.on('presence:cursor:remove', ({ userId }) => {
    window.AppCanvas.removeCursor(userId);
  });

  socket.on('stroke:begin', ({ userId, stroke }) => {
    window.AppCanvas.addRemoteBegin(userId, stroke);
  });

  socket.on('stroke:points', ({ userId, points }) => {
    window.AppCanvas.addRemotePoints(userId, points);
  });

  socket.on('stroke:commit', (op) => {
    window.AppCanvas.commitRemoteStroke(op);
  });

  socket.on('op:undo', ({ opId }) => {
    window.AppCanvas.applyUndo(opId);
  });

  socket.on('op:redo', ({ op }) => {
    window.AppCanvas.applyRedo(op);
  });

  function mapCursorsToColored(cursors) {
    const mapped = {};
    Object.keys(cursors).forEach((id) => {
      mapped[id] = { x: cursors[id].x, y: cursors[id].y, color: '#666' };
    });
    return mapped;
  }

  const api = {
    beginStroke(data) { socket.emit('stroke:begin', data); },
    sendPoints(points) { socket.emit('stroke:points', points); },
    endStroke() { socket.emit('stroke:end'); },
    sendCursor(p) { socket.emit('presence:cursor', p); },
    requestUndo() { socket.emit('op:undo'); },
    requestRedo() { socket.emit('op:redo'); }
  };

  window.AppWS = api;
})();


