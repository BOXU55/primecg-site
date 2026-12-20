/* PRIME CONSTRUCTION GROUP: the before/after sliders of the Our Work pages (stage 4). No library.
   Markup from tools/work.py: figure.ba > .ba-stage > two photos, a hidden range input and the handle. Until this script
   runs (or with JavaScript off) the photos sit one above the other, each with its caption; the range stays hidden.
   Here: the range is shown (keyboard: arrows, Page Up/Down, Home/End; screen readers read "Before / After" and the
   split), a mouse or pen moves the cut at once, and a finger moves it with a sideways drag or a tap, while an up or
   down swipe still scrolls the page (touch-action: pan-y in work.css). The cut follows the pointer under FIT's zoom:
   the position is the pointer's share of the photo's own on-screen width. Under that zoom browsers differ on the units
   of getBoundingClientRect (as site.js windowBox notes): Chromium gives the same units as the pointer's clientX, Safari
   divides them by the zoom. A full-window probe, measured once per press, gives the factor between the two. */
(function () {
  'use strict';
  var figs = document.querySelectorAll('figure.ba');
  for (var i = 0; i < figs.length; i++) init(figs[i]);

  function init(f) {
    var st = f.querySelector('.ba-stage'), r = f.querySelector('.ba-range');
    if (!st || !r || f.classList.contains('ba-on')) return;
    var id = null, touch = false, moved = false, x0 = 0, y0 = 0, s = 1;
    function set(v) {
      v = Math.max(0, Math.min(100, v));
      var n = Math.round(v);
      f.style.setProperty('--ba', (Math.round(v * 10) / 10) + '%');
      r.value = String(n);
      r.setAttribute('aria-valuetext', 'Before ' + n + '%, after ' + (100 - n) + '%');
    }
    // clientX times this is in getBoundingClientRect's units: 1 where the two agree (Chromium), 1 / zoom where the boxes
    // come unzoomed (Safari). The probe tells which: its width is about the window's in the first case, about the
    // window's divided by the zoom in the second (FIT only zooms down, so the two are apart; a scroll bar does not matter).
    function scale() {
      var z = parseFloat(document.documentElement.style.zoom) || 1, p, w;
      if (z === 1 || !(window.innerWidth > 0)) return 1;
      p = document.createElement('div');
      p.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;visibility:hidden;pointer-events:none';
      document.body.appendChild(p); w = p.getBoundingClientRect().width; document.body.removeChild(p);
      return w / window.innerWidth > (1 + 1 / z) / 2 ? 1 / z : 1;
    }
    function at(e) {
      var b = st.getBoundingClientRect();
      if (b.width > 0) set((e.clientX * s - b.left) / b.width * 100);
    }
    function end(e) {
      if (id !== e.pointerId) return;
      if (touch && !moved && e.type === 'pointerup') at(e);   // a tap moves the cut to the finger
      id = null;
      f.classList.remove('ba-drag');
    }
    r.addEventListener('input', function () { set(+r.value); });
    st.addEventListener('pointerdown', function (e) {
      if (!e.isPrimary || e.button > 0) return;
      id = e.pointerId; touch = e.pointerType === 'touch'; moved = false; x0 = e.clientX; y0 = e.clientY; s = scale();
      if (!touch) {
        e.preventDefault();                      // no text selection, no image drag
        try { r.focus({ preventScroll: true }); } catch (x) { r.focus(); }
        f.classList.add('ba-drag');
        at(e);
      }
      try { st.setPointerCapture(e.pointerId); } catch (x) {}
    });
    st.addEventListener('pointermove', function (e) {
      if (id !== e.pointerId) return;
      if (!moved && touch) {
        // a finger: wait for about 8 px of movement on the glass, then follow it only if it goes more sideways than
        // up or down; an up/down swipe is left to the browser, which scrolls the page
        var k = (window.visualViewport ? visualViewport.scale : 1) * (parseFloat(document.documentElement.style.zoom) || 1),
          dx = Math.abs(e.clientX - x0) * k, dy = Math.abs(e.clientY - y0) * k;
        if (dx < 8 && dy < 8) return;
        if (dy >= dx) { id = null; return; }
      }
      if (!moved) { moved = true; f.classList.add('ba-drag'); }
      at(e);
    });
    st.addEventListener('pointerup', end);
    st.addEventListener('pointercancel', end);  // the browser took the gesture for a scroll
    st.addEventListener('lostpointercapture', end);
    st.addEventListener('dragstart', function (e) { e.preventDefault(); });
    r.hidden = false;
    r.removeAttribute('tabindex');
    f.classList.add('ba-on');
    set(+r.value || 50);
  }
})();
