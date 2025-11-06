# Architecture

## Data Flow

1. User draws on the canvas
2. Client sends events:
   - `stroke:begin` (tool, color, width, first point)
   - `stroke:points` (array of points, batched/throttled)
   - `stroke:end` (commit)
3. Server buffers per-user pending strokes, commits to an op log on `stroke:end`
4. Server broadcasts incremental updates and commit events to the room
5. Clients locally preview lines during drawing and replay committed ops for consistency

```
Client → Server: stroke:begin → (pending)
Client → Server: stroke:points → (append)
Client → Server: stroke:end → (commit to opLog)
Server → Room: stroke:begin/points/commit
```

## WebSocket Protocol

- `presence:users` → `[ { id, name, color } ]`
- `presence:cursor` → `{ userId, cursor: { x, y } }`
- `presence:cursor:remove` → `{ userId }`
- `state:init` → `{ ops: CommittedStrokeOp[], cursors: Record<userId, {x,y}> }`
- `stroke:begin` (client→server) → `{ tool, color, width, points:[{x,y}] }`
- `stroke:points` (client→server) → `[{x,y}, ...]`
- `stroke:end` (client→server) → void
- `stroke:begin` (server→client) → `{ userId, stroke }`
- `stroke:points` (server→client) → `{ userId, points }`
- `stroke:commit` (server→client) → `CommittedStrokeOp`
- `op:undo` (bidirectional)
  - client→server: request
  - server→client: `{ opId }` applied
- `op:redo` (bidirectional)
  - client→server: request
  - server→client: `{ op }` applied

Types:

- `CommittedStrokeOp`: `{ id, type:'stroke', stroke:{ tool:'brush'|'eraser', color, width, points:[{x,y}], userId, startedAt }, committedAt }`

## Undo/Redo Strategy (Global)

- Server maintains a single op log per room: `opLog[]` and a `undone[]` stack.
- `undo`: pop last op from `opLog` → push to `undone` → broadcast `{ opId }`
- `redo`: pop last from `undone` → push to `opLog` → broadcast `{ op }`
- New committed strokes clear the redo stack.
- Clients replay `opLog` to reconstruct the canvas after undo/redo.

This provides deterministic ordering (last-writer-wins). Any user can undo/redo the latest committed operation globally.

## Performance Decisions

- Stream points at ~120 Hz max (throttled) to reduce network overhead.
- Cursor updates at ~30 Hz for smooth yet efficient motion.
- Local preview while drawing for responsiveness; authoritative commit ensures consistency.
- Redraw from op log on undo/redo (simple and correct). Can be optimized with segment/layer caching if needed.
- High-DPI scaling to keep lines crisp.

## Conflict Resolution

- Operations are serialized by the server; order defines the canonical result.
- Overlapping strokes use Canvas blending rules; eraser uses `destination-out`.
- Pending strokes are not undoable until committed.

## Scaling Notes

- Rooms isolate traffic using Socket.io rooms.
- For >100 users/room, consider:
  - Batching points (time-windowed arrays) and delta compression
  - Snapshotting the canvas periodically and shipping deltas
  - Using worker threads for image processing if server renders (not required here)
  - Horizontal scaling with sticky sessions + Redis adapter for Socket.io


