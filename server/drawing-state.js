'use strict';

function createDrawingState() {
  /**
   * Per-room state
   * roomId -> {
   *   opLog: Array<CommittedStrokeOp>,
   *   undone: Array<CommittedStrokeOp>,
   *   cursors: Record<userId, { x:number, y:number }>,
   *   pending: Record<userId, PendingStroke>
   * }
   */
  const state = {};

  function ensure(roomId) {
    if (!state[roomId]) {
      state[roomId] = { opLog: [], undone: [], cursors: {}, pending: {} };
    }
    return state[roomId];
  }

  function newOpId(room) {
    // Simple monotonic id based on length and timestamp
    return `${Date.now()}-${room.opLog.length + 1}-${Math.random().toString(36).slice(2, 6)}`;
  }

  return {
    getInitState(roomId) {
      const room = ensure(roomId);
      return {
        ops: room.opLog,
        cursors: room.cursors
      };
    },
    setCursor(roomId, userId, cursor) {
      const room = ensure(roomId);
      room.cursors[userId] = cursor;
    },
    removeCursor(roomId, userId) {
      const room = ensure(roomId);
      delete room.cursors[userId];
    },
    beginStroke(roomId, userId, data) {
      const room = ensure(roomId);
      const stroke = {
        tool: data.tool === 'eraser' ? 'eraser' : 'brush',
        color: data.color || '#000000',
        width: Math.max(1, Math.min(64, Number(data.width) || 2)),
        points: Array.isArray(data.points) ? data.points.slice(0, 1) : [],
        userId,
        startedAt: Date.now()
      };
      room.pending[userId] = stroke;
      return stroke;
    },
    appendPoints(roomId, userId, points) {
      const room = ensure(roomId);
      const stroke = room.pending[userId];
      if (!stroke) return null;
      const append = Array.isArray(points) ? points : [];
      for (let i = 0; i < append.length; i++) {
        const p = append[i];
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
          stroke.points.push({ x: p.x, y: p.y });
        }
      }
      return append;
    },
    endStroke(roomId, userId) {
      const room = ensure(roomId);
      const stroke = room.pending[userId];
      if (!stroke) return null;
      delete room.pending[userId];
      const op = {
        id: newOpId(room),
        type: 'stroke',
        stroke: stroke,
        committedAt: Date.now()
      };
      room.opLog.push(op);
      room.undone.length = 0; // clear redo stack on new op
      return op;
    },
    undo(roomId) {
      const room = ensure(roomId);
      if (!room.opLog.length) return null;
      const op = room.opLog.pop();
      room.undone.push(op);
      return { opId: op.id };
    },
    redo(roomId) {
      const room = ensure(roomId);
      if (!room.undone.length) return null;
      const op = room.undone.pop();
      room.opLog.push(op);
      return { op };
    }
  };
}

module.exports = { createDrawingState };


