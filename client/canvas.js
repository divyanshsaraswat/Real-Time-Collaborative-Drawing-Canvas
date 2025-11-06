/* global io */
'use strict';

// Canvas rendering and replay logic
(function () {
  const canvas = document.getElementById('canvas');
  const cursorCanvas = document.getElementById('cursorCanvas');
  const widthInput = document.getElementById('width');
  const widthValue = document.getElementById('widthValue');
  const colorInput = document.getElementById('color');
  const toolSelect = document.getElementById('tool');
  const undoBtn = document.getElementById('undo');
  const redoBtn = document.getElementById('redo');
  const zoomInBtn = document.getElementById('zoomIn');
  const zoomOutBtn = document.getElementById('zoomOut');
  const zoomResetBtn = document.getElementById('zoomReset');
  const zoomLevelEl = document.getElementById('zoomLevel');

  const ctx = canvas.getContext('2d');
  const cursorCtx = cursorCanvas.getContext('2d');
  const canvasWrap = canvas.parentElement;

  // High-DPI scaling
  function fitCanvasToDisplay() {
    const ratio = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const displayW = Math.max(900, Math.floor(rect.width || canvas.width));
    const displayH = Math.max(600, Math.floor(rect.height || canvas.height));
    state.baseWidth = displayW;
    state.baseHeight = displayH;
    [canvas, cursorCanvas].forEach((c) => {
      c.style.width = displayW + 'px';
      c.style.height = displayH + 'px';
      c.width = Math.floor(displayW * ratio);
      c.height = Math.floor(displayH * ratio);
    });
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    cursorCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
    redraw();
  }
  window.addEventListener('resize', fitCanvasToDisplay);

  // Local state
  const state = {
    ops: [], // committed operations
    cursors: {}, // userId -> {x,y,color}
    isDrawing: false,
    currentStroke: null,
    lastSentPointTs: 0,
    zoom: 1.0, // zoom level (1.0 = 100%)
    panX: 0, // pan offset X
    panY: 0, // pan offset Y
    baseWidth: 0, // base canvas display width
    baseHeight: 0, // base canvas display height
    isPanning: false, // panning state
    panStartX: 0, // pan start X
    panStartY: 0, // pan start Y
    panStartPanX: 0, // pan start panX
    panStartPanY: 0 // pan start panY
  };

  function clearCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function drawStroke(stroke) {
    if (!stroke || !stroke.points || stroke.points.length === 0) return;
    const gco = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.save();
    ctx.globalCompositeOperation = gco;
    ctx.strokeStyle = stroke.tool === 'eraser' ? 'rgba(0,0,0,1)' : stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const pts = stroke.points;
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function redraw() {
    clearCanvas();
    for (let i = 0; i < state.ops.length; i++) {
      const op = state.ops[i];
      if (op.type === 'stroke') drawStroke(op.stroke);
    }
  }

  function drawCursors() {
    cursorCtx.clearRect(0, 0, cursorCanvas.width, cursorCanvas.height);
    Object.keys(state.cursors).forEach((id) => {
      const c = state.cursors[id];
      cursorCtx.save();
      cursorCtx.fillStyle = c.color || '#333';
      cursorCtx.beginPath();
      cursorCtx.arc(c.x, c.y, 4, 0, Math.PI * 2);
      cursorCtx.fill();
      cursorCtx.restore();
    });
  }

  // Exported API for websocket.js
  const api = {
    setInit(ops, cursors) {
      state.ops = Array.isArray(ops) ? ops.slice() : [];
      state.cursors = cursors || {};
      redraw();
      drawCursors();
    },
    addRemoteBegin(userId, stroke) {
      // No-op for canvas; remote begin is just a hint
    },
    addRemotePoints(userId, points) {
      // No-op for streamed points; clients only render on commit for consistency
    },
    commitRemoteStroke(op) {
      state.ops.push(op);
      redraw();
    },
    applyUndo(opId) {
      const idx = state.ops.findIndex((o) => o.id === opId);
      if (idx !== -1) {
        state.ops.splice(idx, 1);
        redraw();
      }
    },
    applyRedo(op) {
      state.ops.push(op);
      redraw();
    },
    setCursor(userId, data) {
      state.cursors[userId] = data;
      drawCursors();
    },
    removeCursor(userId) {
      delete state.cursors[userId];
      drawCursors();
    }
  };

  // Local drawing handling
  function getTool() { return toolSelect.value; }
  function getColor() { return colorInput.value; }
  function getWidth() { return Number(widthInput.value); }

  function pointerPos(evt) {
    // Get canvas bounding rect (this includes the CSS transform)
    // getBoundingClientRect() returns the position after all transforms
    const rect = canvas.getBoundingClientRect();
    
    // Get the base canvas size (before zoom, in CSS pixels)
    const baseWidth = parseFloat(canvas.style.width) || canvas.width;
    const baseHeight = parseFloat(canvas.style.height) || canvas.height;
    
    // Mouse position relative to viewport
    const mouseX = evt.clientX;
    const mouseY = evt.clientY;
    
    // Canvas position after transforms: rect.left/top includes panX/panY
    // The transform is: translate(panX, panY) scale(zoom)
    // With transform-origin: top-left, the scale happens around the top-left corner
    
    // To find the logical canvas coordinate:
    // 1. Get position relative to transformed canvas top-left
    const relativeX = mouseX - rect.left;
    const relativeY = mouseY - rect.top;
    
    // 2. The transformed canvas is scaled, so we need to reverse that
    // Since scale happens around top-left, and panX/panY are already in rect.left/top,
    // we just need to divide by zoom to get back to logical coordinates
    const x = relativeX / state.zoom;
    const y = relativeY / state.zoom;
    
    // Clamp to canvas bounds
    return { 
      x: Math.max(0, Math.min(baseWidth, x)), 
      y: Math.max(0, Math.min(baseHeight, y)) 
    };
  }

  function updateZoomTransform() {
    // Use transform-origin top-left for simpler coordinate calculation
    // Transform order: translate then scale around top-left origin
    canvas.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
    cursorCanvas.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
    zoomLevelEl.textContent = Math.round(state.zoom * 100) + '%';
  }

  function zoomIn(factor = 1.2) {
    state.zoom = Math.min(state.zoom * factor, 5.0); // max 500%
    updateZoomTransform();
  }

  function zoomOut(factor = 1.2) {
    state.zoom = Math.max(state.zoom / factor, 0.2); // min 20%
    updateZoomTransform();
  }

  function resetZoom() {
    state.zoom = 1.0;
    state.panX = 0;
    state.panY = 0;
    updateZoomTransform();
  }

  function startDrawing(evt) {
    evt.preventDefault();
    const tool = getTool();
    
    // If hand tool, start panning instead of drawing
    if (tool === 'hand') {
      state.isPanning = true;
      // Handle both mouse and touch events (Touch objects have clientX/clientY)
      state.panStartX = evt.clientX;
      state.panStartY = evt.clientY;
      state.panStartPanX = state.panX;
      state.panStartPanY = state.panY;
      canvas.style.cursor = 'grabbing';
      return;
    }
    
    // Drawing tools
    const start = pointerPos(evt);
    state.isDrawing = true;
    state.currentStroke = {
      tool: tool,
      color: getColor(),
      width: getWidth(),
      points: [start]
    };
    window.AppWS.beginStroke({
      tool: state.currentStroke.tool,
      color: state.currentStroke.color,
      width: state.currentStroke.width,
      points: [start]
    });
  }

  function continueDrawing(evt) {
    // Handle panning
    if (state.isPanning) {
      // Handle both mouse and touch events (Touch objects have clientX/clientY)
      const deltaX = evt.clientX - state.panStartX;
      const deltaY = evt.clientY - state.panStartY;
      state.panX = state.panStartPanX + deltaX;
      state.panY = state.panStartPanY + deltaY;
      updateZoomTransform();
      return;
    }
    
    // Handle drawing
    if (!state.isDrawing) return;
    const p = pointerPos(evt);
    const last = state.currentStroke.points[state.currentStroke.points.length - 1];
    // Simple downsample: only add if moved enough
    const dx = p.x - last.x; const dy = p.y - last.y;
    if (dx * dx + dy * dy < 1) return;
    state.currentStroke.points.push(p);
    // Local preview for responsiveness
    drawStroke({
      tool: state.currentStroke.tool,
      color: state.currentStroke.color,
      width: state.currentStroke.width,
      points: [last, p]
    });
    // Throttle network sends ~120hz
    const now = performance.now();
    if (now - state.lastSentPointTs > 8) {
      window.AppWS.sendPoints([p]);
      state.lastSentPointTs = now;
    }
  }

  function endDrawing() {
    // Handle panning end
    if (state.isPanning) {
      state.isPanning = false;
      canvas.style.cursor = getTool() === 'hand' ? 'grab' : 'default';
      return;
    }
    
    // Handle drawing end
    if (!state.isDrawing) return;
    state.isDrawing = false;
    window.AppWS.endStroke();
    state.currentStroke = null;
  }

  // Cursor broadcasting (skip when panning)
  let lastCursorSent = 0;
  function sendCursor(evt) {
    if (state.isPanning || getTool() === 'hand') return; // Don't send cursor when panning
    const p = pointerPos(evt);
    const now = performance.now();
    if (now - lastCursorSent > 33) { // ~30fps
      window.AppWS.sendCursor(p);
      lastCursorSent = now;
    }
  }

  // Bind events (mouse + touch)
  canvas.addEventListener('mousedown', startDrawing);
  window.addEventListener('mousemove', (e) => { sendCursor(e); continueDrawing(e); });
  window.addEventListener('mouseup', endDrawing);
  canvas.addEventListener('mouseleave', endDrawing);

  // Touch events - handle both drawing and panning
  canvas.addEventListener('touchstart', (e) => {
    if (e.touches[0]) {
      e.preventDefault();
      startDrawing(e.touches[0]);
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    if (e.touches[0]) {
      e.preventDefault();
      sendCursor(e.touches[0]);
      continueDrawing(e.touches[0]);
    }
  }, { passive: false });
  canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    endDrawing();
  }, { passive: false });

  // Tool selection handlers
  function updateToolSelection(selectedTool) {
    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.classList.remove('active');
    });
    const activeBtn = document.querySelector(`[data-tool="${selectedTool}"]`);
    if (activeBtn) activeBtn.classList.add('active');
    toolSelect.value = selectedTool;
    
    // Update cursor
    if (selectedTool === 'hand') {
      canvas.style.cursor = 'grab';
    } else {
      canvas.style.cursor = 'crosshair';
    }
  }

  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tool = btn.getAttribute('data-tool');
      updateToolSelection(tool);
    });
  });

  // UI bindings
  widthInput.addEventListener('input', () => { widthValue.textContent = widthInput.value; });
  undoBtn.addEventListener('click', () => window.AppWS.requestUndo());
  redoBtn.addEventListener('click', () => window.AppWS.requestRedo());
  zoomInBtn.addEventListener('click', () => zoomIn());
  zoomOutBtn.addEventListener('click', () => zoomOut());
  zoomResetBtn.addEventListener('click', () => resetZoom());

  // Mouse wheel zoom (zoom towards mouse position)
  canvasWrap.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    const oldZoom = state.zoom;
    const newZoom = Math.max(0.2, Math.min(5.0, state.zoom * delta));
    
    // Calculate mouse position relative to canvas top-left
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    // Adjust pan to zoom towards mouse position
    const zoomRatio = newZoom / oldZoom;
    state.panX = mouseX - (mouseX - state.panX) * zoomRatio;
    state.panY = mouseY - (mouseY - state.panY) * zoomRatio;
    state.zoom = newZoom;
    
    updateZoomTransform();
  }, { passive: false });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) window.AppWS.requestRedo(); else window.AppWS.requestUndo();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      window.AppWS.requestRedo();
    }
  });

  // Expose to websocket module
  window.AppCanvas = api;
  fitCanvasToDisplay();
  updateZoomTransform(); // Initialize zoom transform
  
  // Initialize cursor style
  updateToolSelection('brush');
})();


