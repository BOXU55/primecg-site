/* PRIME CONSTRUCTION GROUP: 3D line drawings (house, plaza).
   Canvas 2D hidden-line renderer, no libraries. Markup contract: figure.drawing.d3 > .d3-stage[data-model] > .d3-fallback + .d3-pins */
(function () {
  'use strict';
  var doc = document;
  if (!window.requestAnimationFrame || !doc.querySelectorAll) return;
  var figs = doc.querySelectorAll('figure.d3');
  if (!figs.length) return;
  var probe = doc.createElement('canvas');
  if (!probe.getContext || !probe.getContext('2d')) return;

  var TAU = Math.PI * 2, ASPECT = 470 / 720;
  /* the opening turn: when a drawing first shows (and after a switch of model) it turns once by SWEEP radians over
     TURN_T seconds into the opening view, easing to a stop there, and then stays still until the visitor moves it, so
     it never moves by itself for more than 5 s (WCAG 2.2.2). Under reduced motion it does not turn at all. */
  var SWEEP = TAU / 3, TURN_T = 5;
  /* steering: a part that is pointed at (a key row or a pin) for DWELL ms with the pointer still, or for HOLD ms while
     the pointer keeps moving over it, or that is focused, turns to face the visitor, the short way. It does not turn
     when it is within FACE radians of its best view already, or when its best view would not show more of it (the
     visitor already sees at least MORE of what that view shows, measured at SAMPLE points along its lines). Parts whose
     lines face every way (R below R_ALL) never turn. Its lines are then traced from the bottom up over TRACE seconds. */
  var DWELL = 150, HOLD = 400, FACE = 0.42, MORE = 0.98, SAMPLE = 96, R_ALL = 0.12, TRACE = 0.9, COAST = 0.1;
  var BG = [22, 21, 23], GOLD = [184, 146, 94], GOLDL = [222, 175, 111], HOT = [255, 228, 176], GOLDS = rgb(GOLD);
  /* line styles [width, alpha]: 0 edge, 1 detail, 2 fine, 3 context, 4 grid, 5 shadow hatch */
  var ST = [[1.3, 1], [0.9, 0.72], [0.62, 0.5], [0.75, 0.42], [0.7, 0.3], [0.7, 0.4]];
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return !!(mq && mq.matches); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  /* the opening turn's progress (0 to 1) at time fraction s: starts at rest, quickest a third of the way, then eases
     out so speed and deceleration reach 0 together at the opening view (no snap, no overshoot) */
  function swing(s) { s = clamp(s, 0, 1); var u = 1 - s; return 1 - u * u * u * (1 + 3 * s); }
  /* angle in [-PI, PI): the short way round */
  function wrap(a) { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; }
  /* a steer of d radians over T seconds, starting at speed v: d*E(s) + v*T*G(s) with s = t / T. E starts at rest, is
     quickest a quarter of the way and eases to a stop (E' = 20 s (1-s)^3); G carries the speed the model already had
     (G(0) = 0, G'(0) = 1, G(1) = G'(1) = 0), so a new steer takes over from a running one without a jolt */
  function stE(s) { var u = 1 - s; return 1 - u * u * u * u * (1 + 4 * s); }
  function stG(s) { var u = 1 - s; return s * u * u * u; }
  function stEd(s) { var u = 1 - s; return 20 * s * u * u * u; }
  function stGd(s) { var u = 1 - s; return u * u * (1 - 4 * s); }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function centroid(P) {
    var c = [0, 0, 0], i;
    for (i = 0; i < P.length; i++) { c[0] += P[i][0]; c[1] += P[i][1]; c[2] += P[i][2]; }
    return [c[0] / P.length, c[1] / P.length, c[2] / P.length];
  }
  function newell(P) {
    var n = [0, 0, 0], i, a, b;
    for (i = 0; i < P.length; i++) {
      a = P[i]; b = P[(i + 1) % P.length];
      n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    return norm(n);
  }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgb(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }

  /* ---------------- model builder ---------------- */
  function Fr(o, U, V, N) { this.o = o; this.U = U; this.V = V; this.N = N; }
  Fr.prototype.p = function (u, v, t) {
    var o = this.o, U = this.U, V = this.V, N = this.N; t = t || 0;
    return [o[0] + U[0] * u + V[0] * v + N[0] * t, o[1] + U[1] * u + V[1] * v + N[1] * t, o[2] + U[2] * u + V[2] * v + N[2] * t];
  };
  var WORLD = new Fr([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);

  function Model() { this.V = []; this.objs = []; this.ground = []; this.anchors = {}; }
  var MP = Model.prototype;
  MP.v = function (p) { this.V.push(p[0], p[1], p[2]); return this.V.length / 3 - 1; };
  MP.face = function (poly, part, fill, c) {
    var n = newell(poly), m = centroid(poly), f, i;
    if (c && dot(n, sub(m, c)) < 0) n = [-n[0], -n[1], -n[2]];
    f = { vi: [], part: part, fill: fill, two: !c, segs: [], n: n, d: dot(n, poly[0]), c: m, poly: poly };
    for (i = 0; i < poly.length; i++) f.vi.push(this.v(poly[i]));
    for (i = 0; i < poly.length; i++) this.seg(f, poly[i], poly[(i + 1) % poly.length], 0);
    return f;
  };
  /* a segment always grows from its lower end, so the draw-in reads like construction */
  MP.seg = function (f, a, b, st, part) {
    var t, h;
    if (a[1] > b[1] + 1e-4 || (Math.abs(a[1] - b[1]) <= 1e-4 && a[0] + a[2] > b[0] + b[2])) { t = a; a = b; b = t; }
    h = Math.sin((a[0] + b[0]) * 1.9898 + (a[1] + b[1]) * 7.233 + (a[2] + b[2]) * 3.719) * 4375.5453;
    f.segs.push([this.v(a), this.v(b), st || 0, part == null ? f.part : part, h - Math.floor(h)]);
  };
  MP.solid = function (P, F, part, fp) {
    var c = centroid(P), o = { kind: 's', part: part, faces: [], pts: P }, i, poly;
    for (i = 0; i < F.length; i++) {
      poly = F[i].map(function (k) { return P[k]; });
      o.faces.push(this.face(poly, fp && fp[i] != null ? fp[i] : part, true, c));
    }
    this.objs.push(o);
    return o;
  };
  MP.panel = function (poly, part, fill) {
    var o = { kind: fill ? 'p' : 'w', part: part, faces: [this.face(poly, part, fill, null)], pts: poly };
    this.objs.push(o);
    return o.faces[0];
  };
  MP.box = function (fr, u0, u1, v0, v1, t0, t1, part, fp) {
    var P = [], i, o, f;
    for (i = 0; i < 8; i++) P.push(fr.p(i & 1 ? u1 : u0, i & 2 ? v1 : v0, i & 4 ? t1 : t0));
    o = this.solid(P, [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]], part, fp);
    f = o.faces;
    return { o: o, u0: f[0], u1: f[1], v0: f[2], v1: f[3], t0: f[4], t1: f[5] };
  };
  /* convex loft: similar rings scaled about one axis with a concave profile (trees, shrubs, snow) */
  MP.loft = function (cx, cz, sx, sz, rad, rings, apex, part, rot) {
    var P = [], F = [], n = rad.length, i, k, a, L, top = [], bot = [];
    for (k = 0; k < rings.length; k++) {
      for (i = 0; i < n; i++) {
        a = (rot || 0) + i / n * TAU;
        P.push([cx + Math.cos(a) * rad[i] * sx * rings[k][1], rings[k][0], cz + Math.sin(a) * rad[i] * sz * rings[k][1]]);
      }
    }
    for (i = 0; i < n; i++) bot.push(i);
    F.push(bot);
    for (k = 0; k < rings.length - 1; k++) for (i = 0; i < n; i++) F.push([k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i]);
    L = (rings.length - 1) * n;
    if (apex != null) {
      P.push([cx, apex, cz]);
      for (i = 0; i < n; i++) F.push([L + i, L + (i + 1) % n, P.length - 1]);
    } else {
      for (i = 0; i < n; i++) top.push(L + i);
      F.push(top);
    }
    return this.solid(P, F, part);
  };
  MP.g = function (part) {
    var f = { vi: [], part: part, fill: false, two: true, segs: [], ground: true };
    this.ground.push(f);
    return f;
  };
  /* helpers: line and rectangle on a frame plane, horizontal band round an axis-aligned box, ground polylines */
  MP.L = function (f, fr, t, u1, v1, u2, v2, st, part) { this.seg(f, fr.p(u1, v1, t), fr.p(u2, v2, t), st, part); };
  MP.R = function (f, fr, t, u1, v1, u2, v2, st, part) {
    this.L(f, fr, t, u1, v1, u2, v1, st, part); this.L(f, fr, t, u2, v1, u2, v2, st, part);
    this.L(f, fr, t, u2, v2, u1, v2, st, part); this.L(f, fr, t, u1, v2, u1, v1, st, part);
  };
  MP.band = function (b, x0, x1, z0, z1, y, st, part) {
    this.seg(b.t1, [x0, y, z1], [x1, y, z1], st, part); this.seg(b.t0, [x0, y, z0], [x1, y, z0], st, part);
    this.seg(b.u0, [x0, y, z0], [x0, y, z1], st, part); this.seg(b.u1, [x1, y, z0], [x1, y, z1], st, part);
  };
  MP.pl = function (f, pts, st, closed, dash) {
    var i, n = pts.length, a, b, L, k, dx, dz;
    for (i = 0; i < (closed ? n : n - 1); i++) {
      a = pts[i]; b = pts[(i + 1) % n];
      if (!dash) { this.seg(f, [a[0], 0, a[1]], [b[0], 0, b[1]], st); continue; }
      dx = b[0] - a[0]; dz = b[1] - a[1]; L = Math.sqrt(dx * dx + dz * dz);
      for (k = 0; k < L; k += dash * 1.7) {
        var e = Math.min(L, k + dash);
        this.seg(f, [a[0] + dx * k / L, 0, a[1] + dz * k / L], [a[0] + dx * e / L, 0, a[1] + dz * e / L], st);
      }
    }
  };
  MP.rect = function (f, x0, z0, x1, z1, st, dash) { this.pl(f, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], st, true, dash); };
  /* cast shadow on the ground: convex hull of the points pushed along the sun, hatched at 45 degrees */
  MP.shadow = function (pts, sun, gap) {
    var Q = pts.map(function (p) { return [p[0] - sun[0] * p[1], p[2] - sun[1] * p[1]]; }), H = [], f = this.g(9), c, i, n;
    Q.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var turn = function (o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); };
    [Q, Q.slice().reverse()].forEach(function (L) {
      var h = [];
      L.forEach(function (p) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); });
      h.pop(); H = H.concat(h);
    });
    n = H.length;
    var lo = 1e9, hi = -1e9;
    H.forEach(function (p) { lo = Math.min(lo, p[0] + p[1]); hi = Math.max(hi, p[0] + p[1]); });
    for (c = lo + gap / 2; c < hi; c += gap) {
      var t0 = -1e9, t1 = 1e9;
      for (i = 0; i < n; i++) {
        var a = H[i], b = H[(i + 1) % n], ex = b[0] - a[0], ez = b[1] - a[1];
        /* line x = t, z = c - t ; inside test: cross(edge, p - a) >= 0 for a CCW hull */
        var k0 = ex * (c - a[1]) + ez * a[0], k1 = -ex - ez;
        if (Math.abs(k1) < 1e-9) { if (k0 + 0 < 0) { t0 = 1; t1 = 0; } continue; }
        var tt = -k0 / k1;
        if (k1 > 0) t0 = Math.max(t0, tt); else t1 = Math.min(t1, tt);
      }
      if (t1 > t0) this.seg(f, [t0, 0, c - t0], [t1, 0, c - t1], 5);
    }
  };

  function groupSegs(f) {
    var g = null;
    f.segs.sort(function (a, b) { return (a[3] * 8 + a[2]) - (b[3] * 8 + b[2]); });
    f.groups = [];
    f.segs.forEach(function (s) {
      if (!g || g.part !== s[3] || g.st !== s[2]) { g = { part: s[3], st: s[2], s: [] }; f.groups.push(g); }
      g.s.push(s);
    });
  }
  /* separating plane for two convex, non-overlapping objects; oriented so A is on the negative side */
  function sepPlane(A, B) {
    var e = 2e-3, a = A.bb, b = B.bb, k, n, r;
    for (k = 0; k < 3; k++) {
      n = [0, 0, 0];
      if (a[3 + k] <= b[k] + e) { n[k] = 1; return [n[0], n[1], n[2], (a[3 + k] + b[k]) / 2]; }
      if (b[3 + k] <= a[k] + e) { n[k] = -1; return [n[0], n[1], n[2], -(b[3 + k] + a[k]) / 2]; }
    }
    r = facePlane(A, B, e);
    if (r) return r;
    r = facePlane(B, A, e);
    return r ? [-r[0], -r[1], -r[2], -r[3]] : null;
  }
  function facePlane(A, B, e) {
    var i, j, s, f, ok, n, d;
    for (i = 0; i < A.faces.length; i++) {
      f = A.faces[i];
      for (s = 1; s >= (A.kind === 's' ? 1 : -1); s -= 2) {
        n = [f.n[0] * s, f.n[1] * s, f.n[2] * s]; d = f.d * s; ok = true;
        for (j = 0; j < B.pts.length && ok; j++) if (dot(n, B.pts[j]) - d < -e) ok = false;
        if (ok) return [n[0], n[1], n[2], d];
      }
    }
    return null;
  }
  function basis(yaw, pitch, T, D) {
    var cp = Math.cos(pitch), sp = Math.sin(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
    return {
      C: [T[0] + D * cp * sy, T[1] + D * sp, T[2] + D * cp * cy],
      f: [-cp * sy, -sp, -cp * cy], r: [cy, 0, -sy], u: [-sy * sp, cp, -cy * sp]
    };
  }
  MP.done = function (cfg) {
    var objs = this.objs, N = objs.length, M = this, i, j, pts = [], b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], T, r = 0, k;
    objs.forEach(function (o, id) {
      var bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      o.id = id;
      o.pts.forEach(function (p) {
        for (var a = 0; a < 3; a++) { if (p[a] < bb[a]) bb[a] = p[a]; if (p[a] > bb[a + 3]) bb[a + 3] = p[a]; }
        pts.push(p);
      });
      o.bb = bb; o.c = [(bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2, (bb[2] + bb[5]) / 2];
      o.vi = [];
      o.faces.forEach(function (f) { f.vi.forEach(function (v) { o.vi.push(v); }); groupSegs(f); });
    });
    this.ground.forEach(function (f) {
      var P = [];
      f.segs.forEach(function (s) { P.push(M.P(s[0]), M.P(s[1])); });
      f.c = centroid(P);
      if (f.part && f.part < 9) P.forEach(function (p) { pts.push(p); });
    });
    for (k in this.anchors) pts.push(this.anchors[k]);
    pts.forEach(function (p) { for (var a = 0; a < 3; a++) { if (p[a] < b[a]) b[a] = p[a]; if (p[a] > b[a + 3]) b[a + 3] = p[a]; } });
    T = this.T = [(b[0] + b[3]) / 2, b[4] * 0.2, (b[2] + b[5]) / 2];
    pts.forEach(function (p) { var d = sub(p, T); r = Math.max(r, Math.sqrt(dot(d, d))); });
    this.rad = r; this.D = r * cfg.dist; this.pitch = cfg.pitch;
    /* site grid, centred on the model, drawn first and faded out radially */
    var gs = cfg.grid, L = Math.ceil(r * 1.25 / gs) * gs, gx = Math.round(T[0] / gs) * gs, gz = Math.round(T[2] / gs) * gs, gf = this.g(0);
    for (k = -L; k <= L + 1e-6; k += gs) {
      this.seg(gf, [gx + k, 0, gz - L], [gx + k, 0, gz + L], 4);
      this.seg(gf, [gx - L, 0, gz + k], [gx + L, 0, gz + k], 4);
    }
    this.ground.pop(); this.ground.unshift(gf); gf.c = [gx, 0, gz]; groupSegs(gf);
    this.ground.forEach(function (f) { if (f !== gf) groupSegs(f); });
    /* framing (extents over a full turn) and pairwise separating planes are computed by prep(),
       a few milliseconds per frame, so loading the model is never one long task */
    this.fpts = pts; this.fk = 0; this.fx = [0, 1e9, -1e9]; this.ex = null;
    this.PL = new Array(N * N);
    this.nosep = 0; this.plRow = 0;
    this.occ = [];
    objs.forEach(function (o) { if (o.kind !== 'w') o.faces.forEach(function (f) { M.occ.push(f); }); });
    this.cfg = cfg;
    this.views();
    return this;
  };
  /* best view of each part (yaw of the camera), from its geometry. Every line of the part looks outward from the main
     building (the largest solid): along its face normal on a wall or a panel (a two-sided panel is turned outward), or,
     for a line on a flat surface (a deck, the ground), along the direction from the building centre, because the
     building hides flat work behind it; flat work at roof height is seen from every side and looks nowhere. The mean
     of these directions, weighted by line length, is the part's best view. When they mostly cancel out (walls all
     round, a roof, planting everywhere: R below R_ALL) the part faces every way and has no best view (null).
     Also kept per part: the height range of the lines' lower ends, for the bottom-up trace, and, for a part with a best
     view, SAMPLE points spread evenly along its lines, for seen(). */
  MP.views = function () {
    var M = this, V = this.V, big = null, bv = -1, acc = {}, ls = {}, k;
    this.objs.forEach(function (o) {
      var b = o.bb, v = (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);
      if (o.kind === 's' && v > bv) { bv = v; big = o; }
    });
    var gx = (big.bb[0] + big.bb[3]) / 2, gz = (big.bb[2] + big.bb[5]) / 2, top = big.bb[4] - 0.5;
    function add(f, s) {
      var p = s[3], a = 3 * s[0], b = 3 * s[1], n = f.n, q, dx, dy, dz, L, mx, mz, ux, uz, l;
      if (!p || p > 8) return;
      q = acc[p] || (acc[p] = [0, 0, 0, 1e9, -1e9]);
      if (V[a + 1] < q[3]) q[3] = V[a + 1];
      if (V[a + 1] > q[4]) q[4] = V[a + 1];
      dx = V[b] - V[a]; dy = V[b + 1] - V[a + 1]; dz = V[b + 2] - V[a + 2]; L = Math.sqrt(dx * dx + dy * dy + dz * dz);
      mx = (V[a] + V[b]) / 2 - gx; mz = (V[a + 2] + V[b + 2]) / 2 - gz;
      q[2] += L;
      (ls[p] || (ls[p] = [])).push([f, s[0], s[1], L]);
      if (n && Math.abs(n[1]) < 0.7) {
        ux = n[0]; uz = n[2];
        if (f.two && ux * mx + uz * mz < 0) { ux = -ux; uz = -uz; }
      } else if ((V[a + 1] + V[b + 1]) / 2 >= top) return;
      else { ux = mx; uz = mz; }
      l = Math.sqrt(ux * ux + uz * uz);
      if (l < 1e-9) return;
      q[0] += L * ux / l; q[1] += L * uz / l;
    }
    function face(f) { for (var i = 0; i < f.segs.length; i++) add(f, f.segs[i]); }
    /* SAMPLE points at equal steps along the part's lines laid end to end: [face, line ends, position on the line, 1 / length] */
    function spread(L, tot) {
      var S = [], step = tot / SAMPLE, at = step / 2, run = 0, i, l;
      for (i = 0; i < L.length; i++) {
        l = L[i];
        for (; at < run + l[3]; at += step) S.push([l[0], l[1], l[2], (at - run) / l[3], 1 / l[3]]);
        run += l[3];
      }
      return S;
    }
    this.objs.forEach(function (o) { o.faces.forEach(face); });
    this.ground.forEach(face);
    this.view = {}; this.yr = {}; this.sp = {}; this.sv = {};
    for (k in acc) {
      var q = acc[k], R = Math.sqrt(q[0] * q[0] + q[1] * q[1]) / q[2];
      M.view[k] = R < R_ALL ? null : Math.atan2(q[0], q[1]);
      M.yr[k] = [q[3], Math.max(q[4] - q[3], 1e-6)];
      if (M.view[k] != null) M.sp[k] = spread(ls[k], q[2]);
    }
  };
  /* how much of part n (one with a best view) the visitor sees from camera yaw: the on-screen length of its lines that
     are on a face turned towards the camera and not hidden by a solid (ray-cast like the pins), estimated from its sample
     points. Something can stand in front of a part at its best view (a tree before the porch railing), so a turn is
     made only if it shows more of the part. Called once or twice per decision, never per frame; atView is cached. */
  MP.seen = function (n, yaw) {
    var S = this.sp[n], B = basis(yaw, this.pitch, this.T, this.D), C = B.C, V = this.V, tot = 0, i, q, f, a, b, t, x0, y0, x1, y1;
    function sx(i) { var x = V[i] - C[0], y = V[i + 1] - C[1], z = V[i + 2] - C[2]; return (x * B.r[0] + z * B.r[2]) / (x * B.f[0] + y * B.f[1] + z * B.f[2]); }
    function sy(i) { var x = V[i] - C[0], y = V[i + 1] - C[1], z = V[i + 2] - C[2]; return (x * B.u[0] + y * B.u[1] + z * B.u[2]) / (x * B.f[0] + y * B.f[1] + z * B.f[2]); }
    for (i = 0; i < S.length; i++) {
      q = S[i]; f = q[0]; a = 3 * q[1]; b = 3 * q[2]; t = q[3];
      if (!f.two && dot(f.n, C) - f.d <= 0) continue;
      if (occluded(this, C, [V[a] + (V[b] - V[a]) * t, V[a + 1] + (V[b + 1] - V[a + 1]) * t, V[a + 2] + (V[b + 2] - V[a + 2]) * t])) continue;
      x0 = sx(a); y0 = sy(a); x1 = sx(b); y1 = sy(b);
      tot += Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) * q[4];
    }
    return tot;
  };
  MP.atView = function (n) { return this.sv[n] != null ? this.sv[n] : (this.sv[n] = this.seen(n, this.view[n])); };
  MP.prep = function (ms) {
    var objs = this.objs, N = objs.length, t0 = performance.now(), i, j, pts = this.fpts, e = this.fx;
    while (this.fk < 72) {
      var B = basis(this.fk++ / 72 * TAU, this.pitch, this.T, this.D);
      for (i = 0; i < pts.length; i++) {
        var v = sub(pts[i], B.C), z = dot(v, B.f), x = dot(v, B.r) / z, y = dot(v, B.u) / z;
        if (Math.abs(x) > e[0]) e[0] = Math.abs(x);
        if (y < e[1]) e[1] = y;
        if (y > e[2]) e[2] = y;
      }
      if (performance.now() - t0 > ms) return false;
    }
    if (!this.ex) { this.ex = e; this.fpts = null; }
    while (this.plRow < N) {
      i = this.plRow++;
      for (j = i + 1; j < N; j++) {
        this.PL[i * N + j] = sepPlane(objs[i], objs[j]);
        if (!this.PL[i * N + j]) this.nosep++;
      }
      if (performance.now() - t0 > ms) break;
    }
    return (this.ready = this.plRow >= N);
  };
  MP.P = function (i) { var V = this.V; return [V[3 * i], V[3 * i + 1], V[3 * i + 2]]; };

  /* ---------------- HOUSE (parts: 1 roof, 2 siding, 3 windows, 4 railings, 5 decks, 6 fence, 7 landscaping, 8 concrete) ---------------- */
  function buildHouse() {
    var m = new Model(), W = WORLD, i, y, s, u, z, x;
    var X = 16, Z = 18, F = 2.5, H = 20.5, E = 18, R = 33.9, k = (R - H) / E, GZ = Z + 0.7;
    /* 8 foundation */
    var fd = m.box(W, -X - 0.25, X + 0.25, 0, F, -Z - 0.25, Z + 0.25, 8);
    m.band(fd, -X - 0.25, X + 0.25, -Z - 0.25, Z + 0.25, F - 0.4, 1, 8);
    /* 2 walls, lap siding, corner boards, frieze */
    var wl = m.box(W, -X, X, F, H, -Z, Z, 2);
    for (y = F + 0.8; y < H - 0.9; y += 0.8) m.band(wl, -X, X, -Z, Z, y, 2, 2);
    m.band(wl, -X, X, -Z, Z, H - 0.6, 1, 2);
    [[wl.t1, -X + 0.5, Z, 1], [wl.t1, X - 0.5, Z, 1], [wl.t0, -X + 0.5, -Z, 1], [wl.t0, X - 0.5, -Z, 1]].forEach(function (c) {
      m.seg(c[0], [c[1], F, c[2]], [c[1], H, c[2]], 1);
    });
    [[wl.u0, -X, -Z + 0.5], [wl.u0, -X, Z - 0.5], [wl.u1, X, -Z + 0.5], [wl.u1, X, Z - 0.5]].forEach(function (c) {
      m.seg(c[0], [c[1], F, c[2]], [c[1], H, c[2]], 1);
    });
    /* 1 roof: gable prism, gables are siding (2), slopes are shingles (1) */
    var rf = m.solid([[-E, H, -GZ], [E, H, -GZ], [0, R, -GZ], [-E, H, GZ], [E, H, GZ], [0, R, GZ]],
      [[0, 1, 2], [3, 4, 5], [0, 2, 5, 3], [1, 2, 5, 4], [0, 1, 4, 3]], 1, [2, 2, 1, 1, 1]);
    var gB = rf.faces[0], gF = rf.faces[1], sL = rf.faces[2], sR = rf.faces[3], NC = 15;
    for (i = 1; i < NC; i++) {
      s = i / NC; y = H + s * (R - H); u = E * (1 - s);
      m.seg(sL, [-u, y, -GZ], [-u, y, GZ], 2); m.seg(sR, [u, y, -GZ], [u, y, GZ], 2);
    }
    for (i = 0; i < NC; i++) {
      var y0 = H + i / NC * (R - H), y1 = H + (i + 1) / NC * (R - H), u0 = E * (1 - i / NC), u1 = E * (1 - (i + 1) / NC);
      for (z = -GZ + (i % 2 ? 1.6 : 3.2); z < GZ - 0.6; z += 3.2) {
        m.seg(sL, [-u0, y0, z], [-u1, y1, z], 2); m.seg(sR, [u0, y0, z], [u1, y1, z], 2);
      }
    }
    s = 0.972; y = H + s * (R - H); u = E * (1 - s);
    m.seg(sL, [-u, y, -GZ], [-u, y, GZ], 1); m.seg(sR, [u, y, -GZ], [u, y, GZ], 1);
    [GZ - 0.45, -GZ + 0.45].forEach(function (zz) {
      m.seg(sL, [-E, H, zz], [0, R, zz], 1); m.seg(sR, [E, H, zz], [0, R, zz], 1);
    });
    [[gF, GZ], [gB, -GZ]].forEach(function (g) {
      var f = g[0], zz = g[1], hw;
      for (y = H + 0.8; y < R - 1.4; y += 0.8) {
        hw = (R - y) / k - 0.35;
        if (y > H + 5.6 && y < H + 8.4) { m.seg(f, [-hw, y, zz], [-1.8, y, zz], 2, 2); m.seg(f, [1.8, y, zz], [hw, y, zz], 2, 2); }
        else m.seg(f, [-hw, y, zz], [hw, y, zz], 2, 2);
      }
      m.seg(f, [-1.6, H + 5.8, zz], [1.6, H + 5.8, zz], 1, 2); m.seg(f, [-1.6, H + 8.2, zz], [1.6, H + 8.2, zz], 1, 2);
      m.seg(f, [-1.6, H + 5.8, zz], [-1.6, H + 8.2, zz], 1, 2); m.seg(f, [1.6, H + 5.8, zz], [1.6, H + 8.2, zz], 1, 2);
      for (y = H + 6.2; y < H + 8; y += 0.4) m.seg(f, [-1.3, y, zz], [1.3, y, zz], 2, 2);
    });
    /* gutters and downspouts (1) */
    m.box(W, -E - 0.45, -E, H - 0.45, H + 0.05, -GZ, GZ, 1);
    m.box(W, E, E + 0.45, H - 0.45, H + 0.05, -GZ, GZ, 1);
    m.box(W, X + 0.3, X + 0.65, 0.3, H - 0.7, Z - 1.1, Z - 0.75, 1);
    m.box(W, -X - 0.65, -X - 0.3, 0.3, H - 0.7, -Z + 0.75, -Z + 1.1, 1);
    /* brick chimney sitting on the right slope (1) */
    var ys = function (xx) { return R - xx * k; }, c0 = 7.2, c1 = 10.2, q0 = -7, q1 = -4, top = R + 3.1, row = 0;
    var ch = m.solid([[c0, ys(c0), q0], [c1, ys(c1), q0], [c1, ys(c1), q1], [c0, ys(c0), q1], [c0, top, q0], [c1, top, q0], [c1, top, q1], [c0, top, q1]],
      [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], 1);
    var fz0 = ch.faces[2], fx1 = ch.faces[3], fz1 = ch.faces[4], fx0 = ch.faces[5];
    for (y = ys(c1) + 0.5; y < top - 0.2; y += 0.5, row++) {
      var xa = Math.max(c0, (R - y) / k);
      if (xa < c1 - 0.05) { m.seg(fz0, [xa, y, q0], [c1, y, q0], 2); m.seg(fz1, [xa, y, q1], [c1, y, q1], 2); }
      m.seg(fx1, [c1, y, q0], [c1, y, q1], 2);
      if (y > ys(c0)) m.seg(fx0, [c0, y, q0], [c0, y, q1], 2);
      if (y > ys(c0) + 0.5) {
        for (x = c0 + (row % 2 ? 0.75 : 1.5); x < c1 - 0.2; x += 1.5) { m.seg(fz0, [x, y - 0.5, q0], [x, y, q0], 2); m.seg(fz1, [x, y - 0.5, q1], [x, y, q1], 2); }
        for (z = q0 + (row % 2 ? 0.75 : 1.5); z < q1 - 0.2; z += 1.5) { m.seg(fx0, [c0, y - 0.5, z], [c0, y, z], 2); m.seg(fx1, [c1, y - 0.5, z], [c1, y, z], 2); }
      }
    }
    m.box(W, c0 - 0.3, c1 + 0.3, top, top + 0.45, q0 - 0.3, q1 + 0.3, 1);
    m.box(W, 8.2, 9.2, top + 0.45, top + 1.3, -6, -5, 1);
    /* 3 windows: every lower window sits under an upper one, on all four walls */
    var FR = [new Fr([0, 0, Z], [1, 0, 0], [0, 1, 0], [0, 0, 1]), new Fr([0, 0, -Z], [-1, 0, 0], [0, 1, 0], [0, 0, -1]),
      new Fr([-X, 0, 0], [0, 0, 1], [0, 1, 0], [-1, 0, 0]), new Fr([X, 0, 0], [0, 0, -1], [0, 1, 0], [1, 0, 0])];
    function win(fr, uc, vb, w, h) {
      var b = m.box(fr, uc - w / 2, uc + w / 2, vb, vb + h, 0, 0.3, 3), f = b.t1, t = 0.3, i0 = 0.35, mid = vb + h * 0.5;
      var pw = (w - 2 * i0) / 2, d = Math.min(0.9, pw * 0.38), gx = uc - w / 2 + i0 + pw * 0.22, gy = mid + 0.4;
      m.R(f, fr, t, uc - w / 2 + i0, vb + i0, uc + w / 2 - i0, vb + h - i0, 1);
      m.L(f, fr, t, uc, vb + i0, uc, vb + h - i0, 1);
      m.L(f, fr, t, uc - w / 2 + i0, mid, uc + w / 2 - i0, mid, 1);
      m.L(f, fr, t, gx, gy, gx + d, gy + d, 2); m.L(f, fr, t, gx + d * 0.5, gy, gx + d * 1.5, gy + d, 2);
      m.box(fr, uc - w / 2 - 0.35, uc + w / 2 + 0.35, vb - 0.3, vb, 0, 0.55, 3);
    }
    [0, 1].forEach(function (w) { [-9.5, 9.5].forEach(function (uc) { win(FR[w], uc, 5.2, 6, 4.4); win(FR[w], uc, 12.4, 5, 5.4); }); });
    [2, 3].forEach(function (w) { [-8, 8].forEach(function (uc) { win(FR[w], uc, 5.2, 3.4, 4.4); win(FR[w], uc, 12.4, 3.4, 5.4); }); });
    var f0 = FR[0], db = m.box(f0, -1.7, 1.7, F, F + 7.1, 0, 0.3, 3), df = db.t1;
    m.R(df, f0, 0.3, -1.2, F + 4.3, 1.2, F + 6.6, 1); m.L(df, f0, 0.3, 0, F + 4.3, 0, F + 6.6, 2);
    m.R(df, f0, 0.3, -1.2, F + 0.5, -0.15, F + 3.7, 2); m.R(df, f0, 0.3, 0.15, F + 0.5, 1.2, F + 3.7, 2);
    m.L(df, f0, 0.3, 1.0, F + 3.95, 1.4, F + 3.95, 1);
    m.box(f0, -2.6, 2.6, F + 7.45, F + 7.8, 0, 1.6, 3);
    var f1 = FR[1], bdr = m.box(f1, -3, 3, F, F + 6.9, 0, 0.25, 3), bf = bdr.t1;
    m.L(bf, f1, 0.25, 0, F + 0.2, 0, F + 6.7, 1);
    m.R(bf, f1, 0.25, -2.65, F + 0.35, -0.25, F + 6.55, 2); m.R(bf, f1, 0.25, 0.25, F + 0.35, 2.65, F + 6.55, 2);
    /* 5 front porch and steps, back deck */
    var pz0 = Z + 0.25, pz1 = Z + 7, px0 = -15, px1 = 6, pd = 2.4;
    var dk = m.box(W, px0, px1, 0, pd, pz0, pz1, 5);
    for (z = pz0 + 0.55; z < pz1 - 0.1; z += 0.55) m.seg(dk.v1, [px0, pd, z], [px1, pd, z], 2);
    for (x = px0 + 0.5; x < px1 - 0.1; x += 0.5) m.seg(dk.t1, [x, 0.15, pz1], [x, pd - 0.45, pz1], 2);
    for (z = pz0 + 0.5; z < pz1 - 0.1; z += 0.5) { m.seg(dk.u0, [px0, 0.15, z], [px0, pd - 0.45, z], 2); m.seg(dk.u1, [px1, 0.15, z], [px1, pd - 0.45, z], 2); }
    m.seg(dk.t1, [px0, pd - 0.4, pz1], [px1, pd - 0.4, pz1], 1);
    m.seg(dk.u0, [px0, pd - 0.4, pz0], [px0, pd - 0.4, pz1], 1); m.seg(dk.u1, [px1, pd - 0.4, pz0], [px1, pd - 0.4, pz1], 1);
    var st1 = m.box(W, -2.6, 2.6, 0, 1.6, pz1, pz1 + 1.1, 5), st2 = m.box(W, -2.6, 2.6, 0, 0.8, pz1 + 1.1, pz1 + 2.2, 5);
    m.seg(st1.t1, [-2.6, 1.3, pz1 + 1.1], [2.6, 1.3, pz1 + 1.1], 2); m.seg(st2.t1, [-2.6, 0.5, pz1 + 2.2], [2.6, 0.5, pz1 + 2.2], 2);
    var bz0 = -Z - 6.25, bz1 = -Z - 0.25, bh = 1.3, bk = m.box(W, -9, 9, 0, bh, bz0, bz1, 5);
    for (z = bz0 + 0.55; z < bz1 - 0.1; z += 0.55) m.seg(bk.v1, [-9, bh, z], [9, bh, z], 2);
    m.seg(bk.t0, [-9, bh - 0.35, bz0], [9, bh - 0.35, bz0], 1);
    m.box(W, -2.6, 2.6, 0, 0.65, bz0 - 1.1, bz0, 5);
    /* 4 porch railings: posts, top rails, balusters */
    var RT = pd + 3.0, PT = pd + 3.4, fz = pz1 - 0.2, bzp = pz0 + 0.2, lx = px0 + 0.2, rx = px1 - 0.2;
    function post(px, pz) { m.box(W, px - 0.2, px + 0.2, pd, PT, pz - 0.2, pz + 0.2, 4); }
    function run(ax, az, bx, bz) {
      var along = Math.abs(az - bz) < 1e-6, a0 = (along ? ax : az) + 0.2, a1 = (along ? bx : bz) - 0.2, c = along ? az : ax, f, a;
      var P = function (q, yy) { return along ? [q, yy, c] : [c, yy, q]; };
      if (along) m.box(W, a0, a1, RT - 0.25, RT, c - 0.14, c + 0.14, 4);
      else m.box(W, c - 0.14, c + 0.14, RT - 0.25, RT, a0, a1, 4);
      f = m.panel([P(a0, pd + 0.2), P(a1, pd + 0.2), P(a1, RT - 0.25), P(a0, RT - 0.25)], 4, false);
      for (a = a0 + 0.42; a < a1 - 0.12; a += 0.42) m.seg(f, P(a, pd + 0.2), P(a, RT - 0.25), 1);
    }
    [lx, -8.9, -2.8, 2.8, rx].forEach(function (px) { post(px, fz); });
    post(lx, bzp); post(rx, bzp);
    run(lx, fz, -8.9, fz); run(-8.9, fz, -2.8, fz); run(2.8, fz, rx, fz);
    run(lx, bzp, lx, fz); run(rx, bzp, rx, fz);
    /* 6 rectangular board fence round the back yard, with a double gate across the driveway */
    var FH = 5.8, posts = {};
    function fpost(px, pz) {
      var key = px.toFixed(2) + ',' + pz.toFixed(2);
      if (posts[key]) return;
      posts[key] = 1;
      m.box(W, px - 0.22, px + 0.22, 0, FH + 0.45, pz - 0.22, pz + 0.22, 6);
    }
    function bay(ax, az, bx, bz, gate) {
      var along = Math.abs(az - bz) < 1e-6, lo = (along ? Math.min(ax, bx) : Math.min(az, bz)) + 0.22,
        hi = (along ? Math.max(ax, bx) : Math.max(az, bz)) - 0.22, c = along ? az : ax, a, mid = (lo + hi) / 2;
      var P = function (q, yy) { return along ? [q, yy, c] : [c, yy, q]; };
      var f = m.panel([P(lo, 0.15), P(hi, 0.15), P(hi, FH), P(lo, FH)], 6, true);
      for (a = lo + 0.55; a < hi - 0.12; a += 0.55) m.seg(f, P(a, 0.15), P(a, FH), 2);
      m.seg(f, P(lo, 1), P(hi, 1), 1); m.seg(f, P(lo, FH - 0.7), P(hi, FH - 0.7), 1);
      if (gate) { m.seg(f, P(mid, 0.15), P(mid, FH), 1); m.seg(f, P(lo, 1), P(mid, FH - 0.7), 1); m.seg(f, P(hi, 1), P(mid, FH - 0.7), 1); }
    }
    function frun(x0, z0, x1, z1, n) {
      for (var q = 0; q <= n; q++) fpost(x0 + (x1 - x0) * q / n, z0 + (z1 - z0) * q / n);
      for (q = 0; q < n; q++) bay(x0 + (x1 - x0) * q / n, z0 + (z1 - z0) * q / n, x0 + (x1 - x0) * (q + 1) / n, z0 + (z1 - z0) * (q + 1) / n);
    }
    var FX = 27.5, FZ0 = 4, FZ1 = -34, hx = X + 0.25 + 0.22, lm = (-FX - hx) / 2;
    [hx, FX, -hx, lm, -FX].forEach(function (px) { fpost(px, FZ0); });
    bay(hx, FZ0, FX, FZ0, true);
    bay(-FX, FZ0, lm, FZ0); bay(lm, FZ0, -hx, FZ0);
    frun(FX, FZ0, FX, FZ1, 5); frun(FX, FZ1, -FX, FZ1, 7); frun(-FX, FZ1, -FX, FZ0, 5);
    /* 7 landscaping: low-poly trees and shrubs */
    var HEX = [1, 1, 1, 1, 1, 1];
    function rad(n, seed, amp) { var r = []; for (var q = 0; q < n; q++) r.push(1 + amp * Math.sin(q * 2.39 + seed)); return r; }
    function tree(tx, tz, th, cr, chh, seed) {
      m.loft(tx, tz, 0.45, 0.45, HEX, [[0, 1], [th, 1]], null, 7);
      m.loft(tx, tz, cr, cr, rad(8, seed, 0.07), [[th, 0.42], [th + chh * 0.25, 0.92], [th + chh * 0.55, 1], [th + chh * 0.8, 0.74]], th + chh, 7, seed);
    }
    function conifer(tx, tz, cr, hh) {
      m.loft(tx, tz, 0.4, 0.4, HEX, [[0, 1], [2, 1]], null, 7);
      m.loft(tx, tz, cr, cr, rad(7, 1, 0.05), [[2, 1], [2 + hh * 0.45, 0.6]], 2 + hh, 7, 0.4);
    }
    function shrub(sx, sz, r, hh, seed) {
      m.loft(sx, sz, r, r, rad(7, seed, 0.06), [[0, 1], [hh * 0.45, 0.9], [hh * 0.8, 0.55]], hh, 7, seed);
    }
    tree(-21, 25, 5, 5, 10, 0.3); tree(-17.5, -25, 5.5, 5.2, 11, 1.7); conifer(20, -25.5, 3.4, 13);
    shrub(9.3, 20.2, 1.35, 2.3, 0.5); shrub(13.2, 20.3, 1.5, 2.6, 2.1);
    shrub(-4.2, 30, 0.9, 1.5, 1.2); shrub(4.2, 30, 0.9, 1.5, 3.3);
    shrub(-6, -31.3, 1.3, 2.2, 0.9); shrub(0, -31.6, 1.4, 2.4, 2.6); shrub(6, -31.3, 1.3, 2.2, 4.1);
    /* ground: garden beds (7), driveway and walkway (8), street context (0) */
    var g7 = m.g(7), g8 = m.g(8), g0 = m.g(0);
    m.pl(g7, [[6.4, Z + 0.25], [6.4, 21.6], [9.5, 22.4], [13.5, 22.3], [16.25, 21.4], [16.25, Z + 0.25]], 1, false);
    m.rect(g7, -10, -33.4, 10, -29.4, 1);
    [[-21, 25, 2.2], [-17.5, -25, 2.4], [20, -25.5, 2.5]].forEach(function (t) {
      var pts = [];
      for (var q = 0; q < 8; q++) pts.push([t[0] + Math.cos(q / 8 * TAU) * t[2], t[1] + Math.sin(q / 8 * TAU) * t[2]]);
      m.pl(g7, pts, 1, true);
    });
    m.rect(g8, 17.6, 4.4, 26.6, 32.5, 1);
    for (z = 11.4; z < 31; z += 7) m.seg(g8, [17.6, 0, z], [26.6, 0, z], 2);
    m.rect(g8, -2, pz1 + 2.2, 2, 32, 1);
    for (z = pz1 + 3.8; z < 31.9; z += 1.6) m.seg(g8, [-2, 0, z], [2, 0, z], 2);
    m.rect(g0, -29, -35.5, 29, 32.5, 3, 1.4);
    m.pl(g0, [[-44, 33.5], [44, 33.5]], 3); m.pl(g0, [[-44, 37.4], [44, 37.4]], 3); m.pl(g0, [[-44, 38.2], [44, 38.2]], 3);
    for (x = -42; x <= 42; x += 6) m.seg(g0, [x, 0, 33.5], [x, 0, 37.4], 3);
    m.shadow([[-X, H, -Z], [X, H, -Z], [-X, H, Z], [X, H, Z], [-X, 0, -Z], [X, 0, -Z], [-X, 0, Z], [X, 0, Z], [0, R, -GZ], [0, R, GZ], [c1, top, q0], [c1, top, q1]], [-0.42, 0.32], 1.5);
    /* pin anchors (slightly proud of their surfaces) */
    /* pin anchors (slightly proud of their surfaces); aoff: screen offset in px, away from the model centre,
       for small parts, so the pin sits beside the part and a leader line points at it */
    m.anchors = {
      1: [0, R + 0.9, 7], 2: [X + 0.5, 11, -1], 3: [9.5, 15.1, Z + 0.75], 4: [lx, PT + 0.3, fz + 0.3],
      5: [-6, 1.3, pz1 + 0.3], 6: [FX, FH + 0.9, -15], 7: [-21, 15.7, 25], 8: [22.1, 0.3, 21]
    };
    m.aoff = { 3: 24, 4: 30, 5: 30, 7: 30 };
    return m.done({ pitch: 0.42, dist: 3.1, grid: 4, yaw: 0.5, order: [8, 2, 3, 1, 5, 4, 6, 7] });
  }

  /* ---------------- PLAZA (parts: 1 flat roof, 2 envelope caulking, 3 units, 4 parking & concrete, 5 fence, 6 snow) ---------------- */
  function buildPlaza() {
    var m = new Model(), W = WORLD, x, z, y, i;
    var X = 44, Z0 = -46, Z1 = -10, H = 18, PH = 21;
    var bd = m.box(W, -X, X, 0, H, Z0, Z1, 2, [2, 2, 2, 1, 2, 2]);
    [11.6, 15.9].forEach(function (yy) { m.band(bd, -X, X, Z0, Z1, yy, 1, 2); });
    for (x = -X + 11; x < X - 1; x += 11) m.seg(bd.t0, [x, 0, Z0], [x, H, Z0], 2);
    for (z = Z0 + 9; z < Z1 - 1; z += 9) { m.seg(bd.u0, [-X, 0, z], [-X, H, z], 2); m.seg(bd.u1, [X, 0, z], [X, H, z], 2); }
    [-22, 0, 22].forEach(function (xx) { m.seg(bd.t1, [xx - 0.18, 0.5, Z1], [xx - 0.18, H, Z1], 1); m.seg(bd.t1, [xx + 0.18, 0.5, Z1], [xx + 0.18, H, Z1], 1); });
    for (z = Z0 + 5; z < Z1 - 1; z += 5) m.seg(bd.v1, [-X + 0.8, H, z], [X - 0.8, H, z], 2, 1);
    [[-22, -28], [22, -28]].forEach(function (p) {
      m.seg(bd.v1, [p[0] - 0.7, H, p[1]], [p[0] + 0.7, H, p[1]], 1, 1); m.seg(bd.v1, [p[0], H, p[1] - 0.7], [p[0], H, p[1] + 0.7], 1, 1);
    });
    /* 1 parapets with coping, rooftop units, hatch */
    var pf = m.box(W, -X, X, H, PH, Z1 - 0.8, Z1, 1), pb = m.box(W, -X, X, H, PH, Z0, Z0 + 0.8, 1),
      pL = m.box(W, -X, -X + 0.8, H, PH, Z0 + 0.8, Z1 - 0.8, 1), pR = m.box(W, X - 0.8, X, H, PH, Z0 + 0.8, Z1 - 0.8, 1);
    m.seg(pf.t1, [-X, PH - 0.4, Z1], [X, PH - 0.4, Z1], 1); m.seg(pb.t0, [-X, PH - 0.4, Z0], [X, PH - 0.4, Z0], 1);
    m.seg(pL.u0, [-X, PH - 0.4, Z0 + 0.8], [-X, PH - 0.4, Z1 - 0.8], 1); m.seg(pR.u1, [X, PH - 0.4, Z0 + 0.8], [X, PH - 0.4, Z1 - 0.8], 1);
    [-22, 0, 22].forEach(function (xx) { m.seg(pf.t1, [xx - 0.18, H, Z1], [xx - 0.18, PH, Z1], 1, 2); m.seg(pf.t1, [xx + 0.18, H, Z1], [xx + 0.18, PH, Z1], 1, 2); });
    function rtu(cx, cz, w, d, h) {
      var b = m.box(W, cx - w / 2, cx + w / 2, H, H + h, cz - d / 2, cz + d / 2, 1), yy, q, r = Math.min(w, d) * 0.3, fx = cx + w * 0.2, pts = [];
      for (yy = H + 0.6; yy < H + h - 0.4; yy += 0.42) {
        m.seg(b.t1, [cx - w / 2 + 0.4, yy, cz + d / 2], [cx - 0.3, yy, cz + d / 2], 2); m.seg(b.t0, [cx - w / 2 + 0.4, yy, cz - d / 2], [cx - 0.3, yy, cz - d / 2], 2);
        m.seg(b.u0, [cx - w / 2, yy, cz - d / 2 + 0.4], [cx - w / 2, yy, cz + d / 2 - 0.4], 2); m.seg(b.u1, [cx + w / 2, yy, cz - d / 2 + 0.4], [cx + w / 2, yy, cz + d / 2 - 0.4], 2);
      }
      m.seg(b.t1, [cx + 0.2, H + 0.4, cz + d / 2], [cx + 0.2, H + h - 0.3, cz + d / 2], 1);
      for (q = 0; q < 10; q++) pts.push([fx + Math.cos(q / 10 * TAU) * r, H + h, cz + Math.sin(q / 10 * TAU) * r]);
      for (q = 0; q < 10; q++) m.seg(b.v1, pts[q], pts[(q + 1) % 10], 1);
      m.seg(b.v1, [fx - r, H + h, cz], [fx + r, H + h, cz], 2); m.seg(b.v1, [fx, H + h, cz - r], [fx, H + h, cz + r], 2);
    }
    rtu(-22, -31, 7, 5, 3.4); rtu(2, -26, 6, 4.6, 3); rtu(24, -34, 7, 5, 3.4);
    var hb = m.box(W, -8, -5.5, H, H + 0.9, -40, -37.5, 1);
    m.seg(hb.v1, [-8, H + 0.9, -38.75], [-5.5, H + 0.9, -38.75], 2);
    /* 3 four storefront units; 2 caulked joints round each frame; signs and back service doors */
    var zf = Z1 + 0.35;
    [-33, -11, 11, 33].forEach(function (cx) {
      var sb = m.box(W, cx - 8, cx + 8, 0.5, 10.2, Z1, zf, 3), f = sb.t1;
      m.seg(f, [cx - 8, 8.4, zf], [cx + 8, 8.4, zf], 1);
      [-4.8, -1.6, 1.6, 4.8].forEach(function (d) { m.seg(f, [cx + d, 0.5, zf], [cx + d, 10.2, zf], 1); });
      m.seg(f, [cx - 1.25, 0.5, zf], [cx - 1.25, 8.0, zf], 2); m.seg(f, [cx + 1.25, 0.5, zf], [cx + 1.25, 8.0, zf], 2);
      m.seg(f, [cx - 1.25, 8.0, zf], [cx + 1.25, 8.0, zf], 2); m.seg(f, [cx, 0.5, zf], [cx, 8.0, zf], 2);
      m.seg(f, [cx - 0.5, 3.8, zf], [cx - 0.5, 5.2, zf], 1); m.seg(f, [cx + 0.5, 3.8, zf], [cx + 0.5, 5.2, zf], 1);
      m.seg(f, [cx - 8, 1.6, zf], [cx - 1.6, 1.6, zf], 2); m.seg(f, [cx + 1.6, 1.6, zf], [cx + 8, 1.6, zf], 2);
      [-6.4, 3.2].forEach(function (d) {
        m.seg(f, [cx + d - 0.9, 4.6, zf], [cx + d + 0.2, 6.6, zf], 2); m.seg(f, [cx + d - 0.3, 4.6, zf], [cx + d + 0.8, 6.6, zf], 2);
      });
      m.seg(bd.t1, [cx - 8.3, 0.5, Z1], [cx - 8.3, 10.5, Z1], 1, 2); m.seg(bd.t1, [cx + 8.3, 0.5, Z1], [cx + 8.3, 10.5, Z1], 1, 2);
      m.seg(bd.t1, [cx - 8.3, 10.5, Z1], [cx + 8.3, 10.5, Z1], 1, 2);
      m.seg(bd.t1, [cx - 6, 12.5, Z1], [cx + 6, 12.5, Z1], 1, 3); m.seg(bd.t1, [cx - 6, 15.1, Z1], [cx + 6, 15.1, Z1], 1, 3);
      m.seg(bd.t1, [cx - 6, 12.5, Z1], [cx - 6, 15.1, Z1], 1, 3); m.seg(bd.t1, [cx + 6, 12.5, Z1], [cx + 6, 15.1, Z1], 1, 3);
      m.seg(bd.t1, [cx - 5.6, 12.9, Z1], [cx + 5.6, 12.9, Z1], 2, 3); m.seg(bd.t1, [cx - 5.6, 14.7, Z1], [cx + 5.6, 14.7, Z1], 2, 3);
      m.seg(bd.t0, [cx - 1.5, 0, Z0], [cx - 1.5, 7.2, Z0], 1, 3); m.seg(bd.t0, [cx + 1.5, 0, Z0], [cx + 1.5, 7.2, Z0], 1, 3);
      m.seg(bd.t0, [cx - 1.5, 7.2, Z0], [cx + 1.5, 7.2, Z0], 1, 3); m.seg(bd.t0, [cx - 0.4, 8.2, Z0], [cx + 0.4, 8.2, Z0], 1, 3);
    });
    /* 4 sidewalk slab, parking lot, stalls, wheel stops, accessible hatch, arrows */
    var sw = m.box(W, -X - 2, X + 2, 0, 0.5, Z1, Z1 + 6.5, 4);
    for (x = -X - 2 + 5.75; x < X + 1.9; x += 5.75) m.seg(sw.v1, [x, 0.5, Z1], [x, 0.5, Z1 + 6.5], 2);
    var LZ0 = Z1 + 6.5, LZ1 = 36, LX0 = -X - 2, LX1 = 49, g4 = m.g(4), g6 = m.g(6), g0 = m.g(0);
    m.rect(g4, LX0, LZ0, LX1, LZ1, 1);
    m.pl(g4, [[LX0, LZ1 + 0.6], [LX1 + 0.6, LZ1 + 0.6], [LX1 + 0.6, LZ0]], 1);
    for (i = 0; i <= 9; i++) { x = -X + i * 9.6; m.seg(g4, [x, 0, LZ0], [x, 0, LZ0 + 18], 0); }
    for (i = 0; i < 9; i++) {
      x = -X + i * 9.6 + 4.8;
      m.seg(g4, [x - 2.6, 0, LZ0 + 1.5], [x + 2.6, 0, LZ0 + 1.5], 2); m.seg(g4, [x - 2.6, 0, LZ0 + 2.1], [x + 2.6, 0, LZ0 + 2.1], 2);
    }
    for (x = -X + 9.6 - 18; x < -X + 19.2; x += 1.6) {
      var xa = Math.max(-X + 9.6, x), xb = Math.min(-X + 19.2, x + 18);
      if (xb > xa) m.seg(g4, [xa, 0, LZ0 + (xa - x)], [xb, 0, LZ0 + (xb - x)], 2);
    }
    m.pl(g4, [[-28, 27], [-12, 27]], 1); m.pl(g4, [[-14.6, 25.4], [-12, 27], [-14.6, 28.6]], 1);
    m.pl(g4, [[4, 27], [20, 27]], 1); m.pl(g4, [[6.6, 25.4], [4, 27], [6.6, 28.6]], 1);
    /* 6 plowed snow pile in the lot corner, with plow passes */
    m.loft(38, 27, 7.5, 5, [1, 0.93, 1.05, 0.97, 1.02, 0.9, 1.04, 0.95, 1], [[0, 1], [2, 0.84], [3.8, 0.52]], 5.4, 6, 0.3);
    [22.8, 25.4, 28].forEach(function (zz, q) { m.pl(g6, [[8 + q * 2, zz + 0.4], [18, zz + 0.1], [29.5 - q * 0.6, zz - 0.2]], 2); });
    /* 5 chain-link perimeter fence along the east and back lot edges */
    var FX = 52, FB = Z0 - 3, FH = 6.2;
    function chain(along, c, a0, a1, n) {
      var P = function (q, yy) { return along ? [q, yy, c] : [c, yy, q]; }, q, v0 = 0.25, v1 = FH - 0.2;
      for (q = 0; q <= n; q++) {
        var a = a0 + (a1 - a0) * q / n;
        if (along) m.box(W, a - 0.16, a + 0.16, 0, FH + 0.35, c - 0.16, c + 0.16, 5);
        else m.box(W, c - 0.16, c + 0.16, 0, FH + 0.35, a - 0.16, a + 0.16, 5);
      }
      for (q = 0; q < n; q++) {
        var za = a0 + (a1 - a0) * q / n + 0.16, zb = a0 + (a1 - a0) * (q + 1) / n - 0.16, cc, ua, ub;
        if (along) m.box(W, za, zb, FH - 0.2, FH, c - 0.1, c + 0.1, 5);
        else m.box(W, c - 0.1, c + 0.1, FH - 0.2, FH, za, zb, 5);
        var f = m.panel([P(za, v0), P(zb, v0), P(zb, v1), P(za, v1)], 5, false);
        for (cc = za - v1 + 0.55; cc < zb - v0; cc += 1.1) {
          ua = Math.max(za, v0 + cc); ub = Math.min(zb, v1 + cc);
          if (ub > ua) m.seg(f, P(ua, ua - cc), P(ub, ub - cc), 2);
        }
        for (cc = za + v0 + 0.55; cc < zb + v1; cc += 1.1) {
          ua = Math.max(za, cc - v1); ub = Math.min(zb, cc - v0);
          if (ub > ua) m.seg(f, P(ua, cc - ua), P(ub, cc - ub), 2);
        }
      }
    }
    chain(false, FX, FB, LZ1, 9);
    chain(true, FB, -X - 3, FX, 10);
    /* street context */
    m.pl(g0, [[-62, 40], [62, 40]], 3); m.pl(g0, [[-62, 52], [62, 52]], 3, false, 3);
    m.rect(g0, -X - 3, Z0 - 3, FX + 2, LZ1 + 2, 3, 1.4);
    m.shadow([[-X, PH, Z0], [X, PH, Z0], [-X, PH, Z1], [X, PH, Z1], [-X, 0, Z0], [X, 0, Z0], [-X, 0, Z1], [X, 0, Z1]], [-0.55, 0.45], 2.2);
    m.anchors = {
      1: [2, H + 3 + 0.9, -26], 2: [-22, 16.9, Z1 + 0.5], 3: [14.4, 5, zf + 0.6], 4: [-24, 0.3, 6],
      5: [FX, FH + 1, -4], 6: [38, 5.6, 27]
    };
    m.aoff = { 2: 18, 6: 30 };
    /* building first, so the draw-in reads as a building from the first frames */
    return m.done({ pitch: 0.5, dist: 3.1, grid: 6, yaw: 0.5, order: [2, 1, 3, 4, 5, 6] });
  }

  var BUILD = { house: buildHouse, plaza: buildPlaza }, CACHE = {};
  function model(name) {
    if (!BUILD[name]) return null;
    if (!CACHE[name]) CACHE[name] = BUILD[name]();
    return CACHE[name];
  }

  /* ---------------- instance per stage ---------------- */
  /* one shared requestAnimationFrame loop; it stops (no callbacks at all) once every visible model is at rest
     and settled, and kick() starts it again for a highlight, a drag and its fling, a resize or a redraw */
  var insts = [], raf = 0, lastT = 0;
  /* the mouse (or pen) pointer, [client x, client y], while it is in the window (see IP.sync) */
  var ptr = null, RO = 'ResizeObserver' in window;
  /* canvas pixels per CSS pixel: twice the size the drawing really has on the screen, and never more than 2 per CSS
     pixel (as before). On a phone the whole 1320 px page shows at about 0.3 (the visual viewport's scale), and in a
     narrow window FIT's zoom on <html> shrinks it the same way, so a canvas drawn at 2 per CSS pixel there had up to ten
     times the pixels the screen shows, all drawn again each frame and then scaled down. Twice the screen's pixels, scaled
     down by the browser as before, keeps the fine lines looking exactly as they did (drawn at the screen's own size they
     read softer); on a computer at full size nothing changes. Pinch zoom raises the scale, and the canvas is measured and
     drawn again at its new size (see remeasure below). */
  var CSSZOOM = (function () { try { return !!(window.CSS && CSS.supports && CSS.supports('zoom', '2')); } catch (e) { return false; } })();
  function ratio() {
    var r = window.devicePixelRatio || 1, v = window.visualViewport, s = v && v.scale > 0 ? v.scale : 1,
      z = CSSZOOM ? parseFloat(doc.documentElement.style.zoom) || 1 : 1;
    /* in steps of 1/8, so a pinch draws the canvas again only every few per cent of zoom */
    return Math.min(2, r, Math.ceil(16 * r * s * z) / 8);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(tick); }
  function tick(now) {
    raf = 0;
    var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 1 / 60, more = false;
    lastT = now;
    insts.forEach(function (I) { if (I.active() && I.frame(now, dt)) more = true; });
    /* (a pin entered during the frame has kicked already) */
    if (more) { if (!raf) raf = requestAnimationFrame(tick); }
    else { lastT = 0; if (!pre) { pre = 1; idle(prebuild); } }
  }
  /* a figure with a model switch (the home page): once the loop first goes idle (the drawing shown is drawn in and
     still, or, when the figure is off screen at load, at once, before either model is seen), the models not built yet
     are built and prepared ahead, a step per idle moment, so the first tap on the other model's button only draws it.
     A model built here is the one its stage takes later (model() keeps it). */
  var pre = 0;
  function idle(fn) { if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: 2000 }); else setTimeout(fn, 300); }
  function prebuild() {
    for (var i = 0; i < insts.length; i++) {
      var I = insts[i], M = CACHE[I.name];
      if (I.M || !BUILD[I.name] || (M && M.ready)) continue;
      if (!M) model(I.name); else M.prep(4);
      idle(prebuild);
      return;
    }
  }

  function Inst(fig, stage) {
    var I = this, name = stage.getAttribute('data-model');
    this.fig = fig; this.stage = stage; this.name = name;
    this.vis = !('IntersectionObserver' in window);
    /* dirty: the canvas must be drawn again even if nothing moved; sz: the stage's width and canvas pixel ratio, measured
       again (null) only after a resize, a zoom or a pinch, so a frame forces no layout */
    this.pins = {}; this.keys = {}; this.hl = 0; this.hv = 0; this.fc = 0; this.dirty = true; this.sz = null;
    this.h = new Float32Array(10); this.P = new Float32Array(10).fill(1);
    /* tp: trace progress per part (1: fully lit); pend: a pointed part waiting out DWELL; st: the steer under way;
       sr: the speed a cancelled steer coasts out with; lv: a pin the pointer seemed to leave (settled by the document's
       mousemove listener); els: every pin and row bound, as [element, part]; ul: the pin under the mouse (see sync) */
    this.tp = new Float32Array(10).fill(1); this.pend = null; this.st = null; this.sr = 0; this.lv = null; this.els = []; this.ul = null;
    this.key = null;
    each(fig.querySelectorAll('ul.key'), function (k) { if (k.getAttribute('data-model') === name) I.key = k; });
    if (!this.key && fig.querySelectorAll('.d3-stage').length === 1) this.key = fig.querySelector('ul.key');
    var cv = this.cv = doc.createElement('canvas');
    cv.className = 'd3-canvas';
    cv.setAttribute('aria-hidden', 'true');
    stage.insertBefore(cv, stage.querySelector('.d3-pins'));
    this.ctx = cv.getContext('2d');
    /* a 2D context the browser dropped (a GPU reset) comes back blank: draw it again */
    cv.addEventListener('contextrestored', function () { I.dirty = true; kick(); });
    each(stage.querySelectorAll('.d3-pin'), function (a) { var n = +a.getAttribute('data-n'); I.pins[n] = { el: a, x: 0, y: 0, z: 0, o: 0, occ: 1 }; I.bind(a, n, true); });
    if (this.key) each(this.key.querySelectorAll('a[data-n]'), function (a) { var n = +a.getAttribute('data-n'); I.keys[n] = a; I.bind(a, n, false); });
    this.restart();
    /* drag to turn */
    var drag = null;
    cv.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      drag = { x: e.clientX, t: performance.now(), v: 0 };
      I.drag = true;
      /* the hand wins: a drag ends any steer at once (the trace of a part waiting for its turn plays where it is), and
         the opening turn for good, where it is */
      I.st = null; I.sr = 0; I.pend = null; I.settle();
      if (I.trWait) { I.trWait = false; I.tracing = true; }
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      cv.classList.add('is-drag');
      kick();
    });
    cv.addEventListener('pointermove', function (e) {
      if (!drag) return;
      /* scale by the on-screen canvas width, so a drag turns the model the same under the FIT zoom */
      var now = performance.now(), dx = e.clientX - drag.x, vw = cv.getBoundingClientRect().width || I.cw,
        dy = -dx * TAU / Math.max(360 * vw / I.cw, vw * 2), dtm = Math.max(8, now - drag.t);
      drag.x = e.clientX; drag.t = now;
      I.yaw += dy;
      drag.v = drag.v * 0.6 + (dy / dtm * 1000) * 0.4;
      I.dirty = true;
      kick();
    });
    function end() {
      if (!drag) return;
      I.vel = reduced() ? 0 : clamp(performance.now() - drag.t > 120 ? 0 : drag.v, -2.5, 2.5);
      drag = null; I.drag = false;
      cv.classList.remove('is-drag');
      kick();
    }
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('lostpointercapture', end);
    if ('IntersectionObserver' in window) {
      /* a steer's coast does not wait offscreen to finish when the drawing is seen again */
      new IntersectionObserver(function (es) { es.forEach(function (e) { I.vis = e.isIntersecting; }); if (I.vis) { I.dirty = true; kick(); } else I.sr = 0; }, { rootMargin: '40px' }).observe(stage);
    }
    if (RO) new ResizeObserver(function () {
      I.dirty = true; I.sz = null;
      /* the loop is idle (at rest, or reduced motion): draw this frame now, before it is painted, so the pins (placed
         in px by placePins) do not trail the stage by one frame. dt 0: nothing moves, it only redraws */
      if (!raf && I.M && I.M.ready && I.active()) I.frame(performance.now(), 0);
      kick();
    }).observe(stage);
  }
  var IP = Inst.prototype;
  IP.restart = function () {
    var M = this.M || null;
    this.t0 = null;
    this.yaw = M ? M.cfg.yaw : 0.5;
    /* vel: a drag's fling (it dies away with friction); ap: the opening turn's progress (0 to 1, see ryaw); ar: its pace
       (1, or 0 while a part is lit); rest: the opening turn is over (or never ran: reduced motion) */
    this.vel = 0; this.ap = 0; this.ar = 1; this.rest = reduced();
    this.pend = this.st = null; this.sr = 0; this.trWait = this.tracing = false; this.tp.fill(1);
    if (this.hl && !reduced()) { this.tp[this.hl] = 0; this.queue(); }
    this.dirty = true;
  };
  /* pointing (mouse) or keyboard focus on a pin or a key row lights its part (and pauses the opening turn) at once,
     as before; the steer and the trace follow DWELL ms later (see decide) */
  IP.bind = function (el, n, pin) {
    var I = this;
    this.els.push([el, n]);
    el.addEventListener('mouseenter', function (e) {
      if (pin) I.ul = el;
      /* while a pin that slid away from the still pointer is held lit, one sliding in waits for the pointer to move */
      if (!I.lv) I.enter(el, n, e);
    });
    el.addEventListener('mouseleave', function (e) {
      if (I.ul === el) I.ul = null;
      if (I.hv !== n || I.hvEl !== el) return;
      /* a pin can slide away from a still pointer while the model turns: that leave waits for the pointer to move
         (one into nothing, out of the window, is real at once) */
      if (pin && e.relatedTarget) { I.lv = el; I.dirty = true; return; }
      I.hv = 0; I.applyHL();
    });
    el.addEventListener('focus', function () { I.fc = n; I.applyHL(); });
    el.addEventListener('blur', function () { if (I.fc === n) I.fc = 0; I.applyHL(); });
  };
  /* Pins move by transform, and a browser sends mouseenter and mouseleave when the page moves under a still pointer by
     layout or scroll, but not by a transform. So ul is the pin under the mouse as the pins' own enter and leave events
     have it, and t the element really under it now: a change that the browser did not send is sent here, to the pins,
     with the same element on the other side (relatedTarget), as the browser did when the pins moved by left and top.
     Called when the pins move under a still mouse (placePins) and for each move of the pointer (the document's
     mousemove listener), before anything else uses the move. */
  IP.sync = function (t, x, y) {
    var u = null, o = this.ul, k;
    for (k in this.pins) if (this.pins[k].el.contains(t)) u = this.pins[k].el;
    if (u === o) return;
    if (o) o.dispatchEvent(new MouseEvent('mouseleave', { clientX: x, clientY: y, relatedTarget: t }));
    if (u) u.dispatchEvent(new MouseEvent('mouseenter', { clientX: x, clientY: y, relatedTarget: o }));
  };
  IP.enter = function (el, n, e) {
    this.lv = null;
    this.hv = n; this.hvEl = el; this.hvReal = false;
    this.applyHL(e);
  };
  IP.applyHL = function (e) {
    var n = this.hv || this.fc || 0, k;
    if (n === this.hl) return;
    this.hl = n;
    /* the new part waits, unlit, for its trace; leaving every part lets a steer under way coast out */
    this.trWait = this.tracing = false;
    if (n) { if (!reduced()) { this.tp[n] = 0; this.queue(e); } } else { this.pend = null; this.stopSteer(); }
    for (k in this.pins) this.pins[k].el.classList.toggle('is-on', +k === n);
    for (k in this.keys) this.keys[k].classList.toggle('is-on', +k === n);
    this.dirty = true;
    kick();
  };
  /* start the wait for the lit part; e: the pointer event, when a pointer brought it. t is restarted while the pointer
     keeps moving over the row or pin (see the document's mousemove listener); t0 is not, so the wait ends after DWELL ms
     still or HOLD ms in all */
  IP.queue = function (e) {
    var now = performance.now();
    this.pend = { n: this.hl, t: now, t0: now, x: e ? e.clientX : null, y: e ? e.clientY : null };
    kick();
  };
  /* the yaw the visitor sees: the model's own, less what the opening turn still has to go */
  IP.ryaw = function () { return this.yaw - (this.rest || reduced() ? 0 : SWEEP * (1 - swing(this.ap))); };
  /* end the opening turn where it is now (a drag): the view does not jump */
  IP.settle = function () { if (!this.rest) { this.yaw = this.ryaw(); this.ap = 1; this.rest = true; } };
  IP.steerVel = function () {
    var S = this.st, s;
    if (!S) return 0;
    s = Math.min(1, S.t / S.T);
    return (S.d * stEd(s) + S.v * S.T * stGd(s)) / S.T;
  };
  /* turn by d radians, taking over the model's present speed (a steer, its coast or a fling) */
  IP.steerTo = function (d) {
    var v = this.steerVel() + this.sr + this.vel;
    this.vel = this.sr = 0;
    this.st = { d: d, v: v, T: 0.5 + 0.4 * Math.abs(d) / Math.PI, t: 0, p: 0 };
  };
  /* a steer let go of coasts out; offscreen (or in a hidden tab) it is dropped instead, so the model does not glide by
     itself when it is seen again */
  IP.stopSteer = function () {
    if (!this.st) return;
    if (this.active()) this.sr += this.steerVel();
    this.st = null;
  };
  /* the wait is over for part n: turn it to face the visitor, the short way, if it does not already; then trace it.
     A row and a pin turn the model alike, by pointer or by focus. A pin that turns slides away from a still pointer: it
     stays lit (and the other pins let clicks through) until the pointer moves, see bind and placePins. */
  IP.decide = function () {
    var n = this.pend.n, M = this.M, b = M.view[n], turn, ry, y;
    this.pend = null;
    if (n !== this.hl || reduced()) return;
    /* no turn for a part that faces every way, or for one that only slid or scrolled under a still pointer */
    turn = b != null && !this.drag && (this.hv !== n || this.hvReal || this.fc === n);
    if (turn) {
      /* where the model would come to a stop by itself */
      ry = this.ryaw(); y = ry + (this.steerVel() + this.sr) * COAST;
      /* the part faces the visitor there already, or its best view would show no more of it */
      if (Math.abs(wrap(b - y)) <= FACE || M.seen(n, y) >= MORE * M.atView(n)) turn = false;
      else this.steerTo(wrap(b - ry));
    }
    if (!turn) this.stopSteer();
    /* trace it after the turn (or now); a part already lit by an earlier decision stays lit */
    if (turn || (!this.tracing && this.tp[n] < 1)) { this.tp[n] = 0; this.trWait = true; this.tracing = false; this.dirty = true; }
  };
  IP.active = function () { return this.vis && !doc.hidden && !this.stage.hidden; };
  IP.resize = function () {
    if (!this.sz || !RO) { this.sz = [this.stage.clientWidth, ratio()]; this.pwh = null; }
    var w = this.sz[0], dpr = this.sz[1], h, M = this.M, ex, s;
    if (!w) this.sz = null;
    if (!w) return false;
    if (w === this.cw && dpr === this.dpr) return true;
    h = Math.round(w * ASPECT);
    this.cw = w; this.ch = h; this.dpr = dpr; this.dirty = true;
    this.cv.width = Math.max(1, Math.round(w * dpr)); this.cv.height = Math.max(1, Math.round(h * dpr));
    ex = M.ex;
    s = Math.min(w * 0.93 / (2 * ex[0]), h * 0.88 / (ex[2] - ex[1]));
    this.s = s; this.cx = w / 2; this.cy = h / 2 + s * (ex[1] + ex[2]) / 2;
    this.lw = clamp(Math.sqrt(w / 520), 0.8, 1.35);
    return true;
  };
  IP.frame = function (now, dt) {
    if (!this.M) {
      this.M = model(this.name);
      if (!this.M) return false;
      this.yaw = this.M.cfg.yaw;
      var N = this.M.objs.length;
      this.sbb = new Float32Array(N * 4); this.dep = new Float32Array(N); this.indeg = new Int32Array(N);
      this.adj = []; for (var q = 0; q < N; q++) this.adj.push([]);
      this.ord = new Int32Array(N); this.dn = new Uint8Array(N);
      var nv = this.M.V.length / 3;
      this.px = new Float32Array(nv); this.py = new Float32Array(nv); this.pz = new Float32Array(nv);
      return true;
    }
    if (!this.M.ready && !this.M.prep(6)) return true;
    if (!this.resize()) return false;
    var rm = reduced(), M = this.M, i, anim = false, hmax = 0, chg = this.dirty, tr = this.tracing;
    if (this.t0 == null) this.t0 = now;
    var t = rm ? 99 : (now - this.t0) / 1000;
    /* highlight levels */
    for (i = 1; i < 10; i++) {
      var tg = this.hl === i ? 1 : 0, hv = this.h[i];
      hv = rm ? tg : hv + (tg - hv) * (1 - Math.exp(-dt * 12));
      if (Math.abs(hv - tg) < 0.004) hv = tg; else anim = true;
      if (hv !== this.h[i]) chg = true;
      this.h[i] = hv; if (hv > hmax) hmax = hv;
    }
    this.hmax = hmax;
    /* draw-in progress per part */
    var ord = M.cfg.order;
    this.P[0] = smooth(t / 0.7);
    for (i = 0; i < ord.length; i++) this.P[ord[i]] = smooth((t - 0.2 - i * 0.16) / 0.75);
    this.P[9] = this.P[ord[ord.length - 1]];
    var drawing = t < 0.2 + ord.length * 0.16 + 0.8;
    /* the opening turn (see SWEEP and ryaw): it pauses while a part is lit (offscreen or in a hidden tab no frame runs,
       so it waits there too) and goes on when the part is let go; a drag ends it where it is (see settle). Once over,
       the model never turns by itself again: a drag's fling dies away with friction.
       Steering (pointing at a part, see decide) moves the model on top of this: during the opening turn the turn stays
       paused while the part is lit and then carries on from wherever the steer left the model; at rest the model stays
       where the steer left it. Under reduced motion nothing turns by itself and nothing steers. */
    if (!rm) {
      if (this.pend && !this.drag && (now - this.pend.t >= DWELL || now - this.pend.t0 >= HOLD)) this.decide();
      if (this.st && !this.drag) {
        var S = this.st, s1 = Math.min(1, (S.t += dt) / S.T), disp = S.d * stE(s1) + S.v * S.T * stG(s1);
        this.yaw += disp - S.p; S.p = disp;
        if (s1 >= 1) this.st = null;
      }
      if (this.sr && !this.drag) {
        /* a cancelled steer coasts out over about COAST seconds */
        var cf = Math.exp(-dt / COAST);
        this.yaw += this.sr * COAST * (1 - cf); this.sr *= cf;
        if (Math.abs(this.sr) < 0.002) this.sr = 0;
      }
      /* the trace starts once the turn is half done (the part is mostly round), or at once without a turn */
      if (this.trWait && (!this.st || this.st.t >= 0.5 * this.st.T)) { this.trWait = false; this.tracing = true; }
      if (this.tracing && (this.tp[this.hl] = Math.min(1, this.tp[this.hl] + dt / TRACE)) >= 1) this.tracing = false;
    }
    if (!rm && !this.drag) {
      if (!this.rest) {
        /* the pace eases to 0 at once (0.07 s) for a lit part, and back to 1 over about half a second */
        this.ar += ((this.hl ? 0 : 1) - this.ar) * (1 - Math.exp(-dt / (this.hl ? 0.07 : 0.5)));
        if (this.hl && this.ar < 0.002) this.ar = 0;
        /* arrived: rest at the opening view itself (ryaw adds nothing once rest is set) */
        if ((this.ap += this.ar * dt / TURN_T) >= 1) { this.ap = 1; this.rest = true; }
      }
      if (this.vel) {
        this.vel *= Math.exp(-dt / (this.hl ? 0.07 : 0.7));
        if (Math.abs(this.vel) < 0.004) this.vel = 0;
        this.yaw += this.vel * dt;
      }
    }
    if (rm && !this.drag) this.vel = 0;
    /* drawn only when something on it changed: the view, a highlight, the draw-in, a trace, a pin fading, the size */
    var ry = this.ryaw();
    if (chg || this.dirty || ry !== this.ly || drawing || tr || this.tracing || this.pinAnim) { this.ly = ry; this.render(ry); }
    /* idle once at rest, still, settled (highlight, steer, trace, pins) and drawn in */
    var more = (!rm && (!this.rest || this.vel !== 0)) || anim || this.drag || drawing || this.pinAnim ||
      !!(this.pend || this.st || this.sr || this.trWait || this.tracing);
    this.dirty = false;
    return more;
  };

  IP.render = function (yaw) {
    var M = this.M, ctx = this.ctx, w = this.cw, h = this.ch, dpr = this.dpr, s = this.s, cx = this.cx, cy = this.cy;
    var B = basis(yaw, M.pitch, M.T, M.D), C = B.C, f = B.f, r = B.r, u = B.u, V = M.V, nv = V.length / 3, X = this.px, Y = this.py, Zd = this.pz, i, j, k;
    this.B = B;
    for (i = 0; i < nv; i++) {
      var vx = V[3 * i] - C[0], vy = V[3 * i + 1] - C[1], vz = V[3 * i + 2] - C[2], z = vx * f[0] + vy * f[1] + vz * f[2], iz = s / z;
      X[i] = cx + (vx * r[0] + vz * r[2]) * iz; Y[i] = cy - (vx * u[0] + vy * u[1] + vz * u[2]) * iz; Zd[i] = z;
    }
    this.zN = M.D - M.rad; this.zF = M.D + M.rad;
    /* per-part colours */
    var lc = this.lc || (this.lc = []), fc = this.fcol || (this.fcol = []), dim = this.dim || (this.dim = []);
    for (i = 0; i < 10; i++) {
      var hv = i ? this.h[i] : 0;
      lc[i] = rgb(mix(GOLD, GOLDL, hv));
      fc[i] = hv > 0.01 ? rgb(mix(BG, GOLD, 0.1 * hv)) : rgb(BG);
      dim[i] = 1 - 0.42 * this.hmax * (1 - hv);
    }
    /* order objects: screen-overlap pairs resolved by precomputed separating planes */
    var objs = M.objs, N = objs.length, bx = this.sbb, dep = this.dep, PL = M.PL, indeg = this.indeg, adj = this.adj;
    for (i = 0; i < N; i++) {
      var o = objs[i], vi = o.vi, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (j = 0; j < vi.length; j++) { var a = vi[j], qx = X[a], qy = Y[a]; if (qx < x0) x0 = qx; if (qx > x1) x1 = qx; if (qy < y0) y0 = qy; if (qy > y1) y1 = qy; }
      bx[4 * i] = x0; bx[4 * i + 1] = y0; bx[4 * i + 2] = x1; bx[4 * i + 3] = y1;
      var dc = sub(o.c, C); dep[i] = dot(dc, dc);
      indeg[i] = 0; adj[i].length = 0;
    }
    for (i = 0; i < N; i++) {
      var i4 = 4 * i;
      for (j = i + 1; j < N; j++) {
        var j4 = 4 * j;
        if (bx[i4] >= bx[j4 + 2] || bx[j4] >= bx[i4 + 2] || bx[i4 + 1] >= bx[j4 + 3] || bx[j4 + 1] >= bx[i4 + 3]) continue;
        var p = PL[i * N + j], iFirst = p ? (p[0] * C[0] + p[1] * C[1] + p[2] * C[2] - p[3] > 0) : dep[i] > dep[j];
        if (iFirst) { adj[i].push(j); indeg[j]++; } else { adj[j].push(i); indeg[i]++; }
      }
    }
    var out = this.ord, dn = this.dn;
    dn.fill(0);
    for (k = 0; k < N; k++) {
      var best = -1, bd = -1, fb = -1, fbd = -1;
      for (i = 0; i < N; i++) {
        if (dn[i]) continue;
        if (indeg[i] === 0) { if (dep[i] > bd) { bd = dep[i]; best = i; } } else if (dep[i] > fbd) { fbd = dep[i]; fb = i; }
      }
      if (best < 0) best = fb;
      dn[best] = 1; out[k] = best;
      var ad = adj[best];
      for (j = 0; j < ad.length; j++) indeg[ad[j]]--;
    }
    /* paint */
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var G = M.ground;
    for (i = 0; i < G.length; i++) if (!G[i].part || G[i].part === 9) this.face(G[i]);
    /* radial fade of the site grid, then a soft sheet of background under it */
    var T0 = this.proj([M.T[0], 0, M.T[2]]), rad = w * 0.56, ky = clamp(Math.sin(M.pitch) * 1.25, 0.3, 1);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.translate(T0[0], T0[1]); ctx.scale(1, ky);
    var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = gr; ctx.fillRect(-w * 2, -h * 4, w * 4, h * 8);
    var gb = ctx.createRadialGradient(0, 0, 0, 0, 0, rad * 1.05);
    gb.addColorStop(0, 'rgba(22,21,23,1)'); gb.addColorStop(0.6, 'rgba(22,21,23,.9)'); gb.addColorStop(1, 'rgba(22,21,23,0)');
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = gb; ctx.fillRect(-w * 2, -h * 4, w * 4, h * 8);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    for (i = 0; i < G.length; i++) if (G[i].part && G[i].part < 9) this.face(G[i]);
    for (k = 0; k < N; k++) {
      var ob = objs[out[k]], fs = ob.faces;
      for (j = 0; j < fs.length; j++) {
        var fa = fs[j];
        if (!fa.two && fa.n[0] * C[0] + fa.n[1] * C[1] + fa.n[2] * C[2] - fa.d <= 0) continue;
        this.face(fa);
      }
    }
    ctx.globalAlpha = 1;
    this.placePins();
  };
  IP.proj = function (p) {
    var B = this.B, v = sub(p, B.C), z = dot(v, B.f);
    return [this.cx + dot(v, B.r) * this.s / z, this.cy - dot(v, B.u) * this.s / z, z];
  };
  IP.face = function (f) {
    var ctx = this.ctx, X = this.px, Y = this.py, P = this.P, B = this.B, vi = f.vi, i, j;
    var dz = (f.c[0] - B.C[0]) * B.f[0] + (f.c[1] - B.C[1]) * B.f[1] + (f.c[2] - B.C[2]) * B.f[2];
    var fade = 1 - 0.5 * clamp((dz - this.zN) / (this.zF - this.zN), 0, 1);
    if (f.fill && P[f.part] > 0) {
      ctx.globalAlpha = Math.min(1, P[f.part] * 1.25);
      ctx.fillStyle = this.fcol[f.part];
      ctx.beginPath();
      ctx.moveTo(X[vi[0]], Y[vi[0]]);
      for (i = 1; i < vi.length; i++) ctx.lineTo(X[vi[i]], Y[vi[i]]);
      ctx.closePath();
      ctx.fill();
    }
    var gs = f.groups;
    for (j = 0; j < gs.length; j++) {
      var g = gs[j], gp = P[g.part];
      if (gp <= 0) continue;
      var hv = g.part ? this.h[g.part] : 0, sty = ST[g.st], ss = g.s, any = false, tq = hv > 0 ? this.tp[g.part] : 1;
      ctx.beginPath();
      for (i = 0; i < ss.length; i++) {
        var sg = ss[i], e = gp >= 1 ? 1 : clamp((gp - sg[4] * 0.45) / 0.55, 0, 1);
        if (e <= 0) continue;
        var ax = X[sg[0]], ay = Y[sg[0]];
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + (X[sg[1]] - ax) * e, ay + (Y[sg[1]] - ay) * e);
        any = true;
      }
      if (!any) continue;
      if (tq < 1) {
        /* the lit part is being traced: drawn plain, then the traced length of each line in the lit style below.
           Each line grows from its lower end, and lower lines start first, so the trace climbs the part. */
        ctx.globalAlpha = Math.min(1, sty[1] * fade * this.dim[g.part]);
        ctx.lineWidth = sty[0] * this.lw;
        ctx.strokeStyle = GOLDS;
        ctx.stroke();
        var yr = this.M.yr[g.part], V = this.M.V;
        ctx.beginPath(); any = false;
        for (i = 0; i < ss.length; i++) {
          sg = ss[i];
          var et = Math.min(gp >= 1 ? 1 : clamp((gp - sg[4] * 0.45) / 0.55, 0, 1), clamp((tq - 0.55 * (V[3 * sg[0] + 1] - yr[0]) / yr[1]) / 0.45, 0, 1));
          if (et <= 0) continue;
          ax = X[sg[0]]; ay = Y[sg[0]];
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax + (X[sg[1]] - ax) * et, ay + (Y[sg[1]] - ay) * et);
          any = true;
        }
        if (!any) continue;
      }
      /* hot: while a trace runs its lines start out hotter and brighter, and settle into the lit style as it ends */
      var lw = sty[0] * this.lw * (1 + 0.5 * hv), hot = tq < 1 ? 1 - tq : 0;
      if (hv > 0.02) {
        ctx.globalAlpha = (0.2 + 0.16 * hot) * hv * fade;
        ctx.lineWidth = lw + 4.5 * hv;
        ctx.strokeStyle = 'rgb(222,175,111)';
        ctx.stroke();
      }
      ctx.globalAlpha = Math.min(1, sty[1] * (1 + 0.6 * hv) * fade * this.dim[g.part]);
      ctx.lineWidth = lw;
      ctx.strokeStyle = hot ? rgb(mix(GOLDL, HOT, hot * hv)) : this.lc[g.part];
      ctx.stroke();
    }
  };
  /* is anything between the camera and point A? */
  function occluded(M, C, A) {
    var D = sub(A, C), len = Math.sqrt(dot(D, D)), lim = 1 - 0.9 / len, F = M.occ, i, k;
    for (i = 0; i < F.length; i++) {
      var f = F[i], n = f.n, den = dot(n, D);
      if (den > -1e-9 && den < 1e-9) continue;
      var t = (f.d - dot(n, C)) / den;
      if (t <= 0 || t >= lim) continue;
      var p = [C[0] + D[0] * t, C[1] + D[1] * t, C[2] + D[2] * t], Pp = f.poly, sg = 0, ok = true;
      for (k = 0; k < Pp.length && ok; k++) {
        var a = Pp[k], b = Pp[(k + 1) % Pp.length], c = dot(cross(sub(b, a), sub(p, a)), n);
        if (c > 1e-7) { if (sg < 0) ok = false; sg = 1; } else if (c < -1e-7) { if (sg > 0) ok = false; sg = -1; }
      }
      if (ok) return true;
    }
    return false;
  }
  IP.placePins = function () {
    var M = this.M, w = this.cw, h = this.ch, list = [], k, i, j, it, pin, rm = reduced(), ctx = this.ctx, c0 = this.proj(M.T), aoff = M.aoff || {}, moving = false, laid = false;
    for (k in this.pins) {
      pin = this.pins[k];
      var A = M.anchors[k];
      if (!A) { pin.el.style.visibility = 'hidden'; continue; }
      var q = this.proj(A), off = aoff[k] || 0, dx = q[0] - c0[0], dy = q[1] - c0[1], dl = Math.sqrt(dx * dx + dy * dy);
      if (dl < 1) { dx = 0; dy = -1; dl = 1; }
      pin.ax = q[0]; pin.ay = q[1]; pin.z = q[2];
      pin.x = q[0] + dx / dl * off; pin.y = q[1] + dy / dl * off;
      var occ = occluded(M, this.B.C, A) ? 0 : 1;
      /* fades in or out over a few frames; snapped when close, so a model at rest settles and its loop can stop */
      pin.occ = rm || Math.abs(occ - pin.occ) < 0.004 ? occ : pin.occ + (occ - pin.occ) * 0.18;
      if (pin.occ !== occ) moving = true;
      pin.on = this.hl === +k;
      pin.sc = pin.on ? 1 : 0.7 + 0.3 * pin.occ;
      list.push(pin);
    }
    /* keep pins from covering each other (8 px clear between live pins; hidden ones are smaller) */
    for (it = 0; it < 6; it++) {
      for (i = 0; i < list.length; i++) for (j = i + 1; j < list.length; j++) {
        var a = list[i], b = list[j], md = 15 * (a.sc + b.sc) + 8, ex = b.x - a.x, ey = b.y - a.y, d = Math.sqrt(ex * ex + ey * ey);
        if (d >= md) continue;
        if (d < 0.01) { ex = 1; ey = 0; d = 1; }
        var push = (md - d) / 2 / d;
        a.x -= ex * push; a.y -= ey * push; b.x += ex * push; b.y += ey * push;
      }
      for (i = 0; i < list.length; i++) { list[i].x = clamp(list[i].x, 17, w - 17); list[i].y = clamp(list[i].y, 17, h - 17); }
    }
    list.sort(function (a, b) { return b.z - a.z; });
    /* the box the pins sit in (.d3-pins, the size of the stage) in exact px: cw and ch are rounded */
    if (list.length && !this.pwh) { var cs = window.getComputedStyle(list[0].el.parentNode); this.pwh = [parseFloat(cs.width) || w, parseFloat(cs.height) || h]; }
    var pw = this.pwh ? this.pwh[0] : w, ph = this.pwh ? this.pwh[1] : h;
    ctx.lineCap = 'round';
    for (i = 0; i < list.length; i++) {
      pin = list[i];
      var n = +pin.el.getAttribute('data-n'), on = pin.on, op = this.P[n] >= 1 ? 1 : smooth((this.P[n] - 0.6) / 0.4);
      var vis = on ? 1 : pin.occ;
      op = on ? 1 : op * (0.16 + 0.84 * pin.occ);
      /* leader line from the part to a pin that sits beside it */
      var lx = pin.x - pin.ax, ly = pin.y - pin.ay, ll = Math.sqrt(lx * lx + ly * ly), la = op * vis;
      if (ll > 17 && la > 0.02) {
        ctx.globalAlpha = la * (on ? 1 : 0.85);
        ctx.strokeStyle = 'rgb(222,175,111)'; ctx.fillStyle = 'rgb(222,175,111)';
        ctx.lineWidth = on ? 1.4 : 1;
        ctx.beginPath(); ctx.moveTo(pin.ax, pin.ay); ctx.lineTo(pin.x - lx / ll * 15 * pin.sc, pin.y - ly / ll * 15 * pin.sc); ctx.stroke();
        ctx.beginPath(); ctx.arc(pin.ax, pin.ay, on ? 2.6 : 2, 0, TAU); ctx.fill();
      }
      /* left and top: the pin's place in % of the stage. draw3d.css keeps the box itself in the middle of the stage
         (left and top 50%, !important) and the transform moves it to that place: no layout, so a turning model shifts
         nothing (no layout shift). Then the transform of draw3d.css (centred on the place) and the pin's scale. */
      var st = pin.el.style, pl = (pin.x / w * 100).toFixed(3), pt = (pin.y / h * 100).toFixed(3);
      if (pl + ' ' + pt !== pin.lt) { pin.lt = pl + ' ' + pt; laid = true; }
      var tf = 'translate(' + ((pl - 50) * pw / 100).toFixed(3) + 'px,' + ((pt - 50) * ph / 100).toFixed(3) + 'px) translate(-50%,-50%)' + (pin.sc < 0.999 ? ' scale(' + pin.sc.toFixed(3) + ')' : ''),
        oo = op.toFixed(3), pe = op < 0.02 || (this.lv && this.lv !== pin.el) ? 'none' : '', hd = !on && pin.occ < 0.5, zi = on ? 50 : i + 1,
        sk = pin.lt + '|' + tf + '|' + oo + '|' + pe + '|' + hd + '|' + zi;
      /* written only when something changed, so a still pin costs the page no style work */
      if (sk === pin.sk) continue;
      pin.sk = sk;
      st.left = pl + '%';
      st.top = pt + '%';
      st.opacity = oo;
      st.transform = tf;
      /* opacity only: a pin stays in the tab order during the draw-in */
      st.visibility = '';
      /* while a lit pin that slid away is held for a still pointer (lv), the other pins let clicks through: one that has
         slid under the pointer meanwhile is not opened by a click meant for the lit one */
      st.pointerEvents = pe;
      pin.el.classList.toggle('is-hid', hd);
      st.zIndex = zi;
    }
    ctx.globalAlpha = 1;
    this.pinAnim = moving;
    /* a pin moved: the one under a still mouse may have changed (not while a drag holds the pointer) */
    if (laid && ptr && !this.drag && this.stage.matches(':hover')) this.sync(doc.elementFromPoint(ptr[0], ptr[1]), ptr[0], ptr[1]);
  };

  /* ---------------- wire up figures ---------------- */
  each(figs, function (fig) {
    var stages = fig.querySelectorAll('.d3-stage'), known = true;
    each(stages, function (st) { if (!BUILD[st.getAttribute('data-model')]) known = false; });
    if (!stages.length || !known) return;
    fig.classList.add('d3-on');
    var list = [], btns = fig.querySelectorAll('.d3-switch button[data-model]');
    each(stages, function (st) { var I = new Inst(fig, st); list.push(I); insts.push(I); });
    each(btns, function (b) {
      b.addEventListener('click', function () {
        var m = b.getAttribute('data-model');
        if (b.getAttribute('aria-pressed') === 'true') return;
        each(btns, function (o) { o.setAttribute('aria-pressed', o.getAttribute('data-model') === m ? 'true' : 'false'); });
        list.forEach(function (I) {
          var on = I.name === m;
          I.stage.hidden = !on;
          if (I.key) I.key.hidden = !on;
          I.hv = I.fc = 0; I.applyHL();
          if (on) I.restart();
        });
        kick();
      });
    });
  });
  /* the pointer's own movement. A mousemove follows the enter and leave events of the same move (also after a tap), but
     never those of a pin or row that slides or scrolls under a still pointer. So it settles a pin's pending leave,
     marks a hover as real (only a real one may turn the model), and restarts the DWELL wait while the pointer is
     still travelling over a row or pin, so running it down the list turns nothing. */
  doc.addEventListener('mousemove', function (e) {
    insts.forEach(function (I) {
      var t = e.target, L, P, k;
      I.sync(t, e.clientX, e.clientY);
      L = I.lv; P = I.pend;
      if (L) {
        /* the hold ends: redrawn, so the other pins take the pointer again */
        I.lv = null; I.dirty = true; kick();
        if (I.hv && I.hvEl === L && !L.contains(t)) {
          I.hv = 0;
          for (k = 0; k < I.els.length; k++) if (I.els[k][0].contains(t)) { I.enter(I.els[k][0], I.els[k][1], e); break; }
          if (!I.hv) I.applyHL();
        }
      }
      if (!I.hv || !I.hvEl.contains(t)) return;
      if (!I.hvReal) { I.hvReal = true; if (I.hl === I.hv && !reduced()) I.queue(e); }
      else if (P && P.x != null && Math.abs(e.clientX - P.x) + Math.abs(e.clientY - P.y) > 6) { P.t = performance.now(); P.x = e.clientX; P.y = e.clientY; }
    });
  }, true);
  /* the mouse or pen pointer for IP.sync; a touch forgets it, as a browser sends no enter or leave for what moves under
     a finger that has lifted */
  doc.addEventListener('pointermove', function (e) { ptr = e.pointerType === 'touch' ? null : [e.clientX, e.clientY]; }, true);
  doc.addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch') ptr = null; }, true);
  doc.addEventListener('mouseout', function (e) { if (!e.relatedTarget) ptr = null; }, true);
  /* shown again: every drawing is drawn again, even one at rest, since a phone may drop a hidden tab's canvas pixels */
  doc.addEventListener('visibilitychange', function () { insts.forEach(function (I) { if (doc.hidden) I.sr = 0; else I.dirty = true; }); if (!doc.hidden) kick(); });
  /* a resize, a change of FIT's zoom (it is set again on DOMContentLoaded and load) or a pinch zoom: the stage and the
     canvas are measured again in the next frame, and drawn again only if their size changed (see resize) */
  function remeasure() { insts.forEach(function (I) { I.sz = null; }); kick(); }
  window.addEventListener('resize', remeasure);
  window.addEventListener('load', remeasure);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', remeasure);
  if (mq) {
    var onRM = function () { insts.forEach(function (I) { I.restart(); }); kick(); };
    if (mq.addEventListener) mq.addEventListener('change', onRM); else if (mq.addListener) mq.addListener(onRM);
  }
  window.PCG3D = { list: insts, model: model };
  kick();
})();
