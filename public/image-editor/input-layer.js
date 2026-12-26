// Pen and touch input layer for the Image Editor (brushFlow brief, step 1: Input).
// The editor is a compiled app that reads browser pointer events itself. This file sits in front of it and
// cleans up what it receives, without changing the compiled editor:
//   1. Smooth fast strokes: a pen or mouse move is passed on as every in-between point the browser
//      collected (getCoalescedEvents), so a fast curve keeps its shape instead of becoming straight lines.
//   2. Steady pen pressure: sudden pressure jumps are smoothed, and a stray 0 while the pen is pressed
//      keeps the last pressure, so lines do not thin out or break.
//   3. Palm rejection: while a pen is touching or was just near the screen, touches (a resting palm) are
//      ignored. A finger alone still works when no pen is in use.
//   4. One tap, one press: the extra mouse events some browsers send after a pen or finger tap are dropped.
//   5. Lower delay with WebGL: the canvas asks for the browser's low-latency mode where it exists.
// Add ?input=off to the page address to turn this layer off for comparison.
(function () {
  'use strict';
  if (new URLSearchParams(location.search).get('input') === 'off') return;

  var CANVAS_ID = 'photocraft_canvas';
  var PEN_GRACE_MS = 350;     // touches stay ignored this long after the pen was last seen
  var COMPAT_MS = 600;        // mouse events this soon after a pen or touch press are duplicates
  var PRESSURE_EASE = 0.55;   // share of the new pressure reading used for each point (1 = no smoothing)
  var synthetic = new WeakSet();
  var penDown = false, penSeen = 0, lastNonMousePress = 0, tapX = -1e9, tapY = -1e9;
  var lastPressure = new Map();
  var stats = { moves: 0, pointsPassed: 0, touchesBlocked: 0, compatDropped: 0 };
  window.__cfInputLayer = stats;

  function isCanvas(target) { return target && target.id === CANVAS_ID; }
  function now() { return performance.now(); }

  function steady(e, raw) {
    if (e.pointerType !== 'pen') return raw;
    var prev = lastPressure.get(e.pointerId);
    if (!e.buttons) { lastPressure.delete(e.pointerId); return raw; }
    if (raw === 0 && prev !== undefined) return prev;     // stray zero while pressed
    var next = prev === undefined ? raw : prev + (raw - prev) * PRESSURE_EASE;
    lastPressure.set(e.pointerId, next);
    return next;
  }

  function copy(type, src, base) {
    var ev = new PointerEvent(type, {
      bubbles: true, cancelable: true, composed: true, view: window,
      pointerId: base.pointerId, pointerType: base.pointerType, isPrimary: base.isPrimary,
      clientX: src.clientX, clientY: src.clientY, screenX: src.screenX, screenY: src.screenY,
      button: base.button, buttons: base.buttons,
      pressure: steady(base, src.pressure), tangentialPressure: src.tangentialPressure,
      // In-between points can come without tilt or contact size; then the move's own values are used.
      tiltX: src.tiltX || src.tiltY ? src.tiltX : base.tiltX, tiltY: src.tiltX || src.tiltY ? src.tiltY : base.tiltY,
      twist: src.twist || base.twist,
      width: src.width > 1 ? src.width : base.width, height: src.height > 1 ? src.height : base.height,
      ctrlKey: base.ctrlKey, shiftKey: base.shiftKey, altKey: base.altKey, metaKey: base.metaKey
    });
    synthetic.add(ev);
    return ev;
  }

  // 1 and 2: pass on every in-between point, with steady pressure.
  addEventListener('pointermove', function (e) {
    if (synthetic.has(e) || !isCanvas(e.target)) return;
    if (e.pointerType === 'pen') penSeen = now();
    if (e.pointerType === 'touch') return;                 // touch gestures are handled below
    var points = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    var drawing = e.buttons !== 0;
    if (!drawing || (points.length <= 1 && e.pointerType !== 'pen')) return;
    if (!points.length) points = [e];
    e.stopImmediatePropagation();
    stats.moves++;
    for (var i = 0; i < points.length; i++) { stats.pointsPassed++; e.target.dispatchEvent(copy('pointermove', points[i], e)); }
  }, true);

  addEventListener('pointerdown', function (e) {
    if (synthetic.has(e) || !isCanvas(e.target)) return;
    if (e.pointerType === 'pen') { penDown = true; penSeen = now(); lastPressure.delete(e.pointerId); }
    if (e.pointerType !== 'mouse') { lastNonMousePress = now(); tapX = e.clientX; tapY = e.clientY; }
    if (e.pointerType === 'touch' && palmGuard()) { block(e); }
  }, true);
  function penEnd(e) {
    if (e.pointerType === 'pen') { penDown = false; penSeen = now(); lastPressure.delete(e.pointerId); }
    if (e.pointerType !== 'mouse') { lastNonMousePress = now(); tapX = e.clientX; tapY = e.clientY; }
  }
  addEventListener('pointerup', penEnd, true);
  addEventListener('pointercancel', penEnd, true);
  addEventListener('pointerover', function (e) { if (e.pointerType === 'pen') penSeen = now(); }, true);

  // 3: palm rejection. While the pen is down or was just seen, touches do not reach the editor.
  function palmGuard() { return penDown || now() - penSeen < PEN_GRACE_MS; }
  function block(e) { stats.touchesBlocked++; e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); }
  ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (type) {
    addEventListener(type, function (e) { if (isCanvas(e.target) && palmGuard()) block(e); }, { capture: true, passive: false });
  });
  ['pointermove', 'pointerup'].forEach(function (type) {
    addEventListener(type, function (e) { if (!synthetic.has(e) && e.pointerType === 'touch' && isCanvas(e.target) && palmGuard()) block(e); }, true);
  });

  // 4: one tap, one press. Mouse events copied from a pen or finger tap are dropped.
  ['mousedown', 'mouseup', 'mousemove', 'click'].forEach(function (type) {
    addEventListener(type, function (e) {
      if (!isCanvas(e.target)) return;
      // A copied mouse event says so in Chrome for touch; a pen's copy comes right after its tap, at the same spot.
      var caps = e.sourceCapabilities;
      var fromTap = (caps && caps.firesTouchEvents) || (now() - lastNonMousePress < COMPAT_MS && Math.abs(e.clientX - tapX) < 12 && Math.abs(e.clientY - tapY) < 12);
      if (fromTap && type !== 'click') { stats.compatDropped++; e.stopImmediatePropagation(); }
    }, true);
  });

  // 5: low-latency drawing for WebGL canvases (WebGPU has no such option, so it is left as it is).
  var getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, options) {
    if (this.id === CANVAS_ID && (kind === 'webgl2' || kind === 'webgl')) {
      options = Object.assign({ desynchronized: true }, options || {});
    }
    return getContext.call(this, kind, options);
  };
})();
