# Collaborative Canvas (Vanilla JS + Node + Socket.io)

A real-time, multi-user drawing canvas with brush/eraser, colors, stroke width, live cursors, and global undo/redo.

## Quick Start

1. Install dependencies

```bash
npm install
```

2. Start the server

```bash
npm start
```

3. Open the app

- Visit `http://localhost:3000` in multiple tabs or devices
- Optional URL params:
  - `?room=myroom` to join a specific room
  - `&name=Alice` to set a display name

Example: `http://localhost:3000/?room=lobby&name=Alice`

## Features

- Brush and eraser tools (eraser uses destination-out)
- Color picker and stroke width slider
- Real-time streaming of cursor and stroke points
- Global undo/redo across all users using a server-side op log
- Presence: online users list with assigned colors
- Basic mobile touch support

## How to Test with Multiple Users

- Open multiple browser windows (or devices) to `http://localhost:3000`.
- Draw simultaneously and observe synchronized strokes and cursors.
- Use Undo (Ctrl+Z) and Redo (Ctrl+Y or Ctrl+Shift+Z) in any window; it affects everyone in the room.

## Known Limitations

- Redraw on undo/redo replays the full op log for simplicity.
- Streaming points are locally previewed but only committed strokes are part of history.
- No persistence beyond process memory.
- Simple last-writer-wins conflict resolution.
- Cursor colors are generic on the client; user colors appear in the users list.

## Scripts

- `npm start` – start server on port 3000
- `npm run dev` – start server with live reload (nodemon)

## Time Spent

- Implementation and docs: ~4-6 hours

See `ARCHITECTURE.md` for protocol and design details.


