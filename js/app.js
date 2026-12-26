/* Internet Outage Globe (TERoomApp) - created by Christopher Hunt (github.com/lucidium2000)
 *
 * Full-screen canvas globe of ThousandEyes Internet Insights outages, styled
 * after TE-Optics' globe view: navy land on a shaded ocean, faint graticule,
 * real-time day/night terminator, panning starfield, cyan limb.
 *
 * URL parameters (all optional):
 *   data=<url>      outages.json to load (default: this repo's `data` branch)
 *   refresh=<sec>   reload interval, default 300
 *   tour=0          disable the tour (default: tours on load, and again after idle)
 *   idle=<sec>      seconds without touch before the tour starts, default 20
 *   dwell=<sec>     seconds per outage on tour, default 10
 *   spin=<deg/s>    idle rotation speed, default 3
 *   watch=a,b,c     service keywords for "Your services", default webex,zoom,microsoft,google,amazon
 *   detail=50m      higher-resolution coastlines (heavier on the device)
 *   dpr=<n>         cap the render pixel ratio, default 1.5
 *   renderer=2d     force the Canvas 2D renderer (default: WebGL when available)
 *   scale=<0.4-1>   fix the render resolution scale (default: adapts to keep >= ~25 fps)
 *   tex=<px>        WebGL land texture width, default 4096
 *   kiosk=1         hide the cursor
 *   pathhigh=<ms>   path trace: latency a link must add to show red (amber at half), default 30
 *   units=c         weather on city labels in Celsius (default Fahrenheit)
 *   power=0         remove the US power-outage layer entirely (default: available, off until toggled)
 *   autoupdate=0    don't reload by itself when a new version is published
 *   signage=1       non-interactive digital signage: tour always on, no controls
 *   mode=free       clean globe: no panels; a floating callout appears at the outage
 *                   once the globe has zoomed in (default: hud). Remembered per device.
 *   zoom=<n>        resting zoom, default 1.2
 *   depth=<n>       Glass mode: how far behind the screen the globe sits, in screen
 *                   widths (default 0.6) - deeper = stronger parallax
 *   eye=<n>         assumed viewing distance in screen widths (default 1.0)
 *   parallax=<n>    strength of the head-tracked parallax (default 1; 0 = off)
 *   swipe=0         disable the experimental arm-swipe gesture in Glass mode
 *   glass=1         start Glass mode (camera parallax) on load, if the device allows it
 */
(function () {
  'use strict';

  // ── Config ───────────────────────────────────────────────────────────────
  const qs = new URLSearchParams(location.search);
  const num = (k, d) => (qs.has(k) && isFinite(+qs.get(k)) ? +qs.get(k) : d);
  const CFG = {
    refreshMs: Math.max(60, num('refresh', 300)) * 1000,
    idleMs: num('idle', 20) * 1000,
    dwellMs: Math.max(4, num('dwell', 10)) * 1000,
    spinDegPerS: num('spin', 3),
    dpr: Math.min(window.devicePixelRatio || 1, num('dpr', 1.5)),
    tour: qs.get('tour'),
    signage: qs.get('signage') === '1',
    detail: qs.get('detail') === '50m' ? '50m' : '110m',
    watch: (qs.get('watch') || 'webex,zoom,microsoft,google,amazon')
      .split(',').map((s) => s.trim()).filter(Boolean),
  };
  if (qs.get('kiosk') === '1' || CFG.signage) document.body.classList.add('kiosk');
  // "From This Device": the order and names set on this device (the gear).
  const SVC_ORDER = 'te-svc-order', SVC_NAMES = 'te-svc-names';
  let svcNames = {};
  try {
    svcNames = JSON.parse(localStorage.getItem(SVC_NAMES) || '{}') || {};
    const ord = JSON.parse(localStorage.getItem(SVC_ORDER) || 'null');
    if (Array.isArray(ord) && !qs.get('watch')) CFG.watch = ord.filter((t) => CFG.watch.includes(t)).concat(CFG.watch.filter((t) => !ord.includes(t)));
  } catch (_) { svcNames = {}; }
  if (CFG.signage) document.body.classList.add('signage');

  const COLORS = { network: '#f15e22', application: '#16bdeb' };
  /** Interface sound (js/sound.js); silent until the first touch. */
  const sfx = (name) => { if (window.Sfx) window.Sfx.play(name); };
  const RGB = { network: '241,94,34', application: '22,189,235', power: '251,191,36' };
  const RAD = Math.PI / 180;
  const ZOOM_MIN = 0.6, ZOOM_MAX = 8;
  const SPIN_RESUME_MS = 12000;
  // Interface zoom (css --ui-zoom): screen pixels -> pixels inside a zoomed element.
  const UIZ = Math.max(0.5, Math.min(1.5, parseFloat(qs.get('ui')) || 0.8));
  document.documentElement.style.setProperty('--ui-zoom', String(UIZ));   // leave the globe where the user put it for a while

  // Friendly labels + match terms for the "Your services" strip.
  const WATCH_PRESETS = {
    webex: { label: 'Webex', terms: ['webex'] },
    zoom: { label: 'Zoom', terms: ['zoom'] },
    microsoft: { label: 'Microsoft', terms: ['microsoft', 'office365', 'o365', 'teams', 'mson', 'outlook', 'azure'] },
    teams: { label: 'Teams', terms: ['teams', 'office365', 'o365'] },
    google: { label: 'Google', terms: ['google', 'gmail', 'youtube'] },
    amazon: { label: 'AWS', terms: ['amazon', 'aws'] },
    aws: { label: 'AWS', terms: ['amazon', 'aws'] },
    salesforce: { label: 'Salesforce', terms: ['salesforce'] },
    slack: { label: 'Slack', terms: ['slack'] },
    cloudflare: { label: 'Cloudflare', terms: ['cloudflare'] },
    github: { label: 'GitHub', terms: ['github'] },
  };

  // ── DOM ──────────────────────────────────────────────────────────────────
  const $ = (id) => document.getElementById(id);
  const canvas = $('globe');
  // The globe itself is drawn by WebGL where available (js/glglobe.js); the 2D
  // canvas on top then only carries markers, arcs and labels. Without WebGL the
  // 2D canvas draws everything and is opaque, so the browser skips blending it.
  const glCanvas = $('gl');
  let glr = null;
  // ?fx: the FX preview (js/fx.js) - extra layers compiled into the renderer only then.
  // The regular view uses it only for the Satellites button (Starlink + aurora).
  const FX_ON = !!(window.FXMode && qs.get('fx') !== '0');
  try { glr = qs.get('renderer') !== '2d' && window.createGlobeGL ? window.createGlobeGL(glCanvas, FX_ON ? { fx: true } : undefined) : null; } catch (e) { reportError(e, 'WebGL init'); }
  if (!glr) glCanvas.style.display = 'none';
  // Opaque when 2D draws everything (the browser skips blending). If WebGL is
  // dropped later the 2D path paints an opaque sky itself, so it still works.
  const ctx = canvas.getContext('2d', { alpha: !!glr });

  /** Any WebGL failure, at any point, falls back to the 2D renderer for good. */
  function disableGL(why, e) {
    if (!glr) return;
    console.warn('[globe] WebGL disabled:', why, e || '');
    glr = null;
    glCanvas.style.display = 'none';
    S.glOff = why;
  }
  function glTry(what, fn) {
    if (!glr) return;
    try { fn(); } catch (e) { disableGL(what, e); }
  }
  // The browser can drop the WebGL context (GPU memory pressure, sleep, a
  // background tab - Firefox does this more readily). Rather than staying on
  // the plain 2D globe, reload once the page is showing; at most 3 times in
  // 10 minutes, so a device that keeps losing it settles on 2D.
  glCanvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    disableGL('context lost');
    let n = [];
    try { n = JSON.parse(sessionStorage.getItem('te-gl-reloads') || '[]').filter((t) => Date.now() - t < 600000); } catch (_) { /* */ }
    if (n.length >= 3) return;
    const go = () => {
      try { sessionStorage.setItem('te-gl-reloads', JSON.stringify([...n, Date.now()])); } catch (_) { /* */ }
      location.reload();
    };
    if (document.visibilityState === 'visible') setTimeout(go, 1500);
    else document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(go, 500); });
  });

  /** Surface unexpected errors on screen - room devices have no console. */
  function reportError(e, where) {
    const msg = (where ? where + ': ' : '') + ((e && (e.message || e.reason && e.reason.message)) || String(e));
    console.error('[globe]', msg, e);
    const box = document.getElementById('error');
    if (!box) return;
    box.hidden = false;
    box.dataset.diag = '1';
    box.textContent = 'Error - ' + msg.slice(0, 300);
  }
  window.addEventListener('error', (e) => reportError(e.error || e.message, 'error'));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason, 'promise'));
  const el = {
    updated: $('updated'), list: $('list'),
    statActive: $('statActive'), statNet: $('statNet'), statApp: $('statApp'), statLoc: $('statLoc'),
    card: $('card'), cardIcon: $('cardIcon'), cardKind: $('cardKind'), cardName: $('cardName'),
    cardMetrics: $('cardMetrics'), cardLocs: $('cardLocs'), cardProgress: $('cardProgress'),
    cardClose: $('cardClose'), tourBtn: $('tourBtn'), timeline: $('timeline'),
    toast: $('toast'), error: $('error'), panel: $('panel'),
  };

  // ── State ────────────────────────────────────────────────────────────────
  const DEFAULT_ZOOM = Math.max(0.6, Math.min(3, num('zoom', 1.2)));
  const view = { lon: -40, lat: 22, zoom: DEFAULT_ZOOM };   // centre of the visible face
  // Render resolution scale: 1 = full device resolution. Lowered automatically
  // if the device can't keep up (see adaptScale), or fixed with ?scale=.
  const FIXED_SCALE = qs.has('scale') ? Math.max(0.4, Math.min(1, num('scale', 1))) : 0;
  const S = {
    scale: FIXED_SCALE || 1, pr: CFG.dpr * (FIXED_SCALE || 1),
    data: null, outages: [], drawOrder: [], free: false, seen: new Set(), filter: 'all',
    selected: null, hits: [],
    lastInput: performance.now(), dragging: false, vel: { lon: 0, lat: 0 },
    flight: null, touring: false, tourIdx: -1, tourT0: 0,
    land: null, borders: null, stars: null, w: 0, h: 0,
  };
  let FXI = null;   // the FX preview, when ?fx is on and WebGL is up
  if (FX_ON && glr) { try { FXI = window.FXMode.start({ glr, toast: (m) => toast(m), getOutages: () => S.outages }); } catch (e) { console.warn('[fx]', e); } }
  if (qs.get('debug') === '1') { window.__S = S; window.__hist = (o) => historyOf(o); window.__fx = FXI; window.__glr = glr; window.__view = view; }   // ?debug=1: app state in the console

  // Resampling tolerance of 1px is invisible on 110m data and roughly halves projection work.
  const projection = d3.geoOrthographic().clipAngle(90).precision(1);
  const path = d3.geoPath(projection, ctx);
  const graticule = d3.geoGraticule().step([15, 15])();
  const SPHERE = { type: 'Sphere' };

  // ── Geometry helpers ─────────────────────────────────────────────────────
  // Measured on resize / mode change only: reading the panel's size every frame
  // forces a synchronous layout.
  // `layCur` eases toward the target so switching modes glides the globe over.
  let layoutCache = null, layCur = null;
  function layout() {
    const tgt = layoutCache || (layoutCache = measureLayout());
    if (!layCur) layCur = { ...tgt };
    return layCur;
  }
  function easeLayout(dt) {
    const tgt = layoutCache || (layoutCache = measureLayout());
    if (!layCur) { layCur = { ...tgt }; return; }
    const f = 1 - Math.pow(0.88, dt / 16);
    for (const k of ['cx', 'cy', 'base']) layCur[k] += (tgt[k] + (k === 'cy' && S.shot ? S.shot.dy : 0) - layCur[k]) * f;
  }
  function invalidateLayout(snap) { layoutCache = null; if (snap) layCur = null; }
  function measureLayout() {
    const panelOnSide = window.innerWidth > 900 && !S.free;
    const panelW = panelOnSide ? el.panel.getBoundingClientRect().width + 32 : 0;
    const w = window.innerWidth, h = window.innerHeight;
    const availW = w - panelW;
    const availH = panelOnSide || S.free ? h : h * 0.62;
    return { cx: availW / 2, cy: availH / 2 + (panelOnSide ? -h * 0.02 : 0), base: Math.min(availW, availH) * 0.41 };
  }

  function wrapLon(l) { return ((l + 540) % 360) - 180; }
  function clampLat(l) { return Math.max(-85, Math.min(85, l)); }

  // Sun position (low-precision almanac; good to a fraction of a degree).
  function subsolar(ms) {
    const d = ms / 86400000 - 10957.5;                       // days since J2000.0
    const g = (357.529 + 0.98560028 * d) * RAD;
    const q = 280.459 + 0.98564736 * d;
    const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;
    const e = (23.439 - 0.00000036 * d) * RAD;
    const dec = Math.asin(Math.sin(e) * Math.sin(L)) / RAD;
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / RAD;
    const gmst = 280.46061837 + 360.98564736629 * d;
    return { lon: wrapLon(ra - gmst), lat: dec };
  }

  // ── Starfield (built once per viewport, then just panned) ────────────────
  function buildStars(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * S.pr); c.height = Math.round(h * S.pr);
    const g = c.getContext('2d', { alpha: false });
    g.fillStyle = '#05070d'; g.fillRect(0, 0, c.width, c.height);
    g.scale(S.pr, S.pr);
    let seed = 0x9e3779b9;
    const rnd = () => {   // mulberry32 - deterministic, so stars don't reshuffle on resize
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const n = Math.max(80, Math.min(600, Math.round((w * h) / 3600)));
    for (let i = 0; i < n; i++) {
      const r = 0.4 + rnd() * 0.9;
      const o = 0.12 + Math.pow(rnd(), 2.2) * 0.6;
      g.fillStyle = `rgba(219,234,254,${o.toFixed(2)})`;
      g.beginPath(); g.arc(r + rnd() * (w - 2 * r), r + rnd() * (h - 2 * r), r, 0, 2 * Math.PI); g.fill();
    }
    return c;
  }

  // ── Glass mode parallax ──────────────────────────────────────────────────
  // How far each depth layer slides, as a fraction of the viewport, when the
  // viewer is at the edge of the tracked range. The UI is the "glass" and never
  // moves; the stars are farthest away, so they move most.
  // 2D-renderer fallback: gentle slide-and-turn, scaled by ?parallax=.
  const PARALLAX_K = Math.max(0, num('parallax', 1));
  const PARALLAX = { stars: 0.02 * PARALLAX_K, globe: 0.01 * PARALLAX_K, lon: 4 * PARALLAX_K, lat: 3 * PARALLAX_K };
  // Lean-to-zoom: pose.z is log2(distance ratio), so twice as close -> 2^0.85 = 1.8x.
  // Off by default: zoom is two-fist grab (pull apart / push together).
  // ?leanzoom=0.85 brings back lean-to-zoom.
  const LEAN_ZOOM_GAIN = num('leanzoom', 0);
  const NO_POSE = { x: 0, y: 0, z: 0 };
  const pose = () => (window.Glass && window.Glass.pose) || NO_POSE;

  // ── Cached artwork ───────────────────────────────────────────────────────
  // Everything that looks the same frame to frame is drawn once into an
  // offscreen canvas and stamped with drawImage, which the GPU does almost for
  // free. Gradients in particular were being rebuilt per frame (and per marker).

  function offscreen(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  /** Atmosphere halo + shaded ocean, drawn for radius R. Smooth gradients scale
   *  without visible loss, so it's only rebuilt when R changes by >20%. */
  let sphereSprite = null;
  function getSphereSprite(R) {
    const want = R * S.pr;
    if (sphereSprite && want / sphereSprite.r > 0.83 && want / sphereSprite.r < 1.2) return sphereSprite;
    const r = Math.max(16, want), half = r * 1.24;
    const c = offscreen(half * 2, half * 2), g = c.getContext('2d');
    const cx = half, cy = half;
    const halo = g.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.22);
    halo.addColorStop(0, 'rgba(56,189,248,0.28)');
    halo.addColorStop(0.35, 'rgba(56,189,248,0.08)');
    halo.addColorStop(1, 'rgba(56,189,248,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(cx, cy, r * 1.22, 0, 2 * Math.PI); g.fill();
    const sea = g.createRadialGradient(cx - r * 0.32, cy - r * 0.44, r * 0.05, cx, cy, r * 1.05);
    sea.addColorStop(0, '#1b2942'); sea.addColorStop(0.62, '#0f172a'); sea.addColorStop(1, '#080d18');
    g.fillStyle = sea;
    g.beginPath(); g.arc(cx, cy, r, 0, 2 * Math.PI); g.fill();
    sphereSprite = { canvas: c, r, half };
    return sphereSprite;
  }

  /** Marker glow + core, one sprite per outage kind. Drawn at 4x the largest
   *  on-screen size so scaling down stays crisp. */
  const GLOW_PX = 96;
  const glowSprites = {};
  function getGlow(kind) {
    if (glowSprites[kind]) return glowSprites[kind];
    const c = offscreen(GLOW_PX * 2, GLOW_PX * 2), g = c.getContext('2d');
    const m = GLOW_PX, core = GLOW_PX / 3;     // glow reaches 3x the core radius
    const grad = g.createRadialGradient(m, m, 0, m, m, m);
    grad.addColorStop(0, `rgba(${RGB[kind]},0.55)`);
    grad.addColorStop(1, `rgba(${RGB[kind]},0)`);
    g.fillStyle = grad; g.beginPath(); g.arc(m, m, m, 0, 2 * Math.PI); g.fill();
    g.fillStyle = `rgb(${RGB[kind]})`; g.beginPath(); g.arc(m, m, core, 0, 2 * Math.PI); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(m, m, core * 0.35, 0, 2 * Math.PI); g.fill();
    glowSprites[kind] = c;
    return c;
  }

  /** Night-side caps around the antisolar point. The geometry is rebuilt only
   *  when the sun has moved a quarter-degree (about once a minute). */
  const NIGHT_RADII = [95, 89, 83, 77];
  let night = { key: '', caps: [] };
  function nightCaps() {
    const sun = subsolar(Date.now());
    const anti = [wrapLon(sun.lon + 180), -sun.lat];
    const key = Math.round(anti[0] * 4) + ',' + Math.round(anti[1] * 4);
    if (key !== night.key) {
      night = { key, caps: NIGHT_RADII.map((r) => d3.geoCircle().center(anti).radius(r).precision(2)()) };
    }
    return night.caps;
  }

  // Location unit vectors, so the far-side test is a dot product per marker.
  function unitVec(lon, lat) {
    const l = lon * RAD, p = lat * RAD, c = Math.cos(p);
    return [c * Math.cos(l), c * Math.sin(l), Math.sin(p)];
  }
  let viewVec = [1, 0, 0];
  const FAR_SIDE = Math.cos(Math.PI / 2 - 0.02);
  function isVisible(lon, lat, v) {
    v = v || unitVec(lon, lat);
    return v[0] * viewVec[0] + v[1] * viewVec[1] + v[2] * viewVec[2] > FAR_SIDE;
  }

  // ── Overlay projection ───────────────────────────────────────────────────
  // Everything drawn on the 2D overlay (markers, arcs, labels, taps, the
  // floating callout) goes through `proj`, so it lines up with whichever globe
  // is underneath: d3's orthographic for the 2D renderer, or the WebGL
  // renderer's off-axis perspective camera.
  // eyeX / eyeY: how far the virtual eye moves at full head offset, as a share
  // of the screen. Small on purpose - a soft sense of depth, not a swing.
  const SCENE = { depth: num('depth', 0.6), eye: num('eye', 1.0), eyeX: 0.1 * PARALLAX_K, eyeY: 0.07 * PARALLAX_K };
  let cam = null;   // perspective camera for this frame (WebGL), else null
  const proj = {
    point(lon, lat, v) {
      if (!cam) return isVisible(lon, lat, v) ? projection([lon, lat]) : null;
      v = v || unitVec(lon, lat);
      const { e, n, c, C, E, Rw } = cam;
      // world -> view -> scene axes (y down, z into the screen)
      const vx = e[0] * v[0] + e[1] * v[1] + e[2] * v[2];
      const vy = n[0] * v[0] + n[1] * v[1] + n[2] * v[2];
      const vz = c[0] * v[0] + c[1] * v[1] + c[2] * v[2];
      const nx = vx, ny = -vy, nz = -vz;
      const hx = C[0] + Rw * nx, hy = C[1] + Rw * ny, hz = C[2] + Rw * nz;
      // Facing the eye?
      const tx = E[0] - hx, ty = E[1] - hy, tz = E[2] - hz;
      if (nx * tx + ny * ty + nz * tz <= 0.02 * Math.hypot(tx, ty, tz)) return null;
      const t = -E[2] / (hz - E[2]);
      return [E[0] + (hx - E[0]) * t, E[1] + (hy - E[1]) * t];
    },
    invert(x, y) {
      if (!cam) {
        const ll = projection.invert([x, y]);
        return ll && d3.geoDistance(ll, [view.lon, view.lat]) < Math.PI / 2 ? ll : null;
      }
      const { e, n, c, C, E, Rw } = cam;
      let dx = x - E[0], dy = y - E[1], dz = -E[2];
      const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
      const ox = C[0] - E[0], oy = C[1] - E[1], oz = C[2] - E[2];
      const b = ox * dx + oy * dy + oz * dz, c2 = ox * ox + oy * oy + oz * oz - b * b;
      if (c2 >= Rw * Rw) return null;
      const t = b - Math.sqrt(Rw * Rw - c2);
      const nx = (E[0] + dx * t - C[0]) / Rw, ny = (E[1] + dy * t - C[1]) / Rw, nz = (E[2] + dz * t - C[2]) / Rw;
      const vx = nx, vy = -ny, vz = -nz;
      const w = [e[0] * vx + n[0] * vy + c[0] * vz, e[1] * vx + n[1] * vy + c[1] * vz, e[2] * vx + n[2] * vy + c[2] * vz];
      return [Math.atan2(w[1], w[0]) / RAD, Math.asin(Math.max(-1, Math.min(1, w[2]))) / RAD];
    },
    /** Great-circle arc a -> b into the current ctx path (visible runs only). */
    arc(a, b) {
      if (!cam) { path({ type: 'LineString', coordinates: [a, b] }); return; }
      const ip = d3.geoInterpolate(a, b);
      const steps = Math.max(8, Math.min(64, Math.ceil(d3.geoDistance(a, b) / RAD / 2)));
      let pen = false;
      for (let i = 0; i <= steps; i++) {
        const q = ip(i / steps), p = proj.point(q[0], q[1]);
        if (!p) { pen = false; continue; }
        if (pen) ctx.lineTo(p[0], p[1]); else { ctx.moveTo(p[0], p[1]); pen = true; }
      }
    },
  };

  /** Off-axis camera: screen = glass at z=0, eye at z=-D moved by head
   *  tracking, globe sized so that from a centred eye it looks exactly R. */
  function makeCamera(L, R, lon, lat, P) {
    const D = SCENE.eye * S.w, zf = SCENE.depth * S.w;
    const sinA = Math.sin(Math.atan(R / D));
    const Rw = sinA * (D + zf) / (1 - sinA);
    const l = lon * RAD, f = lat * RAD, sl = Math.sin(l), cl = Math.cos(l), sf = Math.sin(f), cf = Math.cos(f);
    return {
      Rw, D,
      C: [L.cx, L.cy, zf + Rw],
      E: [L.cx + P.x * S.w * SCENE.eyeX, L.cy - P.y * S.h * SCENE.eyeY, -D],
      e: [-sl, cl, 0], n: [-sf * cl, -sf * sl, cf], c: [cf * cl, cf * sl, sf],
    };
  }

  // ── Rendering ────────────────────────────────────────────────────────────
  function resize() {
    S.w = window.innerWidth; S.h = window.innerHeight;
    // Full resolution whether or not the camera is on (dropping to 1x for
    // gestures cost more in looks than it gained in tracking speed).
    S.pr = CFG.dpr * S.scale;
    canvas.width = Math.round(S.w * S.pr); canvas.height = Math.round(S.h * S.pr);
    S.stars = buildStars(S.w, S.h);
    sphereSprite = null;
    glTry('resize', () => { glr.resize(canvas.width, canvas.height); glr.setStars(S.stars); });
    invalidateLayout(true);
  }

  function starOffset() {
    const P = pose();
    return {
      x: -(view.lon / 360) * S.w * 0.5 - P.x * S.w * PARALLAX.stars,
      y: (view.lat / 90) * S.h * 0.175 + P.y * S.h * PARALLAX.stars,
    };
  }

  function drawSky() {
    const { w, h } = S;
    // The sky drifts as the globe turns - half a screen per full revolution.
    // Plus the opposite-direction parallax shift when Glass mode is tracking.
    // The star tile is opaque (space colour baked in), so no clear is needed.
    const o = starOffset();
    let ox = o.x % w; if (ox > 0) ox -= w;
    let oy = o.y % h; if (oy > 0) oy -= h;
    for (let x = ox; x < w; x += w) for (let y = oy; y < h; y += h) ctx.drawImage(S.stars, x, y, w, h);
  }

  function drawGlobe(now, L) {
    // Glass mode: the globe slides opposite to the viewer's head and turns to
    // show the side they are now looking from - what an object behind a window
    // does - and leaning in zooms. Render-only; the user's own view (drag, zoom,
    // tour) is untouched.
    const P = pose();
    const R = L.base * Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, view.zoom * Math.pow(2, P.z * LEAN_ZOOM_GAIN)));
    S.R = R;

    if (glr) {
      // WebGL: a real perspective camera does the parallax - no fake offsets.
      cam = makeCamera(L, R, view.lon, view.lat, P);
      const sun = subsolar(Date.now()), pr = S.pr;
      // Stars are at infinity: on the glass they move exactly with the eye.
      const sx = -(view.lon / 360) * S.w * 0.5 + (cam.E[0] - L.cx);
      const sy = (view.lat / 90) * S.h * 0.175 + (cam.E[1] - L.cy);
      glTry('render', () => glr.render({
        eye: cam.E.map((v) => v * pr), ctr: cam.C.map((v) => v * pr), Rw: cam.Rw * pr, R: R * pr,
        lon: view.lon, lat: view.lat, sun: unitVec(sun.lon, sun.lat), starX: -sx * pr, starY: -sy * pr, px: pr,
      }));
    }
    if (!glr) {
      // 2D renderer: orthographic, with the simple slide-and-turn parallax.
      cam = null;
      L = { ...L, cx: L.cx - P.x * S.w * PARALLAX.globe, cy: L.cy + P.y * S.h * PARALLAX.globe };
      const cLon = view.lon + P.x * PARALLAX.lon, cLat = clampLat(view.lat + P.y * PARALLAX.lat);
      projection.translate([L.cx, L.cy]).scale(R).rotate([-cLon, -cLat]);
      viewVec = unitVec(cLon, cLat);
    }
    drawPlaceTag();   // a place picked in search: its tag follows the globe
    if (glr) {
      ctx.clearRect(0, 0, S.w, S.h);
      perfMark('gl');
      drawPlaces(Math.max(0.7, Math.min(1.6, R / 430)));
      if (window.Flights && window.Flights.on) window.Flights.draw(ctx, proj, Math.max(0.7, Math.min(1.6, R / 430)), performance.now(), glr, R);   // Flights button: live aircraft
      drawOutages(now, R);
      drawRoom(now, Math.max(0.7, Math.min(1.6, R / 430)));
      drawQuakeTag(Math.max(0.7, Math.min(1.6, R / 430)));
      drawSpace(Math.max(0.7, Math.min(1.6, R / 430)));
      if (window.Holiday && window.Holiday.on) window.Holiday.draw(ctx, cam, proj3, Math.max(0.7, Math.min(1.6, R / 430)), S.w, S.h);   // Holiday button
      perfMark('markers');
      return;
    }

    // Halo + ocean (cached sprite).
    const sp = getSphereSprite(R);
    const k = R / (sp.r / S.pr);
    const hs = (sp.half / S.pr) * k;
    ctx.drawImage(sp.canvas, L.cx - hs, L.cy - hs, hs * 2, hs * 2);

    perfMark('sphere');
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(148,163,184,0.16)'; ctx.lineWidth = 0.7;
    ctx.beginPath(); path(graticule); ctx.stroke();

    if (S.land) {
      // One projection of the land serves both the fill and the coastline.
      ctx.beginPath(); path(S.land);
      ctx.fillStyle = '#24344b'; ctx.fill();
      ctx.strokeStyle = 'rgba(110,140,185,0.55)'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.strokeStyle = '#486084'; ctx.lineWidth = 0.7;
      ctx.beginPath(); path(S.borders); ctx.stroke();
    }
    perfMark('land');

    // Night side: four soft bands so the terminator reads as dusk, not a line.
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    for (const cap of nightCaps()) { ctx.beginPath(); path(cap); ctx.fill(); }
    perfMark('night');

    // Limb.
    ctx.strokeStyle = 'rgba(56,189,248,0.45)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(L.cx, L.cy, R, 0, 2 * Math.PI); ctx.stroke();

    drawPlaces(Math.max(0.7, Math.min(1.6, R / 430)));
    drawOutages(now, R);
    drawRoom(now, Math.max(0.7, Math.min(1.6, R / 430)));
    perfMark('markers');
  }

  // ── Local time and weather, under the title ──────────────────────────────
  // The clock is this screen's own time zone; the weather is for the room's
  // location (from its public IP, the same lookup the path trace uses).
  const localClock = document.getElementById('localClock'), localDate = document.getElementById('localDate'), localWx = document.getElementById('localWx');
  const localTemp = document.getElementById('localTemp'), localCity = document.getElementById('localCity');
  function tickClock() {
    const d = new Date();
    localDate.textContent = d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    localClock.textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  const PRECISE_KEY = 'te-precise-loc';
  function preciseLoc() {
    try { const v = JSON.parse(localStorage.getItem(PRECISE_KEY) || 'null'); return v && isFinite(v.lat) && isFinite(v.lon) ? v : null; } catch (_) { return null; }
  }
  /** Ask the browser for this device's position (it asks the person first),
   *  name the place, save it on this device, and refresh everything local. */
  function usePreciseLocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('Location isn\u2019t available on this device'));
      navigator.geolocation.getCurrentPosition(async (pos) => {
        const lat = pos.coords.latitude, lon = pos.coords.longitude;
        let city = '', region = '';
        try {
          const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&localityLanguage=en`);
          const j = r.ok ? await r.json() : {};
          city = j.city || j.locality || ''; region = j.principalSubdivision || '';
        } catch (_) { /* coordinates alone are fine */ }
        try { localStorage.setItem(PRECISE_KEY, JSON.stringify({ lat, lon, city, region, acc: Math.round(pos.coords.accuracy || 0), t: Date.now() })); } catch (_) { /* private mode */ }
        S.wxBrief = null; S.wxNow = null;
        await localWeather();
        resolve({ city, region });
      }, (err) => reject(new Error(err.code === 1 ? 'Location permission was declined' : 'Couldn\u2019t get the location')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10 * 60e3 });
    });
  }
  function useNetworkLocation() {
    try { localStorage.removeItem(PRECISE_KEY); } catch (_) { /* */ }
    S.wxBrief = null; S.wxNow = null;
    return localWeather();
  }

  async function localWeather() {
    try {
      let room = window.PathTrace && window.PathTrace.roomInfo ? await window.PathTrace.roomInfo() : null;
      if (!room || !isFinite(room.lat)) return;
      // A precise location set on this device (the forecast card's "Use my
      // exact location") replaces the network's guess for the place - the
      // provider and its network stay as the IP lookup found them.
      const pre = preciseLoc();
      if (pre) room = { ...room, lat: pre.lat, lon: pre.lon, city: pre.city || room.city, region: pre.region || room.region, precise: true };
      S.room = room;   // the globe marks it (drawRoom)
      // The spoken rundown for the tour (js/wxbrief.js); live speech only -
      // cloud speech gets its own, rendered by the GitHub Action.
      if (window.WxBrief) window.WxBrief.get(room.lat, room.lon, { fahrenheit: !WX_C }).then((w) => { if (w) S.wxBrief = w; }).catch(() => {});
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + room.lat.toFixed(3) + '&longitude=' + room.lon.toFixed(3)
        + '&current=temperature_2m,weather_code,is_day,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,precipitation'
        + '&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max&forecast_days=1&timezone=auto'
        + '&hourly=temperature_2m,weather_code,precipitation_probability,is_day&forecast_hours=13'
        + (WX_C ? '' : '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch'));
      const wj = r.ok ? await r.json() : null, c = wj && wj.current;
      S.wxNow = wj;   // the forecast card's "now" section
      if (!c) throw new Error('weather ' + r.status);
      const g = localWx.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
      localWx.width = localWx.height = Math.round(28 * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, 28, 28);
      drawWx(c.weather_code, c.is_day === 1, 14, 14, 25, g);
      localWx.hidden = false;
      localTemp.textContent = `${Math.round(c.temperature_2m)}\u00B0`;
      S.roomWx = { code: c.weather_code, day: c.is_day === 1, t: c.temperature_2m };
      localWeather.retry = 0;
      localCity.textContent = room.city || '';
    } catch (_) {
      // No weather is fine, but don't leave it blank for the full 15 minutes:
      // try again in a minute (then 2, 4 ... up to 15).
      clearTimeout(localWeather.t);
      localWeather.retry = Math.min(15, (localWeather.retry || 0.5) * 2);
      localWeather.t = setTimeout(localWeather, localWeather.retry * 60e3);
    }
  }

  // ── Weather on city labels (Open-Meteo: free, no key, CORS) ────────────
  // Fetched for a selected outage's locations in one batched request, cached
  // 15 minutes, drawn as temperature + a small vector symbol (no emoji font
  // needed on the device).
  const WX_C = qs.get('units') === 'c';
  const wx = new Map();   // "lat,lon" -> { t, code, day, at } | 'pending'
  const wxKey = (l) => `${l.lat.toFixed(2)},${l.lon.toFixed(2)}`;
  function fetchWeather(locs) {
    const now = Date.now();
    const need = locs.filter((l) => { const w = wx.get(wxKey(l)); return !w || (w !== 'pending' && now - w.at > 15 * 60e3); }).slice(0, 40);
    if (!need.length) return;
    need.forEach((l) => wx.set(wxKey(l), 'pending'));
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + need.map((l) => l.lat.toFixed(3)).join(',')
      + '&longitude=' + need.map((l) => l.lon.toFixed(3)).join(',')
      + '&current=temperature_2m,weather_code,is_day' + (WX_C ? '' : '&temperature_unit=fahrenheit');
    fetch(url).then((r) => r.json()).then((d) => {
      const arr = Array.isArray(d) ? d : [d];
      arr.forEach((x, i) => { if (x && x.current) wx.set(wxKey(need[i]), { t: x.current.temperature_2m, code: x.current.weather_code, day: x.current.is_day === 1, at: Date.now() }); });
    }).catch(() => need.forEach((l) => wx.delete(wxKey(l))));
  }
  /** WMO weather code -> simple symbol, drawn centred at (x, y), size s. */
  function drawWx(code, day, x, y, s, g) {
    const c2 = g || ctx;   // draws on the globe overlay unless given another canvas
    const kind = code === 0 ? 'clear' : code <= 2 ? 'partly' : code === 3 ? 'cloud' : code <= 48 ? 'fog'
      : code <= 67 || (code >= 80 && code <= 82) ? 'rain' : code <= 77 || code <= 86 ? 'snow' : 'storm';
    const sun = (cx, cy, r) => {
      if (day) {
        c2.strokeStyle = c2.fillStyle = '#fbbf24'; c2.lineWidth = Math.max(1, r * 0.28);
        c2.beginPath(); c2.arc(cx, cy, r * 0.55, 0, 2 * Math.PI); c2.fill();
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          c2.beginPath(); c2.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8); c2.lineTo(cx + Math.cos(a) * r * 1.1, cy + Math.sin(a) * r * 1.1); c2.stroke();
        }
      } else {
        c2.fillStyle = '#cbd5e1';
        c2.beginPath(); c2.arc(cx, cy, r * 0.75, 0, 2 * Math.PI); c2.fill();
        c2.fillStyle = 'rgba(5,7,13,1)';
        c2.beginPath(); c2.arc(cx + r * 0.35, cy - r * 0.25, r * 0.62, 0, 2 * Math.PI); c2.fill();
      }
    };
    const cloud = (cx, cy, w, color) => {
      c2.fillStyle = color || '#cbd5e1';
      c2.beginPath();
      c2.arc(cx - w * 0.25, cy + w * 0.05, w * 0.22, 0, 2 * Math.PI);
      c2.arc(cx + w * 0.02, cy - w * 0.1, w * 0.3, 0, 2 * Math.PI);
      c2.arc(cx + w * 0.28, cy + w * 0.06, w * 0.2, 0, 2 * Math.PI);
      c2.fill();
      c2.fillRect(cx - w * 0.25, cy + w * 0.05, w * 0.53, w * 0.21);
    };
    c2.save();
    c2.lineCap = 'round';
    if (kind === 'clear') sun(x, y, s * 0.5);
    else if (kind === 'partly') { sun(x + s * 0.18, y - s * 0.18, s * 0.38); cloud(x - s * 0.05, y + s * 0.08, s * 0.8); }
    else if (kind === 'cloud') cloud(x, y, s);
    else if (kind === 'fog') {
      c2.strokeStyle = '#cbd5e1'; c2.lineWidth = s * 0.12;
      for (let i = -1; i <= 1; i++) { c2.beginPath(); c2.moveTo(x - s * 0.4, y + i * s * 0.25); c2.lineTo(x + s * 0.4, y + i * s * 0.25); c2.stroke(); }
    } else {
      cloud(x, y - s * 0.12, s * 0.9);
      if (kind === 'rain') {
        c2.strokeStyle = '#60a5fa'; c2.lineWidth = s * 0.1;
        for (const dx of [-0.22, 0, 0.22]) { c2.beginPath(); c2.moveTo(x + dx * s, y + s * 0.22); c2.lineTo(x + dx * s - s * 0.07, y + s * 0.45); c2.stroke(); }
      } else if (kind === 'snow') {
        c2.fillStyle = '#f8fafc';
        for (const dx of [-0.22, 0, 0.22]) { c2.beginPath(); c2.arc(x + dx * s, y + s * 0.36, s * 0.07, 0, 2 * Math.PI); c2.fill(); }
      } else {
        c2.fillStyle = '#fbbf24';
        c2.beginPath(); c2.moveTo(x + s * 0.05, y + s * 0.12); c2.lineTo(x - s * 0.12, y + s * 0.38); c2.lineTo(x + s * 0.02, y + s * 0.38);
        c2.lineTo(x - s * 0.06, y + s * 0.58); c2.lineTo(x + s * 0.16, y + s * 0.3); c2.lineTo(x + s * 0.02, y + s * 0.3); c2.closePath(); c2.fill();
      }
    }
    c2.restore();
  }

  // The panel's time window (the Internet Insights toggle): 1, 6, 12 or 24
  // hours. An outage counts if it was still going at any point in it.
  const WINDOWS = [1, 6, 12, 24];
  S.windowH = 24;
  try { const w = +localStorage.getItem('te-window'); if (WINDOWS.includes(w)) S.windowH = w; } catch (_) { /* default */ }
  function inWindow(o) {
    return S.windowH >= 24 || o.active || o.start + (o.durationS || 0) * 1000 >= dataNow() - S.windowH * 3600e3;
  }
  const windowLabel = (h) => (h === 1 ? 'Last hour' : `Last ${h} hours`);

  // Regions (the Global Outages region filter): each location gets one, from
  // its country where the name says it, else from its coordinates. An outage
  // shows if any of its locations is in a chosen region. Remembered here.
  const REGIONS = [
    { id: 'na', name: 'North America', short: 'N. America' },
    { id: 'latam', name: 'Latin America & Caribbean', short: 'LATAM' },
    { id: 'eu', name: 'Europe', short: 'Europe' },
    { id: 'mea', name: 'Middle East & Africa', short: 'MEA' },
    { id: 'apac', name: 'Asia Pacific', short: 'APAC' },
  ];
  const LATAM_C = /\b(mexico|guatemala|belize|honduras|el salvador|nicaragua|costa rica|panama|cuba|haiti|dominican|jamaica|puerto rico|bahamas|barbados|trinidad|aruba|cura[cç]ao|cayman|virgin islands|guadeloupe|martinique|colombia|venezuela|ecuador|peru|bolivia|brazil|brasil|paraguay|uruguay|argentina|chile|guyana|suriname|french guiana)\b/i;
  const NA_C = /(,\s*(us|usa|united states|canada|ca)$)|\b(united states|canada|greenland|bermuda)\b/i;
  function regionOf(l) {
    const nm = String(l.name || '');
    const c = nm.split(',').pop().trim();
    if (LATAM_C.test(c)) return 'latam';
    if (NA_C.test(nm)) return 'na';
    const lat = l.lat, lon = l.lon;
    if (lon < -30) {
      if (lat < 14.5) return 'latam';
      if (lat < 32.6 && lon > -118 && lon < -86.6 && !(lat > 25.8 && lon > -106.6)) return 'latam';   // Mexico, not Texas
      if (lat < 24.4 && lon >= -86.6) return 'latam';                                            // the Caribbean
      return 'na';
    }
    if (lon >= 60 || lon < -150) return 'apac';
    if (lat >= 35.5 && lon < 45) return 'eu';
    return 'mea';
  }
  S.regions = null;   // null = all; else a Set of region ids
  try { const r = JSON.parse(localStorage.getItem('te-regions') || 'null'); if (Array.isArray(r) && r.length && r.length < REGIONS.length) S.regions = new Set(r); } catch (_) { /* all */ }
  const locInRegion = (l) => !S.regions || S.regions.has(l.region || (l.region = regionOf(l)));
  const inRegion = (o) => !S.regions || o.locations.some(locInRegion);
  // An outage's locations inside the selected regions (all of them when none
  // is picked): what the globe, card and list show. byWeight follows the same.
  const locsOf = (o) => { if (!S.regions) return o.locations; const l = o.locations.filter(locInRegion); return l.length ? l : o.locations; };
  const weightOf = (o) => (S.regions ? locsOf(o).slice().sort((a, b) => b.n - a.n) : o.byWeight);
  /** In the panel's time window and region. */
  const inScope = (o) => inWindow(o) && inRegion(o);
  const regionLabel = () => (!S.regions ? 'All regions' : S.regions.size === 1 ? REGIONS.find((r) => S.regions.has(r.id)).short : `${S.regions.size} regions`);
  /** The line under the title: the time window and when the data was published. */
  function showUpdated() {
    if (!S.updatedT) return;
    // Over 30 minutes old: say so (amber), rather than look current.
    const ageMin = (Date.now() - S.updatedT) / 60000, late = ageMin > 30;
    const ago = ageMin < 90 ? `${Math.round(ageMin)} min ago` : `${Math.round(ageMin / 60)} h ago`;
    el.updated.textContent = `${windowLabel(S.windowH).toLowerCase()}${S.regions ? ' \u00B7 ' + regionLabel() : ''} \u2014 updated ${fmtTime(S.updatedT)}` + (late ? ` \u00B7 delayed (${ago})` : '');
    el.updated.classList.toggle('late', late);
  }
  setInterval(showUpdated, 60e3);
  // Filters (the totals): all, application, network, active - or locations,
  // which lists places instead of outages (every outage stays on the globe).
  function outageVisible(o) {
    const f = S.filter;
    return (f === 'all' || f === 'locations' || (f === 'active' ? o.active : o.kind === f)) && inScope(o);
  }

  /** Is this location the one being looked at? (Card hover/tap, or the
   *  mouse within ~20 px of it on the globe.) */
  function wxFocus(loc, p) {
    if (loc === S.locHover || loc === S.locPick) return true;
    const near = (m) => m && performance.now() - m.t < 4000
      && (Math.hypot(m.x - p[0], m.y - p[1]) < 22 || inBox(m, S.wxBoxes && S.wxBoxes.get(wxKey(loc))));
    return !!(near(S.mouse) || near(S.handPt));
  }
  const inBox = (m, b) => !!(b && m.x >= b.x0 && m.x <= b.x1 && m.y >= b.y0 && m.y <= b.y1);
  /** The pointer (mouse or hand cursor) over this box? */
  const pointerIn = (b) => [S.mouse, S.handPt].some((m) => m && performance.now() - m.t < 4000 && inBox(m, b));
  /** Where this device connects from (its public IP's location, the same one
   *  the local weather and path traces use): a still, green reticle - a shape
   *  and colour no outage uses, and no pulse, so it never reads as one. */
  function drawRoom(now, k) {
    const room = S.room;
    if (!room || !isFinite(room.lat) || (room.lat === 0 && room.lon === 0)) return;
    const p = proj.point(room.lon, room.lat);
    if (!p) return;
    // A fine location reticle in the globe's HUD style: hairline ring, four
    // ticks and a small core, each over a faint dark keyline so it reads on
    // land, sea and radar alike. Still - no glow or pulse like an outage.
    const [x, y] = p, R = 6 * k, G = '52,211,153';
    S.roomPt = { x, y };   // for hover and tap
    const focus = roomFocus();
    const ink = focus ? '#7ff5c8' : `rgba(${G},0.95)`, line = 1.1 * k, key = 'rgba(4,8,16,0.55)';
    ctx.save();
    ctx.lineCap = 'round';
    const stroke = (path) => {
      ctx.lineWidth = line + 1.6 * k; ctx.strokeStyle = key; path(); ctx.stroke();
      ctx.lineWidth = line; ctx.strokeStyle = ink; ctx.stroke();
    };
    stroke(() => { ctx.beginPath(); ctx.arc(x, y, R, 0, 2 * Math.PI); });
    stroke(() => {
      ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(x + dx * (R + 2 * k), y + dy * (R + 2 * k));
        ctx.lineTo(x + dx * (R + 5.5 * k), y + dy * (R + 5.5 * k));
      }
    });
    ctx.fillStyle = key; ctx.beginPath(); ctx.arc(x, y, 2.6 * k, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(x, y, 1.8 * k, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
    if (focus) roomTag(x + R + 9 * k, y, k);
  }
  /** The earthquake under the pointer (mouse or hand cursor), or tapped in the
   *  last few seconds: a ring on it and a small card (magnitude, where, when, depth). */
  function quakeAt(x, y, r) {
    let best = null, bd = r;
    for (const q of (FXI && FXI.quakes()) || []) {
      const p = proj.point(q.lon, q.lat);
      if (!p) continue;
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d < bd) { bd = d; best = { q, p }; }
    }
    return best;
  }
  function drawQuakeTag(k) {
    if (!FXI) return;
    const t = performance.now();
    let hit = null;
    if (S.quakePick && t < S.quakePick.until) {
      const p = proj.point(S.quakePick.q.lon, S.quakePick.q.lat);
      if (p) hit = { q: S.quakePick.q, p };
    }
    for (const m of [S.mouse, S.handPt]) if (!hit && m && t - m.t < 4000) hit = quakeAt(m.x, m.y, 16 * k);
    if (!hit) return;
    const { q, p: [x, y] } = hit;
    const font = (wt, px) => `${wt} ${Math.round(px * k)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
    const ago = (Date.now() - q.time) / 60000;
    const when = ago < 60 ? `${Math.max(1, Math.round(ago))} min ago` : `${Math.round(ago / 60)} h ago`;
    const head = `EARTHQUAKE \u00B7 M${q.mag.toFixed(1)}`;
    const place = q.place || `${q.lat.toFixed(1)}, ${q.lon.toFixed(1)}`;
    const sub = `${when} \u00B7 ${fmtTime(q.time)}${isFinite(q.depth) ? ` \u00B7 ${Math.round(q.depth)} km deep` : ''}`;
    ctx.save();
    ctx.lineWidth = 1.4 * k; ctx.strokeStyle = 'rgba(253,224,71,0.9)';
    ctx.beginPath(); ctx.arc(x, y, 9 * k, 0, 2 * Math.PI); ctx.stroke();
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.font = font(800, 9.5); const w1 = ctx.measureText(head).width;
    ctx.font = font(600, 13); const w2 = ctx.measureText(place).width;
    ctx.font = font(500, 11); const w3 = ctx.measureText(sub).width;
    const pad = 9 * k, bw = Math.max(w1, w2, w3) + pad * 2, bh = 56 * k;
    let bx = x + 16 * k; if (bx + bw > S.w - 8) bx = x - 16 * k - bw;
    const top = Math.max(8, Math.min(S.h - bh - 8, y - bh / 2));
    ctx.fillStyle = 'rgba(5,7,13,0.9)';
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, top, bw, bh, 8 * k); else ctx.rect(bx, top, bw, bh); ctx.fill();
    ctx.lineWidth = 1 * k; ctx.strokeStyle = 'rgba(253,224,71,0.5)'; ctx.stroke();
    ctx.font = font(800, 9.5); ctx.fillStyle = '#fde047'; ctx.fillText(head, bx + pad, top + 12 * k);
    ctx.font = font(600, 13); ctx.fillStyle = '#e6edf7'; ctx.fillText(place, bx + pad, top + 28 * k);
    ctx.font = font(500, 11); ctx.fillStyle = '#94a3b8'; ctx.fillText(sub, bx + pad, top + 44 * k);
    ctx.restore();
  }

  // ── Satellites (the Satellites button): the crewed stations, and a card and
  // the whole orbit for whichever satellite is under the pointer ──────────
  /** A point in space (world axes, Earth radii) on screen, as the WebGL camera
   *  sees it; null when it's behind the Earth or the viewer. */
  function proj3(w) {
    if (!cam) return null;
    const v = [w[0] * cam.e[0] + w[1] * cam.e[1] + w[2] * cam.e[2], w[0] * cam.n[0] + w[1] * cam.n[1] + w[2] * cam.n[2], w[0] * cam.c[0] + w[1] * cam.c[1] + w[2] * cam.c[2]];
    const E = cam.E, C = cam.C, Rw = cam.Rw;
    const h = [C[0] + Rw * v[0], C[1] - Rw * v[1], C[2] - Rw * v[2]];
    if (h[2] <= E[2] + 1) return null;
    const d = [h[0] - E[0], h[1] - E[1], h[2] - E[2]], oc = [E[0] - C[0], E[1] - C[1], E[2] - C[2]];
    const a = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], b = oc[0] * d[0] + oc[1] * d[1] + oc[2] * d[2];
    const disc = b * b - a * (oc[0] * oc[0] + oc[1] * oc[1] + oc[2] * oc[2] - Rw * Rw * 0.999);
    if (disc > 0) { const t = (-b - Math.sqrt(disc)) / a; if (t > 0 && t < 1) return null; }
    const sc = -E[2] / (h[2] - E[2]);
    return [E[0] + (h[0] - E[0]) * sc, E[1] + (h[1] - E[1]) * sc];
  }
  /** A polyline through points in space, skipping the parts hidden behind the Earth. */
  function strokeSpace(pts, style, width, alphaOf) {
    let prev = null;
    ctx.lineWidth = width; ctx.lineCap = 'round';
    pts.forEach((w, i) => {
      const p = proj3(w);
      if (p && prev) {
        ctx.strokeStyle = alphaOf ? style.replace('ALPHA', alphaOf(i).toFixed(3)) : style;
        ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
      }
      prev = p;
    });
  }
  function spaceCard(x, y, k, head, accent, lines) {
    const font = (wt, px) => `${wt} ${Math.round(px * k)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
    ctx.save();
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.font = font(800, 9.5); let w = ctx.measureText(head).width;
    ctx.font = font(600, 13); w = Math.max(w, ctx.measureText(lines[0]).width);
    ctx.font = font(500, 11); for (const l of lines.slice(1)) w = Math.max(w, ctx.measureText(l).width);
    const pad = 9 * k, bw = w + pad * 2, bh = (26 + 16 * lines.length) * k;
    let bx = x + 16 * k; if (bx + bw > S.w - 8) bx = x - 16 * k - bw;
    const top = Math.max(8, Math.min(S.h - bh - 8, y - bh / 2));
    ctx.fillStyle = 'rgba(5,7,13,0.9)';
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, top, bw, bh, 8 * k); else ctx.rect(bx, top, bw, bh); ctx.fill();
    ctx.lineWidth = 1 * k; ctx.strokeStyle = accent.replace('ALPHA', '0.5'); ctx.stroke();
    ctx.font = font(800, 9.5); ctx.fillStyle = accent.replace('ALPHA', '1'); ctx.fillText(head, bx + pad, top + 12 * k);
    ctx.font = font(600, 13); ctx.fillStyle = '#e6edf7'; ctx.fillText(lines[0], bx + pad, top + 28 * k);
    ctx.font = font(500, 11); ctx.fillStyle = '#94a3b8';
    lines.slice(1).forEach((l, i) => ctx.fillText(l, bx + pad, top + (44 + 16 * i) * k));
    ctx.restore();
  }
  const satLines = (inf, extra) => [
    ...(extra ? [extra] : []),
    `${Math.round(inf.altKm).toLocaleString()} km up \u00B7 ${Math.round(inf.kmh / 100) * 100 >= 1000 ? (Math.round(inf.kmh / 100) * 100).toLocaleString() : Math.round(inf.kmh)} km/h`,
    `One lap every ${Math.round(inf.periodMin)} min \u00B7 ${inf.incDeg.toFixed(1)}\u00B0 orbit \u00B7 ${inf.lit ? 'in sunlight' : "in Earth's shadow"}`,
  ];
  function drawSpace(k) {
    if (!FXI || !cam || !FXI.skyOn()) return;
    const sunLL = subsolar(Date.now()), sun = unitVec(sunLL.lon, sunLL.lat);
    const t = performance.now();
    const ptr = [S.mouse, S.handPt].find((m) => m && t - m.t < 4000);
    ctx.save();
    // Stations: a trail of the last part of the orbit, a bright marker and a name.
    const sts = FXI.stations(sun);
    let hover = null;
    for (const st of sts) {
      strokeSpace(st.trail, 'rgba(250,204,21,ALPHA)', 1.6 * k, (i) => 0.05 + 0.55 * (i / st.trail.length));
      const p = proj3(st.pos);
      if (!p) continue;
      ctx.fillStyle = 'rgba(250,204,21,0.25)'; ctx.beginPath(); ctx.arc(p[0], p[1], 7 * k, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(p[0], p[1], 3 * k, 0, 2 * Math.PI); ctx.fill();
      ctx.font = `700 ${Math.round(11 * k)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
      ctx.textBaseline = 'middle'; ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(4,8,16,0.8)';
      ctx.strokeText(st.name, p[0] + 9 * k, p[1]); ctx.fillStyle = '#fde68a'; ctx.fillText(st.name, p[0] + 9 * k, p[1]);
      if (ptr && Math.hypot(ptr.x - p[0], ptr.y - p[1]) < 16 * k) hover = { st, p };
    }
    if (hover) {
      strokeSpace(hover.st.orbit(), 'rgba(250,204,21,0.45)', 1.2 * k);
      const crew = hover.st.name === 'ISS' ? 'International Space Station \u00B7 crewed' : "China's space station \u00B7 crewed";
      spaceCard(hover.p[0], hover.p[1], k, `SPACE STATION \u00B7 ${hover.st.name.toUpperCase()}`, 'rgba(250,204,21,ALPHA)', satLines(hover.st.info, crew));
      ctx.restore();
      return;
    }
    // A Starlink satellite under the pointer: its whole orbit, and a card.
    if (ptr) {
      const pos = FXI.satPositions();
      let best = -1, bd = 10 * k, bp = null;
      if (pos) for (let i = 0; i < pos.length; i += 3) {
        const p = proj3([pos[i], pos[i + 1], pos[i + 2]]);
        if (!p) continue;
        const d = Math.hypot(ptr.x - p[0], ptr.y - p[1]);
        if (d < bd) { bd = d; best = i / 3; bp = p; }
      }
      S.spaceHit = best >= 0 ? { i: best, p: bp } : null;
      if (best >= 0) {
        strokeSpace(FXI.satOrbit(best), 'rgba(125,211,252,0.5)', 1.1 * k);
        ctx.strokeStyle = 'rgba(186,230,253,0.95)'; ctx.lineWidth = 1.3 * k;
        ctx.beginPath(); ctx.arc(bp[0], bp[1], 6 * k, 0, 2 * Math.PI); ctx.stroke();
        const inf = FXI.satInfo(best, sun);
        spaceCard(bp[0], bp[1], k, 'STARLINK SATELLITE', 'rgba(125,211,252,ALPHA)', satLines(inf, inf.name));
      }
    }
    ctx.restore();
  }

  /** Hovered (mouse or hand cursor) or tapped in the last few seconds. */
  function roomFocus() {
    const q = S.roomPt, t = performance.now();
    if (!q) return false;
    if (S.roomPick && t < S.roomPick) return true;
    const near = (m) => m && t - m.t < 4000 && Math.hypot(m.x - q.x, m.y - q.y) < 20;
    return near(S.mouse) || near(S.handPt);
  }
  /** "Your location", the place and its weather, and the internet provider
   *  this device connects through (from its public IP), in a small card. */
  function roomTag(x, y, k) {
    const room = S.room, w = S.roomWx;
    const place = [room.city, room.region && room.region !== room.city ? room.region : room.country].filter(Boolean).join(', ');
    const font = (wt, px) => `${wt} ${Math.round(px * k)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
    ctx.save();
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.font = font(800, 9.5); const capW = ctx.measureText('YOUR LOCATION').width;
    ctx.font = font(600, 13); const placeW = ctx.measureText(place).width;
    const temp = w ? `${Math.round(w.t)}\u00B0` : '';
    ctx.font = font(700, 13); const tempW = w ? ctx.measureText(temp).width : 0;
    const wxW = w ? 10 * k + 18 * k + 4 * k + tempW : 0;
    const isp = room.org ? `via ${room.org}${room.asn ? ` (AS${room.asn})` : ''}` : '';
    ctx.font = font(500, 11); const ispW = isp ? ctx.measureText(isp).width : 0;
    // With the Satellites layer on: how many Starlink satellites are high enough to serve this spot.
    if (FXI && FXI.skyOn() && (!S.ovh || performance.now() - S.ovh.t > 10000)) S.ovh = { t: performance.now(), n: FXI.overhead(room.lat, room.lon) };
    const ovh = FXI && FXI.skyOn() && S.ovh && S.ovh.n != null ? `${S.ovh.n} Starlink satellites overhead now` : '';
    ctx.font = font(500, 11); const ovhW = ovh ? ctx.measureText(ovh).width + 14 * k : 0;
    const pad = 9 * k, bw = Math.max(capW, placeW + wxW, ispW, ovhW) + pad * 2, bh = ((isp ? 56 : 40) + (ovh ? 16 : 0)) * k, top = y - bh / 2;
    ctx.fillStyle = 'rgba(5,7,13,0.88)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, top, bw, bh, 8 * k); else ctx.rect(x, top, bw, bh);
    ctx.fill();
    ctx.lineWidth = 1 * k; ctx.strokeStyle = 'rgba(52,211,153,0.55)'; ctx.stroke();
    ctx.font = font(800, 9.5); ctx.fillStyle = '#34d399';
    ctx.fillText('YOUR LOCATION', x + pad, top + 12 * k);
    const ly = top + 27 * k;
    ctx.font = font(600, 13); ctx.fillStyle = '#e6edf7';
    ctx.fillText(place, x + pad, ly);
    if (w) {
      const ix = x + pad + placeW + 10 * k + 9 * k;
      drawWx(w.code, w.day, ix, ly, 18 * k);
      ctx.font = font(700, 13); ctx.fillStyle = '#ffffff';
      ctx.fillText(temp, ix + 9 * k + 4 * k, ly);
    }
    if (isp) {
      ctx.font = font(500, 11); ctx.fillStyle = '#94a3b8';
      ctx.fillText(isp, x + pad, top + 44 * k);
    }
    if (ovh) {
      const oy = top + (isp ? 60 : 44) * k;
      ctx.fillStyle = '#7dd3fc'; ctx.beginPath(); ctx.arc(x + pad + 3.5 * k, oy, 2.4 * k, 0, 2 * Math.PI); ctx.fill();
      ctx.font = font(500, 11); ctx.fillStyle = '#bae6fd'; ctx.fillText(ovh, x + pad + 12 * k, oy);
    }
    ctx.restore();
  }

  // ── Place names (the Place names layer): countries, then states and
  // provinces as you zoom in, from Natural Earth's label points and ranks ──
  S.places = { on: false, data: null };
  try { S.places.on = localStorage.getItem('te-places') === '1'; } catch (_) { /* off */ }
  function loadPlaces() {
    if (S.places.data || S.places.loading) return;
    S.places.loading = true;
    fetch('vendor/places.json').then((r) => r.json()).then((d) => {
      // Most important first, so they win when labels collide.
      S.places.data = {
        countries: d.countries.map(([n, lon, lat, r, c]) => ({ n: n.toUpperCase(), lon, lat, r, c })).sort((a, b) => a.r - b.r),
        states: d.states.map(([n, lon, lat, r, c]) => ({ n, lon, lat, r, c })).sort((a, b) => a.r - b.r),
      };
    }).catch((e) => console.warn('[places]', e)).finally(() => { S.places.loading = false; });
  }
  function drawPlaces(k) {
    const P = S.places;
    if (!P.on || !P.data) return;
    // Natural Earth ranks say at which (web map) zoom a name appears; whole globe ~ 2-3.
    const z = 3 + Math.log2(Math.max(0.5, view.zoom)) * 1.3;
    const boxes = [], font = (wt, px) => `${wt} ${Math.round(px * k)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
    let n = 0;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    // Once a country's states are showing, its own name goes (it would sit on top of them).
    const stBias = -0.2, perCountry = new Map();
    for (const pl of P.data.states) if (pl.r <= z + stBias && proj.point(pl.lon, pl.lat)) perCountry.set(pl.c, (perCountry.get(pl.c) || 0) + 1);
    const put = (list, max, style) => {
      ctx.font = style.font;
      for (const pl of list) {
        if (pl.r > z + style.bias || n >= max) continue;
        if (style.country && (perCountry.get(pl.c) || 0) >= 2) continue;
        const p = proj.point(pl.lon, pl.lat);
        if (!p) continue;
        const w = ctx.measureText(pl.n).width + style.spacing * pl.n.length, h = style.h;
        const b = { x0: p[0] - w / 2 - 3, x1: p[0] + w / 2 + 3, y0: p[1] - h / 2, y1: p[1] + h / 2 };
        if (boxes.some((q) => b.x0 < q.x1 && b.x1 > q.x0 && b.y0 < q.y1 && b.y1 > q.y0)) continue;
        boxes.push(b); n++;
        ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(4,8,16,0.75)'; ctx.strokeText(pl.n, p[0], p[1]);
        ctx.fillStyle = style.color; ctx.fillText(pl.n, p[0], p[1]);
      }
    };
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(1.2 * k).toFixed(1)}px`;
    put(P.data.countries, 70, { font: font(700, 10), h: 13 * k, color: 'rgba(226,232,240,0.78)', spacing: 0, bias: 0, country: true });
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    put(P.data.states, 130, { font: font(500, 9.5), h: 12 * k, color: 'rgba(148,163,184,0.85)', spacing: 0, bias: stBias });
    ctx.restore();
  }
  const placesBtn = document.getElementById('placesBtn');
  function showPlacesBtn() {
    if (!placesBtn) return;
    placesBtn.setAttribute('aria-pressed', String(S.places.on));
    placesBtn.querySelector('span').textContent = S.places.on ? 'Place names: on' : 'Place names: off';
  }
  if (placesBtn) {
    showPlacesBtn();
    if (S.places.on) loadPlaces();
    placesBtn.addEventListener('click', (e) => {
      e.stopPropagation(); userInput(); sfx('tap');
      S.places.on = !S.places.on;
      try { localStorage.setItem('te-places', S.places.on ? '1' : '0'); } catch (_) { /* private mode */ }
      if (S.places.on) loadPlaces();
      showPlacesBtn();
    });
  }

  // ── US power outages on the globe (merged from a contributor's version) ──
  // Amber bolt badges (not circles, not a heatmap) so power never blends into
  // the internet dots or the radar. Only drawn while the Power toggle is on.
  const LAYER_NEAR = 0.9;   // degrees: same-area weather / power / internet
  function nearestPower(lon, lat) {
    if (!S.power || !S.power.on || !S.power.markers) return null;
    let best = null, bd = LAYER_NEAR;
    for (const a of S.power.markers) {
      const d = Math.hypot(a.lon - lon, a.lat - lat);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
  function nearestInternet(lon, lat) {
    let best = null, bd = LAYER_NEAR;
    for (const o of S.drawOrder) {
      if (!outageVisible(o)) continue;
      for (const loc of locsOf(o)) {
        const d = Math.hypot(loc.lon - lon, loc.lat - lat);
        if (d < bd) { bd = d; best = o; }
      }
    }
    return best;
  }

  function drawPower(now, k) {
    const pwr = S.power;
    if (!pwr || !pwr.on || !pwr.markers) return;
    const sel = S.pwrSel;
    const pwrN = (n) => n >= 10000
      ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k'
      : Math.round(n).toLocaleString('en-US');
    // An amber badge with a lightning bolt - unmistakably power, and a shape
    // no other layer uses - sized by customers out (rose for the largest).
    // Zoomed out, the smaller outages are plain amber dots so the US doesn't
    // turn into a field of icons. A ring in the internet outage's colour marks
    // power out near one.
    const rank = new Map(pwr.markers.map((a, i) => [a.fips, i]));
    const wide = view.zoom < 2;
    const marks = pwr.markers.slice().sort((a, b) => a.out - b.out);
    // Kept a little small so power never shouts over the internet outages;
    // the one pointed at or selected comes up to full size.
    const tP = performance.now();
    const ptrP = [S.mouse, S.handPt].find((m) => m && tP - m.t < 4000);
    for (const a of marks) {
      const p = proj.point(a.lon, a.lat);
      if (!p) continue;
      const isSel = sel && sel.fips === a.fips;
      const near = ptrP && Math.hypot(ptrP.x - p[0], ptrP.y - p[1]) < 16;
      const sz = isSel || near ? 1 : 0.75;   // a little smaller unless pointed at or selected
      const net = nearestInternet(a.lon, a.lat);
      const big = a.out >= 2000 || a.pct >= 5;
      const fill = isSel ? '#fde68a' : big ? '#fb7185' : '#fbbf24';
      if (wide && !isSel && !net && rank.get(a.fips) >= 15) {
        ctx.beginPath(); ctx.arc(p[0], p[1], 2.8 * k * sz, 0, 2 * Math.PI);
        ctx.fillStyle = fill; ctx.fill();
        ctx.lineWidth = 1.2 * k; ctx.strokeStyle = 'rgba(5,7,13,0.85)'; ctx.stroke();
        S.hits.push({ x: p[0], y: p[1], r: 14, pwr: a });
        continue;
      }
      const r = Math.max(6 * k, Math.min(12.5 * k, (5 + Math.sqrt(a.out) * 0.11) * k)) * (isSel ? 1.3 : 1) * sz;
      if (isSel || net || a.out >= 800) {
        const period = isSel ? 1400 : 2800;
        const t = ((((now + (a.lon * 37 | 0)) % period) + period) % period) / period;
        ctx.strokeStyle = `rgba(251,191,36,${((1 - t) * (isSel ? 0.85 : net ? 0.55 : 0.35)).toFixed(3)})`;
        ctx.lineWidth = 1.6 * k;
        ctx.beginPath(); ctx.arc(p[0], p[1], r * 1.25 + t * 14 * k, 0, 2 * Math.PI); ctx.stroke();
      }
      ctx.save();
      ctx.translate(p[0], p[1]);
      // Badge.
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 2 * Math.PI);
      ctx.fillStyle = fill; ctx.fill();
      ctx.lineWidth = 1.6 * k; ctx.strokeStyle = 'rgba(5,7,13,0.9)'; ctx.stroke();
      if (net) {
        ctx.beginPath(); ctx.arc(0, 0, r + 2.4 * k, 0, 2 * Math.PI);
        ctx.lineWidth = 1.8 * k; ctx.strokeStyle = net.kind === 'network' ? '#f15e22' : '#16bdeb'; ctx.stroke();
      }
      // Bolt (the toolbar icon's shape, centred and scaled to the badge).
      const b = (r * 1.45) / 24;
      ctx.beginPath();
      ctx.moveTo(1 * b, -10 * b); ctx.lineTo(-8 * b, 2 * b); ctx.lineTo(-1 * b, 2 * b); ctx.lineTo(-2 * b, 10 * b);
      ctx.lineTo(7 * b, -2 * b); ctx.lineTo(0, -2 * b); ctx.closePath();
      ctx.fillStyle = '#1c1305'; ctx.fill();
      ctx.restore();
      S.hits.push({ x: p[0], y: p[1], r: Math.max(20, r * 2), pwr: a });
    }
    const placed = [];
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    // Labels only for the county being pointed at (mouse or hand cursor) or tapped.
    const t = performance.now();
    const ptr = [S.mouse, S.handPt].find((m) => m && t - m.t < 4000);
    let hov = null, hd = Infinity;
    if (ptr) for (const h of S.hits) {
      if (!h.pwr) continue;
      const d = Math.hypot(h.x - ptr.x, h.y - ptr.y);
      if (d < Math.max(12, h.r * 0.6) && d < hd) { hd = d; hov = h.pwr; }
    }
    const labelSet = pwr.markers.filter((a) => (sel && a.fips === sel.fips) || (hov && a.fips === hov.fips));
    for (const a of labelSet) {
      const p = proj.point(a.lon, a.lat);
      if (!p) continue;
      const isSel = sel && sel.fips === a.fips;
      const title = a.name + ', ' + a.state;
      const count = pwrN(a.out) + ' without power';
      ctx.font = `${isSel ? 700 : 600} ${Math.round((isSel ? 12 : 10.5) * k)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
      const tw = Math.max(ctx.measureText(title).width, ctx.measureText(count).width);
      const x = p[0] + 12 * k, y = p[1];
      const h = 26 * k, w = tw + 12 * k;
      if (!isSel && placed.some((q) => Math.abs(q.y - y) < 20 * k && x < q.x + q.w && x + w > q.x)) continue;
      placed.push({ x, y, w });
      ctx.fillStyle = isSel ? 'rgba(5,7,13,0.9)' : 'rgba(5,7,13,0.72)';
      ctx.fillRect(x - 5 * k, y - h / 2, w, h);
      ctx.fillStyle = '#fde68a';
      ctx.fillText(title, x, y - 5.5 * k);
      ctx.fillStyle = '#e6edf7';
      ctx.font = `500 ${Math.round(10 * k)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
      ctx.fillText(count, x, y + 6.5 * k);
    }
    ctx.textAlign = 'start';
  }

  function drawOutages(now, R) {
    S.hits = [];
    // Weather label boxes: this frame's become the next frame's hover test.
    S.wxBoxes = S.wxBoxesNext || new Map(); S.wxBoxesNext = new Map();
    S.wxOffer = S.wxOfferNext || null; S.wxOfferNext = null; S.wxTaps = [];
    drawPath(now, R);
    const k = Math.max(0.7, Math.min(1.6, R / 430));
    const sel = S.selected;

    // Selected outage: great-circle links from its biggest location to the rest.
    const selLocs = sel ? locsOf(sel) : [];
    if (sel && selLocs.length > 1) {
      const hub = selLocs.reduce((a, b) => (b.n > a.n ? b : a));
      ctx.save();
      ctx.setLineDash([6 * k, 9 * k]);
      ctx.lineDashOffset = -(now / 40) % 1000;
      ctx.lineCap = 'round';
      for (const [w, a] of [[5, 0.25], [1.6, 0.95]]) {
        ctx.beginPath();
        for (const loc of selLocs) {
          if (loc !== hub) proj.arc([hub.lon, hub.lat], [loc.lon, loc.lat]);
        }
        ctx.strokeStyle = `rgba(${RGB[sel.kind]},${a})`; ctx.lineWidth = w * k; ctx.stroke();
      }
      ctx.restore();
    }

    // Older first, so the freshest outages paint on top (order fixed at ingest).
    for (const o of S.drawOrder) {
      if (!outageVisible(o)) continue;
      const isSel = o === sel;
      // Scrubbing the timeline: only outages that started near that time stay lit.
      const dim = S.timeFocus != null
        ? (Math.abs(o.start - S.timeFocus) <= scrubWin() ? 1 : 0.15)
        : (sel && !isSel ? 0.35 : 1);
      const a = (o.active ? 1 : Math.max(0.35, 1 - o.ageMin / (24 * 60))) * dim;
      const sprite = getGlow(o.kind);
      for (const loc of locsOf(o)) {
        const p = proj.point(loc.lon, loc.lat, loc.v);
        if (!p) continue;
        const r = (3.2 + Math.sqrt(loc.n) * 1.6) * k * (isSel ? 1.35 : 1);

        // Pulse rings on active and selected outages.
        if (o.active || isSel) {
          const period = isSel ? 1600 : 2400;
          ctx.lineWidth = 2 * k;
          for (let i = 0; i < 2; i++) {
            // Positive modulo: a negative longitude offset must not give a negative radius.
            const t = ((((now + i * period / 2 + (loc.lon * 37 | 0)) % period) + period) % period) / period;
            ctx.strokeStyle = `rgba(${RGB[o.kind]},${((1 - t) * 0.7 * dim).toFixed(3)})`;
            ctx.beginPath(); ctx.arc(p[0], p[1], r + t * 26 * k, 0, 2 * Math.PI); ctx.stroke();
          }
        }
        // Glow + core + highlight: one stamp.
        ctx.globalAlpha = a;
        ctx.drawImage(sprite, p[0] - r * 3, p[1] - r * 3, r * 6, r * 6);
        ctx.globalAlpha = 1;
        // Power out nearby (power layer on): a small amber bolt badge on the dot.
        if (nearestPower(loc.lon, loc.lat)) {
          ctx.save();
          const br = 4.2 * k;
          ctx.translate(p[0] + r * 0.9 + br * 0.4, p[1] - r * 0.9 - br * 0.4);
          ctx.beginPath(); ctx.arc(0, 0, br, 0, 2 * Math.PI);
          ctx.fillStyle = '#fbbf24'; ctx.fill();
          ctx.lineWidth = 1.1 * k; ctx.strokeStyle = 'rgba(5,7,13,0.9)'; ctx.stroke();
          const b = (br * 1.45) / 24;
          ctx.beginPath();
          ctx.moveTo(1 * b, -10 * b); ctx.lineTo(-8 * b, 2 * b); ctx.lineTo(-1 * b, 2 * b); ctx.lineTo(-2 * b, 10 * b);
          ctx.lineTo(7 * b, -2 * b); ctx.lineTo(0, -2 * b); ctx.closePath();
          ctx.fillStyle = '#1c1305'; ctx.fill();
          ctx.restore();
        }

        S.hits.push({ x: p[0], y: p[1], r: Math.max(22, r * 2), o });
      }
    }

    // City labels for the selected outage.
    const labelled = new Set();
    if (sel) {
      ctx.font = `600 ${Math.round(13 * k)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
      ctx.textBaseline = 'middle';
      const placed = [];
      for (const loc of weightOf(sel)) {
        const p = proj.point(loc.lon, loc.lat, loc.v);
        if (!p) continue;
        const label = loc.label;
        const x = p[0] + 14 * k, y = p[1];
        const tw = loc.tw || (loc.tw = ctx.measureText(label).width / k);
        // Weather only for the location being looked at (hovered or tapped in
        // the card, or under the mouse on the globe): keeps the map clean.
        const wxv = wx.get(wxKey(loc)), hasWx = wxv && wxv !== 'pending' && wxFocus(loc, p);
        const temp = hasWx ? `${Math.round(wxv.t)}\u00B0` : '';
        const tempW = hasWx ? ctx.measureText(temp).width : 0;
        const extra = hasWx ? 8 * k + 16 * k + 4 * k + tempW : 0;   // gap, icon, gap, temperature
        const w = tw * k + extra;
        if (placed.some((q) => Math.abs(q.y - y) < 18 * k && x < q.x + q.w && x + w > q.x)) continue;
        placed.push({ x, y, w });
        labelled.add(loc);
        ctx.fillStyle = 'rgba(5,7,13,0.75)';
        ctx.fillRect(x - 5 * k, y - 11 * k, w + 10 * k, 22 * k);
        ctx.fillStyle = '#e6edf7';
        ctx.fillText(label, x, y + 0.5);
        if (hasWx) {
          const ix = x + tw * k + 8 * k + 8 * k;
          drawWx(wxv.code, wxv.day, ix, y, 16 * k);
          ctx.fillStyle = '#e6edf7';
          ctx.fillText(temp, ix + 8 * k + 4 * k, y + 0.5);
          // The label (city name or weather) leads to that place's forecast
          // card: hovered, it offers "Show forecast" just below; a tap on
          // either opens it.
          const wbox = { x0: x - 5 * k, y0: y - 11 * k, x1: x + w + 5 * k, y1: y + 11 * k };   // the whole label: name and weather
          // A small pill, sized to its words, tucked just under the label. It
          // doesn't grow with the zoom the way labels do (kp is capped).
          const kp = Math.min(k, 1.05);
          ctx.save(); ctx.font = `700 ${Math.round(9.5 * kp)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
          const pillW = ctx.measureText('Show forecast \u203A').width + 12 * kp; ctx.restore();
          const pill = { x0: x + w + 5 * k - pillW, y0: y + 12 * k, x1: x + w + 5 * k, y1: y + 12 * k + 15 * kp };
          const offer = pointerIn(wbox) || pointerIn(pill) || (S.wxOffer === wxKey(loc) && pointerIn({ ...pill, y0: wbox.y0 }));
          S.wxBoxesNext.set(wxKey(loc), { x0: x - 5 * k, y0: y - 11 * k, x1: offer ? Math.max(x + w + 5 * k, pill.x1) : x + w + 5 * k, y1: offer ? pill.y1 : y + 11 * k });
          S.wxTaps.push({ box: wbox, loc }); if (offer) S.wxTaps.push({ box: pill, loc });
          if (offer) {
            S.wxOfferNext = wxKey(loc);
            ctx.save();
            ctx.fillStyle = 'rgba(22,189,235,0.92)';
            ctx.beginPath();
            const r = 7.5 * kp;
            if (ctx.roundRect) ctx.roundRect(pill.x0, pill.y0, pill.x1 - pill.x0, pill.y1 - pill.y0, r); else ctx.rect(pill.x0, pill.y0, pill.x1 - pill.x0, pill.y1 - pill.y0);
            ctx.fill();
            ctx.fillStyle = '#04121a';
            ctx.font = `700 ${Math.round(9.5 * kp)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
            ctx.fillText('Show forecast \u203A', pill.x0 + 6 * kp, (pill.y0 + pill.y1) / 2 + 0.5);
            ctx.restore();
          }
        }
      }
    }

    // A location hovered or picked in the card: a bright target ring on its
    // point, and its name, even where labels were thinned out.
    const hi = sel && (S.locHover || S.locPick);
    if (hi && locsOf(sel).includes(hi)) {
      const p = proj.point(hi.lon, hi.lat, hi.v);
      if (p) {
        const r = 13 * k, t = (now % 1200) / 1200;
        ctx.lineWidth = 2.5 * k;
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 2 * Math.PI); ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,255,${((1 - t) * 0.65).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(p[0], p[1], r + t * 24 * k, 0, 2 * Math.PI); ctx.stroke();
        if (!labelled.has(hi)) {   // (its name may already be on the map)
          ctx.font = `700 ${Math.round(14 * k)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
          ctx.textBaseline = 'middle';
          const label = hi.label || hi.name, w = ctx.measureText(label).width, x = p[0] + r + 8 * k, y = p[1] - r - 6 * k;
          ctx.fillStyle = 'rgba(5,7,13,0.88)';
          ctx.fillRect(x - 6 * k, y - 12 * k, w + 12 * k, 24 * k);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(label, x, y + 0.5);
        }
      }
    }
    drawPower(now, k);
  }

  // ── Perf overlay (?perf=1) ───────────────────────────────────────────────
  const PERF = qs.get('perf') === '1';
  const perfAcc = {}; let perfT = 0, perfEl = null, perfFrames = 0, perfLast = 0;
  function perfMark(name) {
    if (!PERF) return;
    const t = performance.now();
    perfAcc[name] = (perfAcc[name] || 0) + (t - perfT);
    perfT = t;
  }
  function perfFrame(t, workMs) {
    if (!PERF) return;
    perfFrames++;
    perfAcc.total = (perfAcc.total || 0) + workMs;
    if (t - perfLast < 1000) return;
    if (!perfEl) {
      perfEl = document.createElement('pre');
      perfEl.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);margin:0;padding:6px 10px;'
        + 'background:rgba(0,0,0,.75);color:#9fe;font:12px/1.35 ui-monospace,Menlo,monospace;border-radius:8px;z-index:99;pointer-events:none';
      document.body.appendChild(perfEl);
    }
    const n = perfFrames, f = (k) => ((perfAcc[k] || 0) / n).toFixed(1);
    const G = window.Glass;
    perfEl.textContent = `${Math.round((n * 1000) / (t - perfLast))} fps (cap ${window.Glass && window.Glass.on ? '30 cam' : frameCap}) | ${glr ? 'webgl' : '2d' + (S.glOff ? ' [gl off: ' + S.glOff + ']' : '')} `
      + `scale ${S.scale.toFixed(2)} (${canvas.width}x${canvas.height}) rescales ${S.rescales} | work ${f('total')}ms: `
      + (glr ? `gl ${f('gl')} markers ${f('markers')}` : `sky ${f('sky')} sphere ${f('sphere')} land ${f('land')} night ${f('night')} markers ${f('markers')}`)
      + (glr ? `\ngpu: ${glr.info.renderer || '?'} | tex ${S.texW || '-'} / max ${glr.info.maxTex} | lines ${S.segments || '-'} | lod ${glr.info.lod} aniso ${glr.info.aniso}` : '')
      + (G && G.on ? `\nglass ${G.stats.where} ${G.stats.hz}Hz detect ${G.stats.ms.toFixed(1)}ms z ${G.pose.z.toFixed(2)} swipe:${G.stats.swipe || '-'}` : '');
    for (const key in perfAcc) perfAcc[key] = 0;
    perfFrames = 0; perfLast = t;
  }

  // ── Motion: idle spin, inertia, flights, tour ────────────────────────────
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  /** Spin a whole number of turns and land on the same spot. Ease-out quartic:
   *  most of the distance goes in the first second, then a long coast - reads
   *  as a flick with real inertia. Lat and zoom are left alone. */
  const SPIN_MS = 4200;
  function spinTurns(turns) {
    const interrupted = !!S.flight;
    S.flight = null; S.vel.lon = S.vel.lat = 0;
    S.spin = { from: view.lon, total: turns * 360, t0: performance.now(), dur: SPIN_MS, interrupted };
  }

  /** Where the camera should sit to frame an outage's locations. */
  function framing(o) {
    const pts = locsOf(o).map((l) => [l.lon, l.lat]);
    const centre = pts.length > 1 ? d3.geoCentroid({ type: 'MultiPoint', coordinates: pts }) : pts[0];
    const spread = Math.max(0, ...pts.map((p) => d3.geoDistance(p, centre)));
    const zoom = Math.max(DEFAULT_ZOOM, Math.min(2.6, 1.05 / (spread + 0.32)));
    return { lon: centre[0], lat: clampLat(centre[1] - 6 / zoom), zoom };   // sit it a touch above centre
  }

  function flyTo(o, durMs = 2200) {
    const fr = framing(o), zoom = fr.zoom;
    const from = [view.lon, view.lat];
    const to = [fr.lon, fr.lat];
    const hop = d3.geoDistance(from, to);
    S.flight = {
      interp: d3.geoInterpolate(from, to), z0: view.zoom, z1: zoom,
      // Long hops pull back mid-flight, like a camera rising before it travels.
      lift: Math.min(0.45, hop / Math.PI * 0.7), t0: performance.now(), dur: durMs,
    };
    S.vel.lon = S.vel.lat = 0;
  }

  // Lazy follow while scrubbing the timeline: a soft, critically damped
  // spring toward the nearest outage. It starts from rest (very slow), keeps
  // its velocity when the target changes (no jolt), and eases in on arrival.
  const FOLLOW_HZ = 0.22;
  function stepFollow(dt) {
    const f = S.follow, sec = Math.min(0.05, dt / 1000), w = 2 * Math.PI * FOLLOW_HZ;
    const dLon = wrapLon(f.lon - view.lon), dLat = f.lat - view.lat, dZ = f.zoom - view.zoom;   // shortest way round
    f.vlon += (w * w * dLon - 2 * w * f.vlon) * sec;
    f.vlat += (w * w * dLat - 2 * w * f.vlat) * sec;
    f.vz += (w * w * dZ - 2 * w * f.vz) * sec;
    view.lon = wrapLon(view.lon + f.vlon * sec);
    view.lat = clampLat(view.lat + f.vlat * sec);
    view.zoom = clampZoom(view.zoom + f.vz * sec);
  }

  // Globe physics: the globe always carries its own velocity (S.vel, deg/ms).
  // It spins freely about its axis (long coast, a little constant friction so
  // it settles), while tilt (lat) is stiff and settles quickly - like a desk
  // globe on its stand.
  const SPIN_TAU_MS = 2600, SPIN_FRICTION = 0.000012, TILT_TAU_MS = 350, MAX_SPIN = 0.72;   // deg/ms
  function coast(dt) {
    const v = S.vel;
    view.lon = wrapLon(view.lon + v.lon * dt);
    const lat = view.lat + v.lat * dt;
    view.lat = clampLat(lat);
    if (lat !== view.lat) v.lat = 0;
    const sp = Math.abs(v.lon) * Math.exp(-dt / SPIN_TAU_MS) - SPIN_FRICTION * dt;
    v.lon = sp > 0 ? Math.sign(v.lon) * sp : 0;
    v.lat *= Math.exp(-dt / TILT_TAU_MS);
  }
  /** On letting go: a globe that was barely moving stays put - a slow drift
   *  at release is almost always the hand settling, not a flick. Speed is
   *  judged on screen (px/ms) so it means the same at any zoom: below
   *  FLING_MIN it stops, up to twice that it eases in, above it flies freely.
   *  ?flingmin= tunes it (px per second, default 250). */
  const FLING_MIN = num('flingmin', 250) / 1000;
  function releaseFling() {
    const degPerPx = 180 / (Math.PI * layout().base * view.zoom);
    const sp = Math.hypot(S.vel.lon, S.vel.lat) / degPerPx;   // px per ms
    const k = sp <= FLING_MIN ? 0 : sp >= 2 * FLING_MIN ? 1 : (sp - FLING_MIN) / FLING_MIN;
    S.vel.lon *= k; S.vel.lat *= k;
    capSpin();
  }
  function capSpin() {
    const v = S.vel;
    v.lon = Math.max(-MAX_SPIN, Math.min(MAX_SPIN, v.lon));
    v.lat = Math.max(-MAX_SPIN / 2, Math.min(MAX_SPIN / 2, v.lat));
  }

  // Fist grab: the hand holds the globe through a stiff, critically damped
  // spring toward where the hand is now (its last sample, carried forward at
  // its own speed - hand results only arrive ~6-15 times a second). The globe
  // keeps its momentum the whole time: grabbing a spinning globe catches it,
  // and letting go (or the fist dropping out) leaves it spinning at whatever
  // speed it had.
  // GRAB_LEAD_MS: aim slightly ahead along the hand's motion, making up part
  // of the hand model's own delay (~150 ms on the Desk Pro).
  const GRAB_HZ = num('grabhz', 4), GRAB_LEAD_MS = num('grablead', 50);
  const grabLate = (g) => g.every * 1.25 + 40;
  function stepGrab(now, dt) {
    const g = S.grab, v = S.vel;
    const since = now - g.t;
    if (since > grabLate(g)) { coast(dt); return; }   // a fist sample is late (hand opening / lost): it's free
    const k = since + GRAB_LEAD_MS;   // carry the hand on at its own speed (plus a little lead) until the sample counts as late
    const w = 2 * Math.PI * GRAB_HZ / 1000;
    const eLon = wrapLon(g.lon + g.vlon * k - view.lon), eLat = clampLat(g.lat + g.vlat * k) - view.lat;
    v.lon += (w * w * eLon + 2 * w * (g.vlon - v.lon)) * dt;
    v.lat += (w * w * eLat + 2 * w * (g.vlat - v.lat)) * dt;
    capSpin();
    view.lon = wrapLon(view.lon + v.lon * dt);
    view.lat = clampLat(view.lat + v.lat * dt);
  }

  /** A holiday moment at the North Pole (the New Year's ball, js/newyear.js):
   *  the tour waits while the view pulls back until the top of the pole fits
   *  under the banner, then goes back to its outage. Never while someone is
   *  using the globe, and touching it ends it. */
  const SHOT_IDLE_MS = 20000, SHOT_ZOOM_MIN = 0.45;
  function stepShot(now) {
    const want = cam && window.Holiday && window.Holiday.on ? window.Holiday.shot() : null;
    if (!want && !S.shot) return;
    const free = !(S.dragging || S.grab || S.spin || S.guideOpen || S.pathOpen) && (S.touring || now - S.lastInput > SHOT_IDLE_MS);
    if (want && free) {
      if (!S.shot || S.shot.key !== want.key || (S.flight && S.flight !== S.shot.flight)) {
        const L = layoutCache || (layoutCache = measureLayout()), dy = S.h * 0.07, f = want.lat * RAD;
        let zoom = DEFAULT_ZOOM;
        for (; zoom > SHOT_ZOOM_MIN; zoom -= 0.01) {
          const c = makeCamera({ cx: L.cx, cy: L.cy + dy }, L.base * zoom, want.lon, want.lat, { x: 0, y: 0 });
          if (c.C[1] - c.Rw * want.top * Math.cos(f) * c.D / (c.C[2] - c.Rw * want.top * Math.sin(f) + c.D) >= want.y) break;
        }
        S.flight = { interp: d3.geoInterpolate([view.lon, view.lat], [want.lon, want.lat]), z0: view.zoom, z1: zoom, lift: 0, t0: now, dur: 2800 };
        S.vel.lon = S.vel.lat = 0;
        S.shot = { key: want.key, flight: S.flight, dy };
      }
      S.tourT0 = now;
    } else {
      S.shot = null;
      if (!free) return;
      if (S.selected) flyTo(S.selected, 2600); else zoomTo(DEFAULT_ZOOM);
    }
  }

  function step(now, dt) {
    if (S.follow && S.follow.lon != null) { stepFollow(dt); return; }
    if (S.grabTarget) view.zoom += (S.grabTarget - view.zoom) * (1 - Math.pow(0.8, dt / 16));
    if (S.grab) { for (let left = Math.min(dt, 100); left > 0; left -= 16) stepGrab(now, Math.min(16, left)); }
    stepShot(now);
    if (S.spin) {
      const sp = S.spin, t = Math.min(1, (now - sp.t0) / sp.dur);
      view.lon = wrapLon(sp.from + sp.total * (1 - Math.pow(1 - t, 4)));
      if (t >= 1) {
        view.lon = sp.from;
        S.spin = null;
        if (S.touring) S.tourT0 = now;   // the tour waited; give this outage its full dwell
        if (S.selected && sp.interrupted) flyTo(S.selected, 1400);   // finish the flight the spin cut short
      }
    } else if (S.flight) {
      const f = S.flight;
      const t = Math.min(1, (now - f.t0) / f.dur), e = ease(t);
      const c = f.interp(e);
      view.lon = c[0]; view.lat = c[1];
      view.zoom = (f.z0 + (f.z1 - f.z0) * e) * (1 - f.lift * Math.sin(Math.PI * e));
      if (t >= 1) S.flight = null;
    } else if (!S.dragging) {
      // Inertia after a flick, then a slow idle spin.
      if (Math.abs(S.vel.lon) > 0.0005 || Math.abs(S.vel.lat) > 0.0005) {
        coast(Math.min(dt, 100));
      } else if (!S.selected && !S.shot && now - S.lastInput > SPIN_RESUME_MS) {
        // With a path trace open, the globe drifts a third slower.
        view.lon = wrapLon(view.lon + (CFG.spinDegPerS * (S.pathOpen ? 2 / 3 : 1) * dt) / 1000);
        view.lat += (18 - view.lat) * 0.0006 * dt / 16;      // drift back to a pleasant tilt
        view.zoom += (DEFAULT_ZOOM - view.zoom) * 0.002 * dt / 16;
      }
    }

    // Tour: start when idle, advance on a timer.
    const tourOff = CFG.tour === '0' && !CFG.signage;
    if (!S.touring && !tourOff && !S.guideOpen && !S.pathOpen && S.outages.length && now - S.lastInput > CFG.idleMs) setTour(true);
    if (S.touring && !S.spin) {
      const frac = (now - S.tourT0) / CFG.dwellMs;
      el.cardProgress.style.transform = floatProgress.style.transform = `scaleX(${Math.min(1, frac).toFixed(4)})`;
      // The overview and insights get to finish (up to a minute past the dwell).
      const hold = overviewBusy() && now - S.tourT0 < CFG.dwellMs + 60000;
      if (frac >= 1 && !hold) nextTour();
    }
  }

  function tourList() {
    // Active first, then most recent; cap it so the loop stays about "now".
    return S.outages.filter(outageVisible)
      .slice().sort((a, b) => (b.active - a.active) || (b.start - a.start)).slice(0, 18);
  }

  function nextTour() {
    // After the overview, the tour visits what the analyst found (js/insights.js),
    // one finding per stop, before carrying on silently.
    if (S.insightQ && S.insightQ.length && window.Tts && window.Tts.enabled && !overviewBusy()) {
      const f = S.insightQ.shift();
      if (f.weather || f.more) {
        // No one outage to show for these: carry on the tour, and say it.
        const w = f.weather ? weatherSpeech() : moreSpeech();
        const list = tourList();
        if (list.length) { S.tourIdx = (S.tourIdx + 1) % list.length; select(list[S.tourIdx], { fromTour: true }); }
        if (w) speakProtected(w.text || '', w.clips);
        return;
      }
      select(f.focus, { fromTour: true });
      speakInsight(f, S.insightN++ === 0);
      return;
    }
    const list = tourList();
    if (!list.length) return;
    S.tourIdx = (S.tourIdx + 1) % list.length;
    if (S.tourIdx === 0 && performance.now() - (S.overviewT || -Infinity) > 10 * 60000) speakOverview();
    select(list[S.tourIdx], { fromTour: true });
  }

  function setTour(on) {
    S.touring = on;
    el.tourBtn.setAttribute('aria-pressed', String(on));
    el.tourBtn.querySelector('span').textContent = on ? 'Touring' : 'Tour';
    el.tourBtn.querySelector('path').setAttribute('d', on ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z');
    el.cardProgress.style.transform = 'scaleX(0)';
    if (on) { S.tourIdx = -1; S.overviewT = -Infinity; S.insightQ = []; nextTour(); }
  }

  function userInput() {
    S.lastInput = performance.now();
    if (S.touring && !CFG.signage) setTour(false);
  }

  // ── Selection + UI ───────────────────────────────────────────────────────
  const fmtAgo = (min) => (min < 1 ? 'now' : min < 60 ? `${Math.round(min)}m ago`
    : `${Math.floor(min / 60)}h ${Math.round(min % 60)}m ago`);
  const fmtDur = (s) => (s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)}m`
    : `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m`);
  const fmtTime = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  /** How long ago an outage ended: "40m ago", "3h ago". */
  const clearedAgo = (o) => {
    const m = Math.max(0, (Date.now() - (o.start + (o.durationS || 0) * 1000)) / 60000);   // same clock as the list
    return m < 1 ? 'just now' : m < 60 ? `${Math.round(m)}m ago` : `${Math.round(m / 60)}h ago`;
  };

  // ── Spoken summaries (js/tts.js; words from js/narrate.js) ───────────────
  // The narrator is shared with the GitHub Action, which renders the same
  // lines to audio for devices too slow to make speech (see speakClips).
  const PH = window.PHRASES || {};
  const N = window.Narrate ? window.Narrate.create({ PH, Insights: window.Insights }) : null;
  const sayAs = (text) => (window.Narrate ? window.Narrate.sayAs(text) : text);
  const say = (pool, v) => (N ? N.say(pool, v) : '');
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const NUMW = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const numW = (n) => (n >= 0 && n < NUMW.length ? NUMW[n] : String(n));
  // The overall synopsis (and the analyst's findings) always get to finish:
  // while they're being said, other lines are skipped and nothing stops them -
  // except turning speech off.
  let overviewOn = false;
  const overviewBusy = () => overviewOn && window.Tts && window.Tts.busy;
  const cloudMode = () => window.Tts && window.Tts.mode === 'cloud';
  /** Say a line: live text, or (cloud mode) the pre-rendered clips for it. */
  const tts = (text, clips) => {
    if (!(window.Tts && window.Tts.enabled) || overviewBusy()) return;
    overviewOn = false;
    if (cloudMode()) { if (clips && clips.length) window.Tts.playClips(clips); }
    else if (text) window.Tts.speak(sayAs(text));
  };
  const ttsStop = () => { if (window.Tts && !overviewBusy()) window.Tts.stop(); };

  /** This room's probe for the service an outage belongs to, if it has one. */
  function roomProbeFor(o) {
    const probes = (window.RoomNet && window.RoomNet.probes) || [];
    for (const term of CFG.watch) {
      if (!watchMatches(term).hits.includes(o)) continue;
      const p = probeFor(term, probes);
      return p && p.status !== 'pending' ? p : null;
    }
    return null;
  }
  const roomStatus = (p) => (!p ? null : p.status === 'down' ? 'down' : p.status === 'slow' || p.status === 'warn' ? 'slow' : 'fine');
  const roomProbes = () => ((window.RoomNet && window.RoomNet.probes) || []).map((p) => ({ name: probeLabel(p), status: p.status }));
  /** The overview's room line: live text, or the matching pre-rendered clip. */
  function overviewRoom() {
    if (!cloudMode()) return { text: N.overviewRoom(roomProbes()) };
    const seen = roomProbes().filter((p) => p.status !== 'pending');
    if (!seen.length) return { clip: null };
    const bad = seen.find((p) => ['down', 'slow', 'warn'].includes(p.status));
    return { clip: speechClip(bad ? ['room', bad.status === 'down' ? 'overviewDown' : 'overviewSlow', bad.name] : ['room', 'overviewFine']) };
  }

  /** Say this and let it finish (see overviewBusy). */
  function speakProtected(text, clips) {
    if (overviewBusy()) return;
    tts(text, clips);
    overviewOn = true;
  }
  function speakOverview() {
    if (!(window.Tts && window.Tts.enabled) || !S.outages.length || !N) return;
    if (overviewBusy()) return;
    S.overviewT = performance.now();
    // Short first: the internet's overall health, the service that stands
    // out, and the weather in a line. Then more detail, one tour stop at a
    // time: the rest of the day (and this room), the analyst's findings (up
    // to five), and the full local forecast to finish.
    if (cloudMode()) speakProtected('', [speechClip(['overview']), speechClip(['weatherHead'])]);
    else speakProtected([N.overviewCore(S.outages, dataNow()), S.wxBrief ? N.weatherHead(S.wxBrief, S.room && S.room.city) : ''].filter(Boolean).join(' '));
    S.insightQ = [{ more: true }, ...findInsights().slice(0, 5)];
    if (weatherSpeech()) S.insightQ.push({ weather: true });
    S.insightN = 0;
  }

  /** With the power layer on: a sentence on US power outages (live speech). */
  function powerLine() {
    const pw = S.power;
    if (!pw || !pw.on || !pw.national || !pw.national.customers || pw.stale) return '';
    const top = (pw.areas || [])[0];
    const n = pw.national.customers, round = n >= 10000 ? Math.round(n / 1000) * 1000 : Math.round(n / 100) * 100;
    const states = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', DC: 'D.C.', PR: 'Puerto Rico' };
    return `On the power grid, about ${round.toLocaleString('en-US')} customers are without power across the US`
      + (top ? `, the most in ${top.name} County, ${states[top.state] || top.state}.` : '.');
  }
  /** The recap's second level: the rest of the day, then this room's line. */
  function moreSpeech() {
    if (!N) return null;
    const room = overviewRoom();
    if (cloudMode()) { const clips = [speechClip(['overviewMore']), room.clip].filter(Boolean); return clips.length ? { clips } : null; }
    const text = [N.overviewMore(S.outages, dataNow()), room.text, powerLine()].filter(Boolean).join(' ');
    return text ? { text } : null;
  }
  /** The local weather rundown to say: live text, or the clip the GitHub
   *  Action rendered for this room's area (null when there's none). */
  function weatherSpeech() {
    if (!N) return null;
    if (cloudMode()) { const c = speechClip(['weather']); return c ? { clips: [c] } : null; }
    const text = S.wxBrief ? N.weather(S.wxBrief, S.room && S.room.city) : '';
    return text ? { text } : null;
  }

  // ── Insights: patterns across outages, turned into commentary ───────────
  function findInsights() {
    if (!N) return [];
    // Cloud mode: the findings the server rendered (same analyst, same data).
    if (cloudMode()) {
      const list = (S.speech && S.speech.insights) || [];
      return list.map((x, i) => ({ ...x, idx: i, focus: S.outages.find((o) => o.id === x.focus), outages: x.outages.map((id) => S.outages.find((o) => o.id === id)).filter(Boolean) }))
        .filter((x) => x.focus);
    }
    const probes = (window.RoomNet && window.RoomNet.probes) || [];
    const watch = CFG.watch.map((term) => {
      const { preset, hits } = watchMatches(term), p = probeFor(term, probes);
      return { term: p ? p.term : term, label: preset.label, match: (o) => hits.includes(o) };
    });
    return N.findings(S.outages, dataNow(), { watch, probes });
  }
  /** Speak one finding (protected), with a room note if this room feels it. */
  function speakInsight(f, first) {
    const p = f.outages.map(roomProbeFor).find((q) => q && roomStatus(q) !== 'fine');
    if (cloudMode()) {
      speakProtected('', [speechClip(['insights', f.idx, 'file']), p && speechClip(['room', roomStatus(p) === 'down' ? 'insightDown' : 'insightSlow', p.name])]);
      return;
    }
    let text = N.insight(f, first);
    if (p) text += ' ' + N.insightRoom(probeLabel(p), roomStatus(p) === 'down');
    speakProtected(text);
  }
  /** Tapped: a little more about this one, still short (plus this room). */
  function outageSpeech(o, isNew) {
    const p = o.active ? roomProbeFor(o) : null;
    if (cloudMode()) {
      return { clips: [speechClip(['outages', o.id, isNew ? 'new' : 'tap']), !isNew && p && speechClip(['room', 'tie', roomStatus(p)])] };
    }
    if (isNew) return { text: N.headsUp(o) };
    return { text: [N.tapped(o, dataNow()), p ? N.roomTie(roomStatus(p)) : ''].filter(Boolean).join(' ') };
  }
  const speakOutage = (o, isNew) => { const s = outageSpeech(o, isNew); tts(s.text, s.clips); };

  // ── Pre-rendered speech (cloud mode) ─────────────────────────────────────
  // The GitHub Action renders the narration to audio next to outages.json
  // (scripts/render-speech.mjs): speech/manifest.json lists every clip. A
  // device too slow to make speech (no WebGPU: the Desk Pro) just plays them.
  /** Round a latency to a number that has a clip: 1-100 exactly, then tens. */
  const numBucket = (ms) => (ms <= 100 ? Math.max(1, Math.round(ms)) : Math.min(500, Math.round(ms / 10) * 10));
  /** The URL of a clip in the manifest (path of keys; arrays pick a variant). */
  function speechClip(path) {
    let x = S.speech;
    for (const k of path) { if (x == null) return null; x = x[k]; }
    if (Array.isArray(x)) x = x.length ? pick(x) : null;
    return typeof x === 'string' && S.speechBase ? S.speechBase + x : null;
  }
  async function loadSpeechManifest() {
    if (!S.dataUrl) return;
    const base = S.dataUrl.replace(/outages\.json(\?.*)?$/, 'speech/');
    try {
      const r = await fetch(base + 'manifest.json?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const m = await r.json();
      S.speech = m; S.speechBase = base;
      if (window.Tts && window.Tts.setCloudReady) window.Tts.setCloudReady(true, m.voice);
    } catch (e) {
      if (window.Tts && window.Tts.setCloudReady) window.Tts.setCloudReady(false, null, 'no pre-rendered speech yet (' + (e.message || e) + ')');
    }
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // A ThousandEyes logo drawn in white only (X's, for one) vanishes on the
  // white logo tile: those go on a dark tile instead.
  const whiteLogo = new Map();
  function isWhiteOnly(src) {
    if (whiteLogo.has(src)) return whiteLogo.get(src);
    let white = false;
    try {
      const m = /^data:image\/svg\+xml;base64,(.+)$/.exec(src);
      if (m) {
        const svg = atob(m[1]);
        const fills = [...svg.matchAll(/(?:fill|stroke)\s*[:=]\s*["']?\s*(#[0-9a-f]{3,8}|[a-z]+)/gi)].map((x) => x[1].toLowerCase()).filter((c) => c !== 'none');
        white = fills.length > 0 && fills.every((c) => ['white', '#fff', '#ffffff', '#ffffffff'].includes(c));
      }
    } catch (_) { /* not readable: leave it */ }
    whiteLogo.set(src, white);
    return white;
  }
  /** The outage's logo: ThousandEyes' own (applications), else one from the
   *  bundled set (js/logos.js - brand marks on a dark tile, site icons on
   *  white), else its initials. */
  function iconHtml(o) {
    const te = o.kind === 'application' && S.data.appLogos && S.data.appLogos[o.appId];
    if (te && !isWhiteOnly(te)) return `<img src="${esc(te)}" alt="">`;
    const ours = window.Logos && window.Logos.find(o.name);
    if (ours) return `<img${ours.mark ? ' class="mark"' : ''} src="${esc(ours.src)}" alt="">`;
    if (te) return `<img class="mark" src="${esc(te)}" alt="">`;
    const words = o.name.replace(/\(.*?\)|[^\p{L}\p{N}\s&]|\b(Inc|LLC|Corporation|Corp|Ltd)\b/gu, ' ').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return '?';
    return esc((words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase());
  }

  // ── More details: what was seen, how it unfolded, what else was hit, and
  // likely causes. The public feed has no root cause, so the causes are
  // hints read from the outage's shape (who, where, how wide, when, how it
  // moved) and from other outages at the same time and place.
  const AS_KIND = {
    cloud: [8075, 15169, 396982, 19527, 16509, 14618, 13335, 20940, 16625, 54113, 32934, 13414, 31898, 36459, 46489, 2906, 714, 22822, 15133, 36351, 14061, 63949, 45102, 132203, 8068, 3598, 40027, 19551, 209242],
    transit: [3356, 174, 1299, 3257, 6461, 2914, 6453, 6762, 3491, 6939, 701, 5511, 3320, 12956, 4637, 7473, 9002, 2828, 209, 1273, 3549, 7018, 6830, 4826, 9498, 4134, 4837, 1239, 6830, 2497, 4755],
  };
  const ISP_RE = /comcast|charter|spectrum|cox|frontier|windstream|centurylink|brightspeed|optimum|altice|mediacom|wow|telus|rogers|bell|shaw|vodafone|virgin|\bbt\b|sky|orange|telefonica|movistar|claro|vivo|tim\b|jio|airtel|telstra|optus|kddi|softbank|ntt docomo|swisscom|kpn|proximus|free|sfr|bouygues|deutsche telekom|telekom|telia|telenor|singtel|starhub|pldt|globe|verizon|at&t|t-mobile|starlink|viasat|hughes/i;
  function asKind(o) {
    if (AS_KIND.cloud.includes(o.asn)) return 'cloud';
    if (AS_KIND.transit.includes(o.asn)) return 'transit';
    if (ISP_RE.test(`${o.name} ${o.fullName || ''}`)) return 'isp';
    if (/cloud|hosting|data ?cent|cdn|akamai|fastly|amazon|google|microsoft|oracle|ibm|alibaba|tencent/i.test(`${o.name} ${o.fullName || ''}`)) return 'cloud';
    return 'net';
  }
  const endMs = (o) => o.start + (o.durationS || 0) * 1000;
  const NEAR = Math.cos(600 / 6371);   // within ~600 km
  const firstWord = (s) => String(s || '').toLowerCase().split(/[\s(,.-]+/)[0];

  /** Other outages overlapping this one in time, near any of its places
   *  (or the same company on the network and app side). */
  function relatedOf(o) {
    const a0 = o.start - 10 * 60000, a1 = endMs(o) + 10 * 60000, mine = locsOf(o);
    const out = [];
    for (const p of S.outages) {
      if (p === o || p.start > a1 || endMs(p) < a0) continue;
      const same = p.kind !== o.kind && firstWord(p.name).length > 2 && firstWord(p.name) === firstWord(o.name);
      let near = null;
      for (const l of mine) {
        for (const m of p.locations) {
          if (l.v[0] * m.v[0] + l.v[1] * m.v[1] + l.v[2] * m.v[2] > NEAR) { near = m; break; }
        }
        if (near) break;
      }
      if (!same && !near) continue;
      out.push({ o: p, same, near });
    }
    // The same company first, then the other kind (network vs app), then active, then the biggest.
    const size = (p) => (p.kind === 'network' ? p.interfaces : p.servers) || 0;
    return out.sort((x, y) => (y.same - x.same) || ((y.o.kind !== o.kind) - (x.o.kind !== o.kind)) || (y.o.active - x.o.active) || (size(y.o) - size(x.o)));
  }

  /** The 5-minute series: peak, and how it moved (steady, growing, easing, flapping). */
  function shapeOf(o) {
    const s = o.series;
    if (!s || s.length < 3) return null;   // a round or two: nothing to chart
    let peak = 0, pi = 0;
    s.forEach((v, i) => { if (v > peak) { peak = v; pi = i; } });
    const n = s.length, last = s[n - 1];
    const tail = s.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, n);
    // Flapping: the count swings by over half its level, back and forth, often.
    let swings = 0;
    for (let i = 2; i < n; i++) {
      const d1 = s[i - 1] - s[i - 2], d2 = s[i] - s[i - 1];
      if (d1 * d2 < 0 && Math.abs(d2) > 0.5 * Math.max(s[i - 1], 1)) swings++;
    }
    let trend = 'steady';
    if (n >= 6 && swings / (n - 2) > 0.35) trend = 'flapping';
    else if (o.active && pi >= n - 2 && peak > 1.5 * (s[0] || 1)) trend = 'growing';
    else if (o.active && tail < 0.5 * peak) trend = 'easing';
    else if (pi === 0 && last < 0.5 * peak) trend = 'front';
    return { s, peak, peakAt: o.start + pi * 300000, last, trend };
  }

  function sparkSvg(sh, kind) {
    const W = 260, H = 40, s = sh.s, n = s.length, mx = sh.peak || 1;
    const x = (i) => (n === 1 ? W / 2 : (i / (n - 1)) * W), y = (v) => H - 2 - (v / mx) * (H - 6);
    const line = s.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const pi = s.indexOf(sh.peak);
    return `<svg class="cm-spark ${kind}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">`
      + `<path class="a" d="${line}L${W},${H}L0,${H}Z"/><path class="l" d="${line}"/>`
      + `<circle cx="${x(pi).toFixed(1)}" cy="${y(sh.peak).toFixed(1)}" r="2.6"/></svg>`;
  }

  /** The same provider's other outages in the last 24 hours (same AS for a
   *  network, same app otherwise), and what they say about this one: a new
   *  problem, a repeat, a recurring one, or the same fault coming back. */
  function historyOf(o) {
    const same = (p) => p.kind === o.kind && (p.name === o.name || (o.kind === 'network' && o.asn && p.asn === o.asn));   // a provider can run several ASes
    const eps = S.outages.filter(same).sort((a, b) => a.start - b.start);
    const i = eps.indexOf(o), prior = eps.slice(0, i), after = eps.slice(i + 1);
    const size = (p) => (p.kind === 'network' ? p.interfaces : p.servers) || 0;
    const names = new Set(locsOf(o).map((l) => l.name));
    const sharedEps = prior.filter((p) => p.locations.some((l) => names.has(l.name)));
    // The place the earlier ones hit most often, among this outage's places.
    const hits = new Map();
    for (const p of sharedEps) for (const l of p.locations) if (names.has(l.name)) hits.set(l.label || l.name, (hits.get(l.label || l.name) || 0) + 1);
    const topPlace = [...hits].sort((a, b) => b[1] - a[1])[0];
    const last = prior[prior.length - 1];
    const gapMin = last ? Math.max(0, (o.start - endMs(last)) / 60000) : Infinity;
    const starts = eps.map((p) => p.start);
    const every = eps.length > 2 ? (starts[starts.length - 1] - starts[0]) / (eps.length - 1) / 60000 : null;
    const recent = eps.slice(Math.max(0, i - 2), i + 1).map(size);
    const growing = recent.length === 3 && recent[0] < recent[1] && recent[1] < recent[2];
    const n = eps.length, nm = esc(o.name), what = o.kind === 'network' && !/network$/i.test(o.name) ? 'network outage' : 'outage';
    const mins = (m) => (m < 60 ? `${Math.max(1, Math.round(m))} min` : `${(m / 60).toFixed(m < 600 ? 1 : 0).replace(/\.0$/, '')} h`);

    let tag, text;
    if (n === 1) {
      tag = 'new';
      text = `The only ${nm} ${what} in the last 24 hours. Nothing earlier to tie it to, so it looks like a new problem.`;
    } else if (last && gapMin <= 60) {
      tag = 'ongoing';
      text = `Likely the same problem coming back: the previous ${nm} ${what} ended just ${mins(gapMin)} before this one started${sharedEps.includes(last) ? ', in the same place' : ''}.`;
    } else if (n >= 4) {
      tag = 'recurring';
      text = `${n} ${nm} ${what}s in 24 hours, about one every ${mins(every)}. A pattern like that usually means an underlying fault that hasn't been fixed.`;
    } else {
      tag = 'repeat';
      text = i > 0 ? `${nm} had ${prior.length === 1 ? 'another' : prior.length} ${what}${prior.length === 1 ? '' : 's'} in the last 24 hours${last ? `, the last ending ${mins(gapMin)} before this one` : ''}.`
        : `${nm} has had ${after.length} more since.`;
    }
    const extra = [];
    if (topPlace && n > 1 && tag !== 'new') extra.push(prior.length === 1 ? `That one hit ${esc(topPlace[0])} too.` : topPlace[1] === prior.length && prior.length > 1 ? `${prior.length === 2 ? 'Both' : 'All ' + prior.length} earlier ones hit ${esc(topPlace[0])} too.` : `${topPlace[1]} of the earlier ones hit ${esc(topPlace[0])} too.`);
    if (growing) extra.push('Each of the last three has been bigger than the one before.');
    if (after.length && i > 0) extra.push(`It came back ${after.length === 1 ? 'once more' : after.length + ' more times'} after this one${after.some((p) => p.active) ? ', and is active now' : ''}.`);
    return { tag, text: [text, ...extra].join(' '), eps, i, n };
  }

  const HIST_TAG = { new: 'New', repeat: 'Repeat', recurring: 'Recurring', ongoing: 'Ongoing' };
  /** 24 hours, with a mark for each episode: width = duration, height = size. */
  function histStrip(h, o) {
    const t1 = dataNow(), t0 = t1 - 24 * 3600e3, span = t1 - t0;
    const size = (p) => (p.kind === 'network' ? p.interfaces : p.servers) || 1;
    const mx = Math.max(...h.eps.map(size));
    const marks = h.eps.map((p, k) => {
      const x = Math.max(0, (p.start - t0) / span * 100), w = Math.max(0.7, Math.min(100 - x, (p.durationS || 0) * 1000 / span * 100));
      const ht = 30 + 70 * Math.sqrt(size(p) / mx);
      const tip = `${fmtTime(p.start)} · ${fmtDur(p.durationS || 0)} · ${size(p).toLocaleString()} ${p.kind === 'network' ? 'interfaces' : 'servers'} · ${locsOf(p).length === 1 ? (locsOf(p)[0].label || locsOf(p)[0].name) : locsOf(p).length + ' locations'}`;
      return `<button class="hs-m${k === h.i ? ' on' : ''}${p.active ? ' act' : ''}" data-ep="${k}" style="left:${x.toFixed(2)}%;width:${w.toFixed(2)}%;height:${ht.toFixed(0)}%" title="${esc(tip)}"${outageVisible(p) ? '' : ' disabled'}></button>`;
    }).join('');
    return `<div class="hs ${o.kind}"><div class="hs-track">${marks}</div><div class="hs-ax"><span>24h ago</span><span>12h</span><span>now</span></div></div>`;
  }

  function explain(o) {
    const locs = locsOf(o), nL = locs.length, net = o.kind === 'network';
    const unit = net ? 'interface' : 'server', units = (k) => `${k.toLocaleString()} ${unit}${k === 1 ? '' : 's'}`;
    const where = nL === 1 ? locs[0].label || locs[0].name : `${nL} locations`;
    const kind = net ? asKind(o) : null;
    const dur = o.durationS || 0;
    const sh = shapeOf(o);
    const rel = relatedOf(o);
    const hist = historyOf(o);
    // Local hour at the main location (from longitude; close enough for "overnight").
    const hub = weightOf(o)[0];
    const lh = ((new Date(o.start).getUTCHours() + new Date(o.start).getUTCMinutes() / 60 + hub.lon / 15) % 24 + 24) % 24;
    const lhTxt = `${Math.floor(lh) % 12 || 12} ${lh < 12 ? 'AM' : 'PM'}`;

    let saw;
    if (net) {
      const who = o.fullName && o.fullName !== o.name ? `${o.fullName}` : o.name;
      saw = `ThousandEyes tests stopped getting through at ${units(o.interfaces || 0)} inside ${esc(who)}${o.asn ? ` (AS${o.asn})` : ''}, in ${esc(where)}. `
        + 'Traffic reached that network but was dropped at its routers instead of being forwarded.';
    } else {
      saw = `${units(o.servers || 0)} behind ${esc(o.name)} stopped answering ThousandEyes tests properly (timeouts or HTTP errors) in ${esc(where)}. `
        + (rel.some((r) => r.o.kind === 'network') ? 'A network outage overlapped it, though (below).' : 'The network path to them was working, so the problem was at the service.');
      if (o.domains && o.domains.length) saw += ` Affected: ${o.domains.slice(0, 5).map(esc).join(', ')}${o.domains.length > 5 ? '…' : ''}.`;
    }

    const causes = [];
    const relNet = rel.filter((r) => r.o.kind === 'network'), relApp = rel.filter((r) => r.o.kind === 'application');
    if (net) {
      if (kind === 'cloud') causes.push(['Provider network', `${esc(o.name)} runs its own backbone and data centers, so anything hosted there or routed through it can be hit. Common causes: a routing or configuration change being rolled out, congestion, or an edge site failing.`]);
      else if (kind === 'transit') causes.push(['Backbone carrier', `${esc(o.name)} carries traffic between other networks. A cut fiber, a failed router line card or a routing (BGP) change here can break paths for many ISPs and apps at once.`]);
      else if (kind === 'isp') causes.push(['Access provider', `${esc(o.name)} connects homes and businesses. Typical causes: a fiber cut or power loss at a hub site, equipment failure, or planned maintenance.`]);
      else causes.push(['Network operator', 'Traffic was dropped inside this network: usually a failed link or router, a routing change, or maintenance.']);
    } else if (relNet.length) {
      const r = relNet[0];
      causes.push(['Network underneath', `${esc(r.o.name)}${r.o.asn ? ` (AS${r.o.asn})` : ''} had a network outage ${r.same ? 'at the same time' : `near ${esc(r.near.label || r.near.name)} at the same time`}. The app may have been unreachable because of it rather than failing itself.`]);
    }
    if (nL === 1) causes.push(['One place', `Only ${esc(where)} was affected, which points to a site-level problem (equipment, power or fiber at that ${net ? 'hub' : 'data center or edge node'}) rather than a change made everywhere.`]);
    else if (nL >= 4) causes.push(['Wide spread', `${nL} locations at once points to something shared: a ${net ? 'routing or configuration change across the network' : 'bad deployment or configuration change, or a shared dependency like sign-in, DNS or storage'}.`]);
    if (lh < 6 || lh >= 23) causes.push(['Overnight', `It began around ${lhTxt} local time, the usual window for planned maintenance.`]);
    if (sh && sh.trend === 'flapping') causes.push(['Coming and going', `The number of ${unit}s affected kept rising and falling. That pattern fits congestion, a flapping link or routes that keep changing.`]);
    else if (sh && sh.trend === 'growing') causes.push(['Still spreading', `More ${unit}s are affected now than when it started, so the problem is still growing.`]);
    if (dur <= 600 && !o.active) causes.push(['Brief', 'It cleared within about 10 minutes. That fits a quick failover or routes settling after a change.']);
    else if (dur >= 2 * 3600) causes.push(['Long-running', `Over ${Math.floor(dur / 3600)} hours: usually a harder failure (hardware, a fiber repair) or a fix still being worked on.`]);
    if (hist.tag === 'ongoing' || hist.tag === 'recurring') causes.splice(1, 0, ['Unresolved fault', `${esc(o.name)} keeps having ${net ? 'network ' : ''}outages today. Repeats like this usually come from one underlying problem (a flapping link, a failing device, a fix that didn't hold) rather than separate incidents.`]);
    if (net && relApp.length) causes.push(['Knock-on', `Apps had trouble in the same area at the same time (${relApp.slice(0, 3).map((r) => esc(r.o.name)).join(', ')}). This network may be why.`]);

    let trendTxt = '';
    if (sh) {
      const pk = `Peaked at ${units(sh.peak)} at ${fmtTime(sh.peakAt)}`;
      trendTxt = { growing: `${pk}, still climbing.`, easing: `${pk}; now ${sh.last.toLocaleString()} — easing.`, flapping: `${pk}; it came and went in waves.`, front: `${pk}, right at the start, then fell away.` }[sh.trend]
        || `${pk}; ${o.active ? `now ${sh.last.toLocaleString()}` : 'held fairly steady until it cleared'}.`;
    }
    // One chip per company and kind ("Microsoft ×3"), opening the most relevant one.
    const chips = [];
    for (const r of rel) {
      const c = chips.find((q) => q.o.kind === r.o.kind && q.o.name === r.o.name);
      if (c) { c.n++; c.active = c.active || r.o.active; } else chips.push({ ...r, n: 1, active: r.o.active });
    }
    return { saw, sh, trendTxt, causes: causes.slice(0, 4), rel: chips.slice(0, 5), hist };
  }

  // Where to confirm it: a news search for the last day, the provider's own
  // status page when it has one, and the public outage map this data is from.
  const STATUS = [
    [/office ?365|microsoft 365|outlook|teams|sharepoint|onedrive/i, 'https://status.cloud.microsoft'],
    [/azure|microsoft/i, 'https://azure.status.microsoft/status'],
    [/google|gsuite|gmail|youtube/i, 'https://www.google.com/appsstatus/dashboard/'],
    [/amazon|aws/i, 'https://health.aws.amazon.com/health/status'],
    [/cloudflare/i, 'https://www.cloudflarestatus.com'], [/akamai/i, 'https://www.akamaistatus.com'],
    [/fastly/i, 'https://www.fastlystatus.com'], [/webex/i, 'https://status.webex.com'],
    [/zoom/i, 'https://status.zoom.us'], [/slack/i, 'https://slack-status.com'],
    [/github/i, 'https://www.githubstatus.com'], [/salesforce/i, 'https://status.salesforce.com'],
    [/atlassian|jira|confluence/i, 'https://status.atlassian.com'], [/okta/i, 'https://status.okta.com'],
    [/dropbox/i, 'https://status.dropbox.com'], [/\bbox\b/i, 'https://status.box.com'],
    [/oracle/i, 'https://ocistatus.oraclecloud.com'], [/servicenow/i, 'https://status.servicenow.com'],
  ];
  // The paid Internet Insights view at this outage's round (needs a
  // ThousandEyes login). The filter is the view's default scope ("affected
  // test or in catalog"), lz-compressed the way the app writes it.
  const TE_FILTERS = 'N4IgZglgNgLgpgJwM4gFygIYActQgYwxggHsA7AERIFsMIyAVDAczQG0BdAGhG1wKKkyAeQCuMFnADK%2BEljjsQAQQBiKgKIBhBuooB9HVIZ7hAJT0BJAHJ7NShkoAywgOIhuvJGXYeYCDGCQ%2BGISzNKy8oqqGtq6BupGJubWtvZOru4AvplAA';
  function teView(o) {
    const round = Math.floor(o.start / 300000) * 300;   // 5-minute rounds, in seconds
    const [scenario, metric] = o.kind === 'network' ? ['outageTraffic', 'interfaces'] : ['outageApplication', 'servers'];
    return `https://app.thousandeyes.com/internet-insights/views/?roundId=${round}&metric=${metric}&scenarioId=${scenario}&filters=${TE_FILTERS}`;
  }
  function checkLinks(o) {
    // "Microsoft Office365" -> "Microsoft": how the news would name it.
    const who = String(o.name).replace(/\s*\(.*\)$/, '')
      .replace(/\b(office ?365|online|workspace|corporation|corp|inc|llc|ltd|province network|network|services?)\b\.?/gi, '').replace(/\s+/g, ' ').trim() || o.name;
    const news = 'https://news.google.com/search?q=' + encodeURIComponent(`${who} outage when:1d`) + '&hl=en-US&gl=US&ceid=US:en';
    const st = (STATUS.find(([re]) => re.test(o.name)) || [])[1];
    const a = (href, t) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${t}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg></a>`;
    return [a(news, 'News today'), st && a(st, `${esc(who)} status`), a(teView(o), 'Open in ThousandEyes')].filter(Boolean).join('<i>\u00B7</i>');
  }

  S.moreOpen = false;
  function renderMore(o) {
    const box = document.getElementById('cardMore'), btn = document.getElementById('cardMoreBtn');
    btn.setAttribute('aria-expanded', String(S.moreOpen));
    btn.querySelector('span').textContent = S.moreOpen ? 'Fewer details' : 'More details';
    box.hidden = !S.moreOpen;
    if (!S.moreOpen || !o) return;
    const x = explain(o);
    S.moreRel = x.rel.map((r) => r.o);
    S.moreEps = x.hist.eps;
    box.innerHTML = '<div class="cm-col">'
      + `<h4>What ThousandEyes saw</h4><p>${x.saw}</p>`
      + (x.sh ? `<div class="cm-trend">${sparkSvg(x.sh, o.kind)}<small>${esc(x.trendTxt)}</small></div>` : '')
      + (x.rel.length ? '<h4>At the same time</h4><div class="cm-rel">' + x.rel.map((r, i) => `<button class="cm-chip ${r.o.kind}" data-rel="${i}"${outageVisible(r.o) ? '' : ' disabled title="Hidden by the current filters"'}>`
        + `<i></i>${esc(r.o.name)}${r.n > 1 ? ` \u00D7${r.n}` : ''}<small>${r.o.kind === 'network' ? 'network' : 'app'}${r.near ? ' · ' + esc(r.near.label || r.near.name) : ''}${r.active ? ' · active' : ''}</small></button>`).join('') + '</div>' : '')
      + `<h4>Past 24 hours <span class="hs-tag ${x.hist.tag}">${HIST_TAG[x.hist.tag]}</span></h4>`
      + histStrip(x.hist, o) + `<p class="hs-txt">${x.hist.text}</p>`
      + '</div><div class="cm-col">'
      + '<h4>Possible causes</h4><ul class="cm-causes">' + x.causes.map(([t, d]) => `<li><b>${t}</b>${d}</li>`).join('') + '</ul>'
      + '<p class="cm-foot">Hints from the outage’s pattern and timing, not a confirmed root cause.</p>'
      + `<p class="cm-links">${checkLinks(o)}</p></div>`;
  }

  function select(o, { fromTour = false } = {}) {
    if (o && closePowerCard) closePowerCard();
    if (o && S.pathOpen) closePath();
    const had = S.selected;
    S.selected = o;
    if (!o) {
      if (had) sfx('close');
      el.card.hidden = true;
      hideFloat();
      const note = document.getElementById('cardNote');
      if (note) { note.hidden = true; note.textContent = ''; }
      renderList(); renderTimeline(); ttsStop();
      return;
    }
    if (!fromTour) sfx('select');   // tour steps are silent
    // Tour steps are silent (the tour gets one overall synopsis instead);
    // picking an outage yourself gets a short line about it.
    if (!select.quiet && !fromTour) speakOutage(o, false);
    fetchWeather(locsOf(o));
    if (fromTour) S.tourT0 = performance.now();
    flyTo(o, fromTour ? 2600 : 1800);

    el.card.className = 'card ' + o.kind;
    el.cardIcon.innerHTML = iconHtml(o);
    el.cardKind.innerHTML = (o.kind === 'network' ? 'Network outage' : 'Application outage')
      + (o.active ? '<span class="pill">● ACTIVE</span>' : `<span class="pill cleared">✓ CLEARED ${clearedAgo(o)}</span>`);
    el.cardName.textContent = o.name;
    const metrics = [
      [fmtTime(o.start), 'Started'],
      [fmtDur(o.durationS), 'Duration'],
      [locsOf(o).length, locsOf(o).length === 1 ? 'Location' : 'Locations'],
      o.kind === 'network' ? [o.interfaces, 'Interfaces'] : [o.servers, 'Servers'],
    ];
    if (o.asn) metrics.push(['AS' + o.asn, 'Network']);
    el.cardMetrics.innerHTML = metrics.map(([b, s]) => `<div><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
    // Power layer on: a note when a county near this outage is without power.
    const pwrNear = locsOf(o).map((l) => nearestPower(l.lon, l.lat)).find(Boolean);
    const note = document.getElementById('cardNote');
    if (note) {
      note.hidden = !pwrNear;
      note.textContent = pwrNear ? `Power out nearby: ${pwrNear.name}, ${pwrNear.state} \u00B7 ${Math.round(pwrNear.out).toLocaleString('en-US')} customers` : '';
    }
    const locs = locsOf(o).slice().sort((a, b) => b.n - a.n);
    // Each location: hover lights up its point on the globe, tap zooms to it.
    S.locHover = null; S.locPick = null; S.cardLocList = locs.slice(0, 8);
    el.cardLocs.innerHTML = S.cardLocList.map((l, i) => `<li data-loc="${i}" title="Show ${esc(l.label || l.name)} on the globe">${esc(l.name)}</li>`).join('')
      + (locs.length > 8 ? `<li>+${locs.length - 8} more</li>` : '');
    if (fromTour) S.moreOpen = false;
    renderMore(o);
    el.card.hidden = false;
    fillFloat(o, metrics, locs);
    // Restart the entrance animation.
    el.card.style.animation = 'none'; void el.card.offsetWidth; el.card.style.animation = '';
    if (!fromTour) { el.cardProgress.style.transform = 'scaleX(0)'; floatProgress.style.transform = 'scaleX(0)'; }
    renderList();
    renderTimeline();
  }

  // By location: every place in the window with its outages, sorted by the
  // most outages (active first) or by distance from where the globe is
  // looking. Tap one to fly there and open its latest outage.
  S.locSort = 'most';
  function locationGroups() {
    const by = new Map();
    for (const o of S.outages) {
      if (!inScope(o)) continue;
      for (const l of o.locations) {
        if (!locInRegion(l)) continue;
        const g = by.get(l.name) || { name: l.name, label: l.label || String(l.name).split(',')[0], lat: l.lat, lon: l.lon, outages: [], active: 0, kinds: new Set() };
        if (!g.outages.includes(o)) { g.outages.push(o); g.active += o.active ? 1 : 0; g.kinds.add(o.kind); }
        by.set(l.name, g);
      }
    }
    const centre = [view.lon, view.lat];
    const list = [...by.values()];
    for (const g of list) g.dist = d3.geoDistance(centre, [g.lon, g.lat]) * 6371;
    return list.sort(S.locSort === 'near'
      ? (a, b) => a.dist - b.dist
      : (a, b) => (b.active - a.active) || (b.outages.length - a.outages.length) || a.dist - b.dist);
  }
  const PIN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
  function renderLocations() {
    const groups = locationGroups();
    const dist = (km) => (WX_C ? `${Math.round(km).toLocaleString()} km` : `${Math.round(km * 0.621371).toLocaleString()} mi`);
    const head = `<li class="loc-sort">Sort by <button data-sort="most" class="${S.locSort === 'most' ? 'on' : ''}">Most outages</button>`
      + `<button data-sort="near" class="${S.locSort === 'near' ? 'on' : ''}">Nearest to view</button></li>`;
    if (!groups.length) { el.list.innerHTML = head + '<li class="empty">No outage locations in this window.</li>'; return; }
    el.list.innerHTML = head + groups.map((g, i) => {
      const kind = g.kinds.size > 1 ? 'mixed' : [...g.kinds][0];
      const names = [...new Set(g.outages.map((o) => o.name.replace(/,?\s*(Inc|LLC)\.?$/, '')))];
      const who = names.slice(0, 2).join(', ') + (names.length > 2 ? ` +${names.length - 2}` : '');
      return `<li class="row loc ${kind}${g.active ? ' active' : ''}" data-loc="${i}">`
        + `<div class="ico">${PIN}</div>`
        + `<div><div class="nm">${esc(g.label)}</div><div class="meta">${esc(who)}</div></div>`
        + `<div class="ago"><span class="loc-n"><b>${g.outages.length}</b> outage${g.outages.length === 1 ? '' : 's'}</span>`
        + (S.locSort === 'near' || !g.active ? `<span class="loc-d">${dist(g.dist)}</span>` : '')
        + (g.active ? `<span class="loc-act">${g.active} active</span>` : '') + '</div></li>';
    }).join('');
    S.locRows = groups;
  }

  function renderList() {
    if (S.filter === 'locations') return renderLocations();
    const list = S.outages.filter(outageVisible).slice().sort((a, b) => (b.active - a.active) || (b.start - a.start));
    if (!list.length) { el.list.innerHTML = `<li class="empty">No outages in the ${S.windowH === 1 ? 'last hour' : `last ${S.windowH} hours`}.</li>`; return; }
    el.list.innerHTML = list.map((o) => {
      const ol = locsOf(o), where = ol.length === 1 ? ol[0].name : `${ol.length} locations`;
      return `<li class="row ${o.kind}${o.active ? ' active' : ''}${o === S.selected ? ' sel' : ''}" data-id="${esc(o.id)}">`
        + `<div class="ico">${iconHtml(o)}</div>`
        + `<div><div class="nm">${esc(o.name)}</div><div class="meta">${esc(where)} · ${fmtDur(o.durationS)}</div></div>`
        + `<div class="ago">${o.active ? 'ACTIVE' : fmtAgo(o.ageMin)}</div></li>`;
    }).join('');
    const selRow = el.list.querySelector('.row.sel');
    if (selRow) selRow.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function renderStats() {
    const all = S.outages.filter(inScope);
    const net = all.filter((o) => o.kind === 'network');
    const app = all.filter((o) => o.kind === 'application');
    const locs = new Set(all.flatMap((o) => o.locations.filter(locInRegion).map((l) => l.name)));
    const nActive = all.filter((o) => o.active).length;
    el.statActive.textContent = nActive;
    el.statActive.parentElement.classList.toggle('has-active', nActive > 0);   // red number and label while anything is active
    el.statNet.textContent = net.length;
    el.statApp.textContent = app.length;
    el.statLoc.textContent = locs.size;
  }

  function watchMatches(term) {
    const preset = WATCH_PRESETS[term.toLowerCase()] || { label: term, terms: [term.toLowerCase()] };
    const hits = S.outages.filter((o) => {
      const hay = [o.name, o.fullName, o.appId, ...(o.domains || [])].filter(Boolean).join(' ').toLowerCase();
      return preset.terms.some((t) => hay.includes(t));
    });
    return { preset, hits };
  }

  // ── "From this room" (js/roomnet.js) ───────────────────────────────────
  // Live response times from this browser, each judged against its own
  // baseline, tagged when the same provider also has an outage on the globe.
  const rnRows = document.getElementById('roomNetRows'), rnStrip = document.getElementById('roomNetStrip');
  function rnOutage(term) {
    if (!S.outages.length) return null;
    const { hits } = watchMatches(term);
    return hits.some((o) => o.active) ? 'active' : hits.length ? 'recent' : null;
  }
  // The timeline in each row. It starts when the app opens and always uses
  // the full width - the first checks spread across it, getting finer as the
  // hour fills up; after an hour it slides, showing the last hour.
  //  - Shading: availability at the application layer - green where the page
  //    answered (2xx, 3xx), blue on a sign-in / not-allowed answer (401, 403,
  //    407), amber on other 4xx, red on a 5xx or no answer.
  //  - Line, through the middle: the latency trend (a short moving average),
  //    light when fast, amber past 80 ms, red past 200 ms.
  const RN_SPAN = 3600e3;
  function rnSpark(p) {
    const W = 200, H = 18, now = Date.now();
    const G = (window.RoomNet && window.RoomNet.GOOD_MS) || 80, SL = (window.RoomNet && window.RoomNet.SLOW_MS) || 200;
    const all = p.samples.filter((x) => x.t >= now - RN_SPAN);
    if (!all.length) return '<svg class="rn-spark" viewBox="0 0 200 18" preserveAspectRatio="none"></svg>';
    const t0 = all[0].t, t1 = Math.max(now, t0 + 1000);   // first check to now, whatever the span
    const X = (t) => ((t - t0) / (t1 - t0)) * W;
    let out = '';
    // Availability: each check holds until the next one (the last until now).
    const avail = (x) => (x.ms == null || (x.code && x.code >= 500) ? 'r' : [401, 403, 407].includes(x.code) ? 'b' : x.code && x.code >= 400 ? 'a' : 'g');
    all.forEach((x, i) => {
      const a = X(x.t), b = i + 1 < all.length ? X(all[i + 1].t) : W;
      out += `<rect class="rn-av rn-av-${avail(x)}" x="${a.toFixed(1)}" y="0" width="${Math.max(0.6, b - a + 0.4).toFixed(1)}" height="${H}"/>`;
    });
    // Latency trend: a 3-check moving average, on a steady scale (0 to a
    // little above the worst, at least above the green line, so a healthy
    // service runs low through the middle band and spikes stand out).
    const ok = all.filter((x) => x.ms != null);
    const vals = ok.map((x) => x.ms);
    if (ok.length) {
      const sm = ok.map((x, i) => { const w = ok.slice(Math.max(0, i - 2), i + 1); return { t: x.t, ms: w.reduce((a, b) => a + b.ms, 0) / w.length }; });
      const max = Math.max(G * 1.6, Math.max(...sm.map((x) => x.ms)) * 1.15);
      const Y = (v) => (H - 3 - (v / max) * (H - 6)).toFixed(1);
      const cls = (v) => (v < G ? 'g' : v < SL ? 'a' : 'r');
      const segs = { g: '', a: '', r: '' };
      if (sm.length === 1) segs[cls(sm[0].ms)] = `M0 ${Y(sm[0].ms)}L${W} ${Y(sm[0].ms)}`;
      for (let i = 1; i < sm.length; i++) {
        // A gap (failed checks) between two answers breaks the line.
        const gap = all.some((x) => x.ms == null && x.t > sm[i - 1].t && x.t < sm[i].t);
        if (gap) continue;
        segs[cls((sm[i - 1].ms + sm[i].ms) / 2)] += `M${X(sm[i - 1].t).toFixed(1)} ${Y(sm[i - 1].ms)}L${X(sm[i].t).toFixed(1)} ${Y(sm[i].ms)}`;
      }
      // Hold the latest value out to the right edge (now), unless the latest check failed.
      const last = sm[sm.length - 1];
      if (sm.length > 1 && all[all.length - 1].ms != null) segs[cls(last.ms)] += `M${X(last.t).toFixed(1)} ${Y(last.ms)}L${W} ${Y(last.ms)}`;
      for (const k of ['g', 'a', 'r']) if (segs[k]) out += `<path class="rn-line rn-${k}" d="${segs[k]}"/>`;
    }
    const up = all.filter((x) => avail(x) === 'g').length;
    const tip = `last ${Math.max(1, Math.round((now - t0) / 60000))} min: available ${Math.round((up / all.length) * 100)}% of checks`
      + (vals.length ? `, ${Math.round(Math.min(...vals))}-${Math.round(Math.max(...vals))} ms, average ${Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)} ms` : '');
    return `<svg class="rn-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" data-t0="${t0}" data-t1="${t1}" data-sum="${esc(tip)}">${out}</svg>`;
  }
  /** "Your services": one row per watched service, combining its Internet
   *  Insights status (outages on the globe) with this room's live connection
   *  to it (latency, sparkline, HTTP result). The dot is the worse of the two. */
  function probeFor(term, probes) {
    const t = term.toLowerCase();
    const alias = { aws: 'amazon', teams: 'microsoft' }[t] || t;
    return probes.find((p) => p.term === alias) || null;
  }
  const GEAR = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>';
  const GRIP = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';
  const svcLabel = (term, preset) => svcNames[term] || preset.label;
  /** A check's name as shown here: the one set with the gear, else the default. */
  const probeLabel = (p) => {
    const term = CFG.watch.find((t) => probeFor(t, [p])) || p.term;
    return svcLabel(term, watchMatches(term).preset);
  };
  function renderRoomNet(probes) {
    if (rnDrag) return;   // don't redraw the rows out from under a drag
    probes = probes || (window.RoomNet && window.RoomNet.probes) || [];
    const ms = (p) => (!p ? '\u2014' : p.last == null ? (p.status === 'pending' ? '\u2026' : 'no reply') : Math.round(p.last) + ' ms');
    const code = (p) => (p && p.code ? `<span class="rn-code rn-c${String(p.code)[0]}">${p.code} ${esc(p.reason || '')}</span>` : '<span class="rn-code">\u2014</span>');
    // Just this device's own checks: the colour and the line under each name
    // come from the HTTP response (code and speed), not Internet Insights.
    const rows = CFG.watch.map((term) => {
      const { preset } = watchMatches(term);
      const p = probeFor(term, probes);
      const st = p ? p.status : 'pending';
      // Blue: healthy, but the server answered "sign in" / "not allowed" (401,
      // 403, 407) - up and talking, just not serving this page to anyone.
      const auth = p && [401, 403, 407].includes(p.code);
      const lvl = !p || st === 'pending' ? 'wait' : ({ down: 'bad', slow: 'bad', warn: 'warn' }[st] || (auth ? 'info' : 'ok'));
      let desc = !p ? 'no check' : st === 'pending' ? 'checking\u2026' : st === 'down' ? 'no reply'
        : p.code ? `${p.code} ${p.reason || ''}`.trim() : 'reachable';
      // Sign-in / not-allowed answers just read "reachable" (the code is in
      // the tooltip): the server is up, and "Forbidden" sounds worse than it is.
      if (auth && st !== 'down') desc = 'reachable';
      // Slow (not an error answer): say how slow, on average - with just the
      // code, so it fits: "302 · avg 142 ms".
      if ((st === 'slow' || st === 'warn') && p.avg != null && p.avg >= ((window.RoomNet && window.RoomNet.GOOD_MS) || 80)) desc = `${auth ? 'reachable' : p.code || desc} \u00B7 avg ${Math.round(p.avg)} ms`;
      const via = p && p.codeFrom === 'probe' && p.remote ? ` - status from a nearby test point (${p.remote.probe.network}, ${p.remote.probe.city}), since this address hides it from the browser` : '';
      const title = p ? `${p.what} - ${new URL(p.url).host}` + (auth ? ` - answered ${p.code} ${p.reason || ''}`.trimEnd() : '') + (p.avg ? ` - average ${Math.round(p.avg)} ms` : '') + via + ' - tap for path' : 'no local probe';
      return { term, label: svcLabel(term, preset), p, lvl, desc, title, idx: p ? probes.indexOf(p) : -1, codeCls: p && p.code ? ` rn-c${String(p.code)[0]}` : '' };
    });
    rnRows.innerHTML = rows.map((r) => `<div class="svc svc-${r.lvl}" data-term="${esc(r.term)}" ${r.idx >= 0 ? `data-i="${r.idx}"` : ''} title="${esc(r.title)}">`
      + `<span class="svc-grip" aria-label="Drag to reorder">${GRIP}</span>`
      + '<i class="svc-dot"></i>'
      + `<div class="svc-main"><span class="svc-name">${esc(r.label)}</span>`
      + `<span class="svc-desc${r.codeCls}">${esc(r.desc)}</span></div>`
      + `${r.p ? rnSpark(r.p) : '<span></span>'}<b class="svc-ms">${ms(r.p)}</b>`
      + `<button class="svc-edit${(r.p && r.p.custom) || svcNames[r.term] ? ' custom' : ''}" data-edit="${esc(r.term)}" aria-label="Settings for ${esc(r.label)}" title="Settings: name, address, order">${GEAR}</button></div>`).join('');
    // The nearest edge, beside the section title (RoomNet.edge).
    const ed = window.RoomNet && window.RoomNet.edge;
    if (ed && ed.status !== 'pending') {
      const pill = document.getElementById('edgePill');
      pill.hidden = false;
      pill.className = 'edge-pill svc-' + ({ ok: 'ok', warn: 'warn', slow: 'bad', down: 'bad' }[ed.status] || 'wait');
      document.getElementById('edgeMs').textContent = ed.ms != null ? `${Math.round(ed.ms)} ms` : 'no reply';
      pill.title = `Local edge: round trip from this device to the nearest internet edge (Cloudflare${ed.colo ? ' ' + ed.colo : ''}). `
        + 'Covers this room\u2019s network and the first stretch of the provider - if this jumps, the trouble is close to home.';
    }
    rnStrip.innerHTML = rows.filter((r) => r.p).map((r) => `<span class="rn-chip svc-${r.lvl}" data-i="${r.idx}"><i class="svc-dot"></i>${esc(r.label)} <b>${ms(r.p)}</b></span>`).join('');
  }

  // ── Path trace (click a "From this room" row) ──────────────────────────
  // MTR from a Globalping probe on this room's ISP (js/pathtrace.js), drawn on
  // the globe from the probe through the geolocated hops to the service.
  const pathCard = document.getElementById('pathCard');
  const pathTitle = document.getElementById('pathTitle'), pathMeta = document.getElementById('pathMeta'), pathBody = document.getElementById('pathBody');
  let pathRun = 0;
  function openPath(p) {
    if (!window.PathTrace) return;
    const run = ++pathRun;
    userInput(); select(null); setTour(false);
    S.pathOpen = true; S.path = null;
    sfx('select');
    const host = new URL(p.url).host;
    pathTitle.textContent = `Path to ${probeLabel(p)}`;
    pathMeta.textContent = host;
    pathBody.innerHTML = pcStatus('Starting\u2026');
    tts(N && N.pathStart(probeLabel(p)), [speechClip(['path', 'start', p.name])]);
    pathBody.scrollTop = 0; pcFade();
    pathCard.hidden = false;
    window.PathTrace.run(host, (msg) => { if (run === pathRun) pathBody.innerHTML = pcStatus(msg); })
      .then((r) => { if (run === pathRun) showPath(p, r); })
      .catch((e) => { if (run === pathRun) pathBody.innerHTML = `<div class="pc-status pc-err">Trace failed: ${esc(e.message || e)}</div>`; });
  }
  /** While tracing: a little scanner - hops lighting up in turn - and the step. */
  function pcStatus(msg) {
    return `<div class="pc-status"><span class="pc-scan">${'<i></i>'.repeat(9)}</span>${esc(msg)}</div>`;
  }
  function closePath() {
    pathRun++; S.pathOpen = false; S.path = null;
    ttsStop();
    if (!pathCard.hidden) sfx('close');
    pathCard.hidden = true;
    pvTipAt(null);
  }
  // Link colouring thresholds (added latency, ms): amber at half, red at full.
  const PATH_HIGH = Math.max(5, num('pathhigh', 30));
  const linkClass = (d) => (d == null ? 'pv-silent' : d >= PATH_HIGH ? 'pv-bad' : d >= PATH_HIGH / 2 ? 'pv-warn' : 'pv-ok');

  /** ThousandEyes-style path visualization. The agent (probe) on the left,
   *  the target on the right, hops as small nodes in between coloured by the
   *  network they belong to, with a labelled bracket under each network.
   *  Links are neutral grey and only turn amber / red where a hop adds real
   *  delay; nodes with loss (that carries on downstream) are filled red; a
   *  dashed grey ring marks a router that's merely slow to answer traces;
   *  dashed hollow nodes didn't answer. Hover (or tap / pinch) a node or a
   *  link for a details card. */
  const NET_HUES = ['#38bdf8', '#a78bfa', '#f472b6', '#22d3ee', '#818cf8', '#e879f9'];
  let pvNodes = [], pvLinks = [];
  function pathSvg(r, availW) {
    const probeName = [r.probe.city, r.probe.state].filter(Boolean).join(', ') || 'Probe';
    const all = [{ kind: 'src', label: probeName, ms: 0, lossEff: 0, key: 'local', org: r.probe.network || '', asn: r.probe.asn, sub: '' }]
      .concat(r.hops.map((h, i) => ({
        kind: i === r.hops.length - 1 ? 'dst' : h.ip ? 'hop' : 'silent', n: h.n,
        label: i === r.hops.length - 1 ? r.target.host : (h.host || h.ip || 'No reply'),
        sub: [h.city, h.country].filter(Boolean).join(', '),
        ms: h.ms != null ? h.ms : null, avg: h.avg, loss: h.loss, lossEff: h.lossEff, slow: h.slowReply, replyLoss: h.replyLoss,
        key: h.private ? 'local' : h.asn ? 'AS' + h.asn : null, asn: h.asn, org: h.private ? 'Private network' : h.org, ip: h.ip,
      })));
    const nodes = [];
    for (const n of all) {
      const prev = nodes[nodes.length - 1];
      if (n.kind === 'silent' && prev && prev.kind === 'silent') { prev.count = (prev.count || 1) + 1; prev.nTo = n.n; continue; }
      nodes.push(n);
    }
    nodes.forEach((n, k) => { if (!n.key) n.key = (nodes[k - 1] && nodes[k - 1].key) || 'local'; });
    // Left column: the agent's name; right column: the target's.
    const W = Math.max(520, availW || 760), LEFT = 112, RIGHT = 132, Y = 54, H = 118;
    const span = W - LEFT - RIGHT, GAP = nodes.length > 1 ? span / (nodes.length - 1) : 0;
    const xs = nodes.map((_, i) => LEFT + i * GAP);
    const clip = (t, px) => { const c = Math.max(3, Math.floor(px / 6.2)); return t.length > c ? t.slice(0, c - 1) + '…' : t; };
    let out = `<svg class="pv" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Path visualization">`;
    // Network colours and brackets
    const hue = new Map();
    const runs = [];
    nodes.forEach((n, k) => { const last = runs[runs.length - 1]; if (last && last.key === n.key) last.j = k; else runs.push({ key: n.key, i: k, j: k }); });
    for (const R of runs) {
      if (!hue.has(R.key)) hue.set(R.key, R.key === 'local' ? '#94a3b8' : NET_HUES[[...hue.keys()].filter((q) => q !== 'local').length % NET_HUES.length]);
      const c = hue.get(R.key), x1 = xs[R.i] - Math.min(14, GAP * 0.35), x2 = xs[R.j] + Math.min(14, GAP * 0.35);
      const org = (nodes.slice(R.i, R.j + 1).find((n) => n.org && n.kind !== 'src') || nodes[R.i]).org || '';
      const short = org.replace(/,? (Inc|LLC|Ltd|Corporation|Corp|Communications|Enterprises)\.?.*$/i, '');
      const name = R.key === 'local' ? 'Local' : `${short || 'Network'} (${R.key})`;
      out += `<path class="pv-brk" d="M${x1} ${Y + 20}v6H${x2}v-6" style="stroke:${c}"/>`
        + `<text class="pv-net" x="${(x1 + x2) / 2}" y="${Y + 40}" style="fill:${c}">${esc(clip(name, Math.max(x2 - x1 + 16, 40)))}</text>`;
    }
    // Links (with a wide invisible hit line for hover)
    pvLinks = [];
    let lastMs = 0, lastIdx = 0;
    for (let k = 1; k < nodes.length; k++) {
      const n = nodes[k], quiet = n.kind === 'silent' || nodes[k - 1].kind === 'silent' || n.ms == null;
      const delta = n.ms != null ? Math.max(0, n.ms - lastMs) : null;
      const sev = delta == null ? 'silent' : delta >= PATH_HIGH ? 'bad' : delta >= PATH_HIGH / 2 ? 'warn' : 'ok';
      pvLinks.push({ from: nodes[lastIdx], to: n, delta, sev });
      const li = pvLinks.length - 1;
      const silentLink = quiet && n.ms == null;
      // Healthy links glow in their network's colour; slow ones amber / red.
      const col = silentLink ? '' : sev === 'ok' ? hue.get(n.key) || '#94a3b8' : sev === 'warn' ? '#fbbf24' : '#f43f5e';
      const seg = `x1="${xs[k - 1]}" y1="${Y}" x2="${xs[k]}" y2="${Y}"`;
      if (!silentLink) out += `<line class="pv-glow" ${seg} style="stroke:${col};--i:${k}"/>`;
      out += `<line class="pv-link pv-l-${silentLink ? 'silent' : sev}${silentLink ? '' : ' pv-draw'}" ${seg} pathLength="1" style="--i:${k}${silentLink ? '' : ';stroke:' + col}"/>`
        + `<line class="pv-hit" data-link="${li}" ${seg}/>`;
      // Packets in flight along the link, slower where it adds delay; on a link
      // into a hop with loss, every other packet fades out halfway - dropped.
      if (!silentLink) {
        const dur = Math.min(3, 0.7 + (delta || 0) / 25).toFixed(2), begin = (k * 0.09 + 0.4).toFixed(2);
        const lossyTo = n.lossEff > 0 && n.lossEff < 100;
        for (let q = 0; q < 2; q++) {
          const b = (+begin + q * dur / 2).toFixed(2);
          out += `<g class="pv-pkt" style="color:${col}"><circle r="5" class="pv-pkt-h"/><circle r="2.2"/>`
            + `<animateMotion dur="${dur}s" begin="${b}s" repeatCount="indefinite" path="M${xs[k - 1]},${Y} L${xs[k]},${Y}"/>`
            + (lossyTo && q === 1 ? `<animate attributeName="opacity" values="1;1;0;0" keyTimes="0;0.45;0.6;1" dur="${dur}s" begin="${b}s" repeatCount="indefinite"/>` : '')
            + '</g>';
        }
      }
      if (n.ms != null) {
        if (sev === 'warn' || sev === 'bad') out += `<text class="pv-lat pv-l-${sev}" x="${(xs[lastIdx] + xs[k]) / 2}" y="${Y - 12}">+${delta.toFixed(0)} ms</text>`;
        lastMs = n.ms; lastIdx = k;
      }
    }
    // Nodes
    pvNodes = nodes;
    nodes.forEach((n, k) => {
      const x = xs[k], c = hue.get(n.key), lossy = n.lossEff != null && n.lossEff > 0 && n.lossEff < 100;
      out += `<g class="pv-node pv-${n.kind}${lossy ? ' pv-lossy' : ''}" data-node="${k}" tabindex="0" style="--i:${k}">`;
      if (n.kind === 'dst') out += `<circle class="pv-ping" cx="${x}" cy="${Y}" r="10"/><circle class="pv-ping pv-ping2" cx="${x}" cy="${Y}" r="10"/>`;
      out += `<circle class="pv-hit" cx="${x}" cy="${Y}" r="${Math.max(10, Math.min(16, GAP / 2))}"/>`;
      if (n.kind === 'src') out += `<rect class="pv-shape" x="${x - 9}" y="${Y - 9}" width="18" height="18" rx="4"/>`;
      else if (n.kind === 'dst') out += `<circle class="pv-shape" cx="${x}" cy="${Y}" r="10"/><circle class="pv-core" cx="${x}" cy="${Y}" r="4"/>`;
      else if (n.kind === 'silent') out += `<circle class="pv-shape" cx="${x}" cy="${Y}" r="5"/>`;
      else out += `<circle class="pv-shape" cx="${x}" cy="${Y}" r="6.5" style="stroke:${lossy ? '' : c}"/>`;
      if (n.slow) out += `<circle class="pv-slow" cx="${x}" cy="${Y}" r="11"/>`;
      if (lossy) out += `<text class="pv-loss" x="${x}" y="${Y - 13}">${Math.round(n.lossEff)}%</text>`;
      out += '</g>';
    });
    // Agent and target labels, ThousandEyes style
    const x0 = xs[0], xN = xs[xs.length - 1];
    out += `<text class="pv-agent" x="${x0 - 16}" y="${Y - 2}" text-anchor="end">${esc(clip(probeName, LEFT - 22))}</text>`
      + `<text class="pv-agent-s" x="${x0 - 16}" y="${Y + 11}" text-anchor="end">${esc(clip('Agent · ' + (r.probe.network || ''), LEFT - 22))}</text>`
      + `<text class="pv-target" x="${xN + 18}" y="${Y - 2}">${esc(clip(r.target.host, RIGHT - 22))}</text>`
      + `<text class="pv-target-s" x="${xN + 18}" y="${Y + 11}">${esc(clip(r.target.ip || '', RIGHT - 22))}</text>`;
    return out + '</svg>';
  }

  /** The hover card for a node or link of the path visualization. */
  function pvTipHtml(el) {
    const row = (k, v, cls) => (v == null || v === '' ? '' : `<dt>${k}</dt><dd${cls ? ` class="${cls}"` : ''}>${v}</dd>`);
    if (el.dataset.link != null) {
      const L = pvLinks[+el.dataset.link];
      if (!L) return '';
      const name = (n) => esc(n.kind === 'src' ? 'Agent' : n.kind === 'dst' ? 'Target' : n.kind === 'silent' ? 'No reply' : `Hop ${n.n}`);
      return `<b>Link</b><span>${name(L.from)} → ${name(L.to)}</span><dl>`
        + row('Link delay', L.delta != null ? `+${L.delta.toFixed(1)} ms` : 'unknown (hops not answering)', L.sev === 'bad' ? 'bad' : L.sev === 'warn' ? 'warn' : '')
        + row('Latency at end', L.to.ms != null ? `${L.to.ms.toFixed(1)} ms` : null) + '</dl>';
    }
    const n = pvNodes[+el.dataset.node];
    if (!n) return '';
    if (n.kind === 'silent') return `<b>No reply</b><span>${n.count ? `Hops ${n.n}–${n.nTo}` : `Hop ${n.n}`}</span>`
      + '<p>These routers forward traffic but don’t answer traces. Common, and harmless on its own.</p>';
    const lossy = n.lossEff > 0 && n.lossEff < 100;
    return `<b>${esc(n.kind === 'src' ? 'Agent · ' + n.label : n.label)}</b>`
      + `<span>${esc(n.kind === 'src' ? 'Globalping probe' : n.kind === 'dst' ? 'Target' : 'Hop ' + n.n)}${n.ip && n.ip !== n.label ? ' · ' + esc(n.ip) : ''}</span><dl>`
      + row('Network', n.org ? esc(n.org) + (n.asn ? ` (AS${n.asn})` : '') : n.asn ? 'AS' + n.asn : null)
      + row('Location', n.sub ? esc(n.sub) : null)
      + row('Latency', n.kind !== 'src' && n.ms != null ? `${n.ms.toFixed(1)} ms` : null)
      + row('Loss', n.kind !== 'src' && n.lossEff != null ? `${Math.round(n.lossEff)}%` : null, lossy ? 'bad' : '')
      + '</dl>'
      + (n.slow ? `<p>This router took ${n.avg.toFixed(0)} ms to answer the trace itself, but later hops answer faster, so traffic through it isn’t delayed.</p>` : '')
      + (n.replyLoss ? `<p>${Math.round(n.loss)}% of its trace replies went missing, but later hops lost nothing - it’s rate-limiting replies, not dropping traffic.</p>` : '');
  }
  // One delegated handler: hover with a mouse, tap or gesture-pinch to pin.
  // The card lives on the page (not inside the path card, which clips), placed
  // above the node - or below it when there's no room above.
  const pvTip = document.createElement('div');
  pvTip.className = 'pv-tip'; pvTip.hidden = true;
  document.body.appendChild(pvTip);
  function pvTipAt(target) {
    const el = target && target.closest && target.closest('.pc-viz [data-node], .pc-viz [data-link]');
    pathBody.querySelectorAll('.pv-on').forEach((q) => q.classList.remove('pv-on'));
    const html = el && !pathCard.hidden ? pvTipHtml(el) : '';
    if (!html) { pvTip.hidden = true; return; }
    el.classList.add('pv-on');
    pvTip.innerHTML = html;
    pvTip.hidden = false;
    // Screen pixels here; the tip itself is zoomed (UIZ), so convert on the way in.
    const eb = el.getBoundingClientRect(), tw = pvTip.offsetWidth * UIZ, th = pvTip.offsetHeight * UIZ;
    const cx = eb.left + eb.width / 2;
    pvTip.style.left = Math.max(8, Math.min(innerWidth - tw - 8, cx - tw / 2)) / UIZ + 'px';
    pvTip.style.top = (eb.top - th - 10 >= 8 ? eb.top - th - 10 : eb.bottom + 10) / UIZ + 'px';
  }
  // Soft fade at whichever edge of the body has more to scroll.
  function pcFade() {
    const b = pathBody, more = b.scrollHeight - b.clientHeight;
    b.style.setProperty('--ft', more > 2 && b.scrollTop > 2 ? '22px' : '0px');
    b.style.setProperty('--fb', more > 2 && b.scrollTop < more - 2 ? '22px' : '0px');
  }
  pathBody.addEventListener('scroll', () => { pcFade(); pvTipAt(null); }, { passive: true });
  pathBody.addEventListener('toggle', () => requestAnimationFrame(pcFade), true);   // "Hop details" opened / closed
  window.addEventListener('resize', pcFade);
  pathBody.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') pvTipAt(e.target); });
  pathBody.addEventListener('pointerleave', () => pvTipAt(null));
  pathBody.addEventListener('click', (e) => pvTipAt(e.target));

  function showPath(p, r) {
    const scopeTxt = { isp: `on ${r.room.org || 'your ISP'} (same ISP as this room)`, city: `in ${r.room.city} (same city)`, country: `in ${r.room.country}`, any: 'elsewhere' }[r.scope];
    const last = r.hops[r.hops.length - 1];
    pathMeta.innerHTML = `${esc(r.target.host)} &middot; ${esc(r.target.ip || '')} &middot; `
      + `MTR (TCP 443) from a Globalping probe in ${esc([r.probe.city, r.probe.state].filter(Boolean).join(', '))} &mdash; ${esc(scopeTxt)}`
      + (last && last.ms != null ? ` &middot; <b>end to end ~${Math.round(last.ms)} ms over ${r.hops.length} hops</b>` : '');
    pathBody.innerHTML = `<div class="pc-viz">${pathSvg(r, pathBody.clientWidth)}</div>`
      + '<details class="pc-details"><summary>Hop details</summary>'
      + '<table class="pc-hops"><tr><th>#</th><th>hop</th><th>network</th><th>where</th><th>latency</th><th>loss</th></tr>'
      + r.hops.map((h) => `<tr class="${h.ip ? '' : 'pc-silent'}"><td>${h.n}</td>`
        + `<td title="${esc(h.ip || '')}">${esc(h.host || h.ip || '* (no reply)')}</td>`
        + `<td>${h.asn ? 'AS' + h.asn + ' ' : ''}${esc(h.org || '')}</td><td>${esc([h.city, h.country].filter(Boolean).join(', '))}</td>`
        + `<td>${h.ms != null ? h.ms.toFixed(1) + ' ms' : '-'}${h.slowReply ? `<span class="pc-raw" title="The router itself took ${h.avg.toFixed(0)} ms to answer the trace">replies ${h.avg.toFixed(0)}</span>` : ''}</td>`
        + `<td class="${h.lossEff > 0 && h.lossEff < 100 ? 'pc-loss' : ''}">${h.lossEff != null ? Math.round(h.lossEff) + '%' : '-'}${h.replyLoss ? `<span class="pc-raw" title="${Math.round(h.loss)}% of trace replies from this router went missing, but later hops lost nothing">${Math.round(h.loss)}% replies</span>` : ''}</td></tr>`).join('')
      + '</table><div class="pc-note">Routers answer traces on a slow, low-priority path. A hop can\'t really be slower than the hops after it, and loss only counts if it carries on to later hops - so latency and loss here are what traffic passing <i>through</i> each hop sees; the router\'s own reply time or reply loss is shown in grey when it differs.</div></details>';
    // Globe: probe -> located hops -> service, keeping each point's latency and
    // loss so segments and rings use the same colours as the diagram.
    const pts = [{ lon: r.probe.lon, lat: r.probe.lat, label: r.probe.city || 'probe', kind: 'start', avg: 0, loss: 0 }];
    for (const h of r.hops) {
      if (h.lat == null) continue;
      const prev = pts[pts.length - 1];
      if (d3.geoDistance([prev.lon, prev.lat], [h.lon, h.lat]) * 6371 < 40) {
        if (h.ms != null) prev.avg = h.ms;
        if (h.lossEff > 0 && h.lossEff < 100) prev.loss = Math.max(prev.loss || 0, h.lossEff);
        continue;
      }
      pts.push({ lon: h.lon, lat: h.lat, label: h.city || '', avg: h.ms, loss: h.lossEff > 0 && h.lossEff < 100 ? h.lossEff : 0 });
    }
    const end = pts[pts.length - 1];
    end.kind = 'end';
    end.label = (end.label ? end.label + ' · ' : '') + probeLabel(p);
    if (last && last.ms != null) end.avg = last.ms;
    S.path = { pts };
    requestAnimationFrame(pcFade);
    const lossy = r.hops.filter((h) => h.ip && h.lossEff > 0 && h.lossEff < 100);
    const slowLink = r.hops.reduce((best, h, i) => {
      const prev = r.hops.slice(0, i).reverse().find((q) => q.ms != null);
      const d = h.ms != null && prev ? h.ms - prev.ms : 0;
      return d > (best ? best.d : PATH_HIGH) ? { d, h } : best;
    }, null);
    const at = (h) => (h && h.city ? ' near ' + h.city : '');
    const ms = last && last.ms != null ? Math.round(last.ms) : null;
    // Cloud mode builds it from clips: "Zoom is about" + "twelve" + "milliseconds away." + how the path looks.
    if (ms != null) {
      tts(N && N.pathResult(probeLabel(p), ms, slowLink ? at(slowLink.h) : null, lossy.length ? at(lossy[0]) : null),
        [speechClip(['path', 'lead', p.name]), speechClip(['num', String(numBucket(ms))]), speechClip(['path', 'ms']),
          speechClip(['path', slowLink ? 'slow' : lossy.length ? 'loss' : 'clean'])]);
    } else tts(N && N.pathNoAnswer(probeLabel(p)), [speechClip(['path', 'noAnswer', p.name])]);
    flyTo({ locations: pts.map((q) => ({ lon: q.lon, lat: q.lat })) }, 2700);   // a third slower than a normal flight
  }
  function drawPath(now, R) {
    if (!S.path) return;
    const pts = S.path.pts, k = Math.max(0.7, Math.min(1.6, R / 430));
    const COL = { 'pv-ok': '52,211,153', 'pv-warn': '251,191,36', 'pv-bad': '244,63,94' };
    ctx.save();
    ctx.lineCap = 'round';
    ctx.font = `700 ${Math.round(11 * k)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    let prevAvg = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      const delta = b.avg != null ? Math.max(0, b.avg - (a.avg != null ? a.avg : prevAvg)) : null;
      if (a.avg != null) prevAvg = a.avg;
      const rgb = COL[linkClass(delta)] || '148,163,184';
      for (const [w, al, dash] of [[6, 0.22, null], [2.2, 0.95, [7 * k, 7 * k]]]) {
        ctx.beginPath(); proj.arc([a.lon, a.lat], [b.lon, b.lat]);
        ctx.setLineDash(dash || []); ctx.lineDashOffset = -(now / 30) % 1000;
        ctx.strokeStyle = `rgba(${rgb},${al})`; ctx.lineWidth = w * k; ctx.stroke();
      }
      // Packets travelling the arc: a bright head with a short fading tail.
      const ip = d3.geoInterpolate([a.lon, a.lat], [b.lon, b.lat]);
      for (let c = 0; c < 2; c++) {
        const t0 = ((now / 1800 + i * 0.27 + c * 0.5) % 1);
        for (let tail = 0; tail < 5; tail++) {
          const t = t0 - tail * 0.025;
          if (t < 0) continue;
          const g = ip(t), sp = proj.point(g[0], g[1]);
          if (!sp) continue;
          ctx.fillStyle = tail ? `rgba(${rgb},${(0.5 - tail * 0.09).toFixed(2)})` : 'rgba(255,255,255,0.95)';
          ctx.beginPath(); ctx.arc(sp[0], sp[1], (tail ? 3 - tail * 0.4 : 3.2) * k, 0, 2 * Math.PI); ctx.fill();
        }
      }
      // Latency timer at the segment's midpoint.
      if (delta != null) {
        const m = d3.geoInterpolate([a.lon, a.lat], [b.lon, b.lat])(0.5), sm = proj.point(m[0], m[1]);
        if (sm) {
          const t = `+${Math.round(delta)} ms`, tw = ctx.measureText(t).width;
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(5,7,13,0.8)'; ctx.fillRect(sm[0] - tw / 2 - 5 * k, sm[1] - 9 * k, tw + 10 * k, 18 * k);
          ctx.fillStyle = `rgb(${rgb})`; ctx.fillText(t, sm[0], sm[1] + 0.5);
        }
      }
    }
    ctx.setLineDash([]);
    ctx.textAlign = 'left';
    ctx.font = `600 ${Math.round(12 * k)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
    for (const q of pts) {
      const s2 = proj.point(q.lon, q.lat);
      if (!s2) continue;
      const big = q.kind === 'start' || q.kind === 'end';
      ctx.fillStyle = q.kind === 'end' ? '#16bdeb' : q.kind === 'start' ? '#34d399' : '#cbd5e1';
      if (q.kind === 'start') ctx.fillRect(s2[0] - 6 * k, s2[1] - 6 * k, 12 * k, 12 * k);
      else { ctx.beginPath(); ctx.arc(s2[0], s2[1], (big ? 6 : 4) * k, 0, 2 * Math.PI); ctx.fill(); }
      if (q.loss > 0) {   // red ring on loss, pulsing gently
        const pr = (big ? 11 : 9) * k + Math.sin(now / 300) * 1.5 * k;
        ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = 2.5 * k;
        ctx.beginPath(); ctx.arc(s2[0], s2[1], pr, 0, 2 * Math.PI); ctx.stroke();
      }
      if (big && q.label) {
        const tw = ctx.measureText(q.label).width;
        ctx.fillStyle = 'rgba(5,7,13,0.75)'; ctx.fillRect(s2[0] + 12 * k, s2[1] - 10 * k, tw + 10 * k, 20 * k);
        ctx.fillStyle = '#e6edf7'; ctx.fillText(q.label, s2[0] + 17 * k, s2[1] + 0.5);
      }
    }
    ctx.restore();
  }
  document.getElementById('pathClose').addEventListener('click', () => { userInput(); closePath(); });
  // Hover a row's timeline: the check under the pointer - its time, response
  // time and answer - with a hairline marking it (the hour's summary below).
  const rnTip = document.createElement('div'), rnCur = document.createElement('div');
  rnTip.className = 'rn-tip'; rnCur.className = 'rn-cur'; rnTip.hidden = rnCur.hidden = true;
  document.body.append(rnTip, rnCur);
  const hideRnTip = () => { rnTip.hidden = rnCur.hidden = true; };
  rnRows.addEventListener('pointermove', (e) => {
    const svg = e.target.closest('.rn-spark'), row = svg && svg.closest('.svc[data-i]');
    const p = row && window.RoomNet && window.RoomNet.probes[+row.dataset.i];
    if (!p || !svg.dataset.t0 || e.pointerType === 'touch') return hideRnTip();
    const r = svg.getBoundingClientRect(), t0 = +svg.dataset.t0, t1 = +svg.dataset.t1;
    const t = t0 + ((e.clientX - r.left) / r.width) * (t1 - t0);
    let best = null;
    for (const x of p.samples) if (x.t >= t0 && (!best || Math.abs(x.t - t) < Math.abs(best.t - t))) best = x;
    if (!best) return hideRnTip();
    const cx = r.left + ((best.t - t0) / (t1 - t0)) * r.width;
    const when = new Date(best.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    const code = best.code ? `${best.code}${[401, 403, 407].includes(best.code) ? ' reachable' : best.code < 400 ? ' OK' : ''}` : (best.ms != null ? 'reachable' : '');
    const lvl = best.ms == null || best.code >= 500 ? 'bad' : best.ms >= ((window.RoomNet && window.RoomNet.SLOW_MS) || 200) ? 'bad'
      : best.ms >= ((window.RoomNet && window.RoomNet.GOOD_MS) || 80) || (best.code >= 400 && ![401, 403, 407].includes(best.code)) ? 'warn' : 'ok';
    rnTip.innerHTML = `<b>${esc(when)}</b> <span class="rt-${lvl}">${best.ms == null ? 'no reply' : Math.round(best.ms) + ' ms'}</span>`
      + (code ? ` <i>${esc(code)}</i>` : '') + `<small>${esc(svg.dataset.sum || '')}</small>`;
    rnTip.hidden = false; rnCur.hidden = false;
    rnCur.style.cssText = `left:${cx.toFixed(1)}px;top:${r.top.toFixed(1)}px;height:${r.height.toFixed(1)}px`;
    const tw = rnTip.offsetWidth, th = rnTip.offsetHeight;
    rnTip.style.left = Math.max(6, Math.min(innerWidth - tw - 6, cx - tw / 2)) + 'px';
    rnTip.style.top = Math.max(6, r.top - th - 8) + 'px';
  });
  rnRows.addEventListener('pointerleave', hideRnTip);

  // The gear on a service: settings mode for the section - that row's name
  // and the address this device checks open in a small editor, and every row
  // gets a grip to drag it into a new order. Done leaves settings mode.
  const servicesEl = document.getElementById('services'), svcDone = document.getElementById('svcDone');
  const probeEdit = document.getElementById('probeEdit');
  const peTitle = document.getElementById('peTitle'), peName = document.getElementById('peName'), peUrl = document.getElementById('peUrl'), peNote = document.getElementById('peNote');
  let peTerm = null, rnDrag = null;
  const setSvcEditing = (on) => {
    servicesEl.classList.toggle('editing', on);
    svcDone.hidden = !on;
    if (!on) closeProbeEdit();
  };
  function openProbeEdit(term, anchor) {
    const probes = (window.RoomNet && window.RoomNet.probes) || [];
    const p = probeFor(term, probes), { preset } = watchMatches(term);
    userInput(); sfx('tap');
    setSvcEditing(true);
    peTerm = term;
    peTitle.textContent = `${svcLabel(term, preset)} settings`;
    peName.value = svcLabel(term, preset); peName.placeholder = preset.label;
    peUrl.value = p ? p.url : ''; peUrl.disabled = !p;
    peNote.textContent = p && p.custom ? `Default address: ${p.defaultUrl}` : 'Checked from this device every 30 seconds. Use an https:// address. Drag the grips to reorder.';
    probeEdit.hidden = false;
    // Beside the row, to the left of the panel (all in the zoomed UI's units).
    const r = anchor.closest('.svc').getBoundingClientRect(), w = probeEdit.offsetWidth * UIZ, h = probeEdit.offsetHeight * UIZ;
    const left = Math.max(8, r.left - w - 10), top = Math.max(8, Math.min(innerHeight - h - 8, r.top - 6));
    probeEdit.style.left = (left / UIZ) + 'px'; probeEdit.style.top = (top / UIZ) + 'px';
    peName.focus(); peName.select();
  }
  function closeProbeEdit() { probeEdit.hidden = true; peTerm = null; }
  function saveProbeEdit(reset) {
    const term = peTerm;
    if (!term) return closeProbeEdit();
    const probes = (window.RoomNet && window.RoomNet.probes) || [];
    const p = probeFor(term, probes), { preset } = watchMatches(term);
    // Name: blank (or the default) means the default.
    const name = reset ? '' : peName.value.trim();
    if (name && name !== preset.label) svcNames[term] = name.slice(0, 32); else delete svcNames[term];
    try { localStorage.setItem(SVC_NAMES, JSON.stringify(svcNames)); } catch (_) { /* private mode */ }
    if (p) {
      let url = reset ? null : peUrl.value.trim();
      if (url && !/^[a-z]+:\/\//i.test(url)) url = 'https://' + url;
      if (url) {
        let u = null;
        try { u = new URL(url); } catch (_) { /* invalid */ }
        if (!u || u.protocol !== 'https:') { toast('Use a full https:// address', 'info'); peUrl.focus(); return; }
        url = u.href;
      }
      if ((url || p.defaultUrl) !== p.url) window.RoomNet.setUrl(probes.indexOf(p), url === p.defaultUrl ? null : url);
    }
    sfx('on');
    toast(reset ? `${preset.label}: back to the defaults` : `${svcLabel(term, preset)}: saved`, 'info');
    closeProbeEdit();
    renderRoomNet();
  }
  document.getElementById('peSave').addEventListener('click', () => saveProbeEdit(false));
  document.getElementById('peReset').addEventListener('click', () => saveProbeEdit(true));
  document.getElementById('peCancel').addEventListener('click', () => { sfx('close'); closeProbeEdit(); });
  [peName, peUrl].forEach((x) => x.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveProbeEdit(false); else if (e.key === 'Escape') closeProbeEdit(); }));
  probeEdit.addEventListener('pointerdown', (e) => e.stopPropagation());
  document.addEventListener('pointerdown', (e) => { if (!probeEdit.hidden && !e.target.closest('.svc-edit, .svc')) closeProbeEdit(); });
  svcDone.addEventListener('click', (e) => { e.stopPropagation(); userInput(); sfx('close'); setSvcEditing(false); });

  // Drag to reorder (settings mode): the row follows the finger and swaps
  // places as it passes a neighbour's middle; the order is saved on release.
  rnRows.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('.svc-grip');
    if (!grip || !servicesEl.classList.contains('editing')) return;
    e.preventDefault(); e.stopPropagation();
    const row = grip.closest('.svc');
    rnDrag = { row, y0: e.clientY, id: e.pointerId };
    row.classList.add('dragging');
    try { grip.setPointerCapture(e.pointerId); } catch (_) { /* synthetic events */ }
    userInput();
  });
  rnRows.addEventListener('pointermove', (e) => {
    if (!rnDrag) return;
    const { row } = rnDrag;
    let dy = e.clientY - rnDrag.y0;
    const prev = row.previousElementSibling, next = row.nextElementSibling;
    const h = row.getBoundingClientRect().height;
    if (next && dy > h / 2) { rnRows.insertBefore(next, row); rnDrag.y0 += next.getBoundingClientRect().height; dy = e.clientY - rnDrag.y0; }
    else if (prev && dy < -h / 2) { rnRows.insertBefore(row, prev); rnDrag.y0 -= prev.getBoundingClientRect().height; dy = e.clientY - rnDrag.y0; }
    row.style.transform = `translateY(${(dy / UIZ).toFixed(1)}px)`;
  });
  const endDrag = () => {
    if (!rnDrag) return;
    rnDrag.row.classList.remove('dragging'); rnDrag.row.style.transform = '';
    rnDrag = null;
    const order = [...rnRows.querySelectorAll('.svc')].map((x) => x.dataset.term);
    if (order.join() !== CFG.watch.join()) {
      CFG.watch = order;
      try { localStorage.setItem(SVC_ORDER, JSON.stringify(order)); } catch (_) { /* private mode */ }
      sfx('tap');
    }
    renderRoomNet();
  };
  rnRows.addEventListener('pointerup', endDrag);
  rnRows.addEventListener('pointercancel', endDrag);

  [rnRows, rnStrip].forEach((elx) => elx.addEventListener('click', (e) => {
    const ed = e.target.closest('.svc-edit');
    if (ed) { e.stopPropagation(); openProbeEdit(ed.dataset.edit, ed); return; }
    if (e.target.closest('.svc-grip')) return;
    // In settings mode a tap on a row edits it, instead of tracing the path.
    const sv = e.target.closest('.svc[data-term]');
    if (sv && servicesEl.classList.contains('editing')) { e.stopPropagation(); openProbeEdit(sv.dataset.term, sv); return; }
    // A row opens the path trace to that service.
    const t = e.target.closest('[data-i]');
    const probes = window.RoomNet && window.RoomNet.probes;
    if (t && probes) openPath(probes[+t.dataset.i]);
  }));

  /** End of the data's 24 h window: when it was published (or now). */
  function dataNow() {
    const g = S.data && Date.parse(S.data.generatedAt);
    return g && isFinite(g) ? Math.min(Date.now(), g) : Date.now();
  }

  function renderTimeline() {
    const svg = el.timeline;
    // The window ends when the data was published, not "now": if refreshes
    // ever stall, the last 24 hours of data still fill the timeline.
    // It spans the panel's time window (1, 6, 12 or 24 hours), with bins
    // sized to suit: 2, 10, 15 or 30 minutes.
    const W = 1000, H = 100, now = dataNow(), span = S.windowH * 3600e3;
    const BINS = { 1: 30, 6: 36, 12: 48, 24: 48 }[S.windowH] || 48;
    const bins = Array.from({ length: BINS }, () => ({ network: 0, application: 0 }));
    for (const o of S.outages) {
      if (!inRegion(o)) continue;
      const i = Math.floor((o.start - (now - span)) / (span / BINS));
      if (i >= 0 && i < BINS) bins[i][o.kind]++;
    }
    const max = Math.max(1, ...bins.map((b) => b.network + b.application));
    const bw = W / BINS;
    // While scrubbing, bars near the scrub time stay bright and the rest fade.
    const near = (i) => S.timeFocus == null
      || Math.abs((now - span) + (i + 0.5) * (span / BINS) - S.timeFocus) <= scrubWin() + span / BINS / 2;
    let out = '';
    bins.forEach((b, i) => {
      const hn = (b.network / max) * (H - 6), ha = (b.application / max) * (H - 6);
      const x = (i * bw + 1.5).toFixed(1), w = (bw - 3).toFixed(1);
      const op = near(i) ? '.85' : '.25';
      if (hn) out += `<rect x="${x}" y="${(H - hn).toFixed(1)}" width="${w}" height="${hn.toFixed(1)}" rx="2" fill="${COLORS.network}" opacity="${op}"/>`;
      if (ha) out += `<rect x="${x}" y="${(H - hn - ha).toFixed(1)}" width="${w}" height="${ha.toFixed(1)}" rx="2" fill="${COLORS.application}" opacity="${op}"/>`;
      if (!hn && !ha) out += `<rect x="${x}" y="${H - 2}" width="${w}" height="2" rx="1" fill="rgba(148,163,184,.18)"/>`;
    });
    if (S.selected && S.timeFocus == null) {
      const x = ((S.selected.start - (now - span)) / span) * W;
      out += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="-4" y2="${H}" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke"/>`
        + `<circle cx="${x.toFixed(1)}" cy="-4" r="5" fill="#fff"/>`;
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = out;
    // Clock times (this screen's timezone) midway between the axis marks.
    // Midnight and noon (this screen's time) called out across the bars: a
    // dashed line and a small label, so the time of day reads at a glance.
    const marks = [], d0 = new Date(now - span);
    d0.setMinutes(0, 0, 0); d0.setHours(d0.getHours() < 12 ? 0 : 12);
    for (let t = d0.getTime(); t <= now; t += 12 * 3600e3) {
      const d = new Date(t);
      if (t <= now - span || (d.getHours() !== 0 && d.getHours() !== 12)) continue;   // (DST shifts: skip)
      marks.push({ f: (t - (now - span)) / span, noon: d.getHours() === 12 });
    }
    document.getElementById('tlMarks').innerHTML = marks.map((m) => `<span class="tl-mark${m.noon ? ' noon' : ''}" style="left:${(m.f * 100).toFixed(2)}%">`
      + `<b>${m.noon ? '\u2600 Noon' : '\u263E Midnight'}</b></span>`).join('');
    // An axis time that would sit under a midnight/noon label steps aside.
    document.querySelectorAll('.tl-axis span').forEach((el, i) => {
      el.style.visibility = marks.some((m) => Math.abs(m.f - i / 4) < 0.08) ? 'hidden' : '';
    });
    document.getElementById('tlClock1').textContent = fmtTime(now - span * 0.75);
    document.getElementById('tlClock2').textContent = fmtTime(now - span * 0.25);
    const ago = (h) => (h >= 1 ? `${h}h` : `${Math.round(h * 60)}m`);
    document.getElementById('tlStart').textContent = `${ago(S.windowH)} ago`;
    document.getElementById('tlMid').textContent = ago(S.windowH / 2);
  }

  // ── Timeline scrubbing ───────────────────────────────────────────────────
  // Drag (or tap) along the timeline: a line + time label follow the finger,
  // the globe and bars dim everything that didn't start near that time, and
  // releasing selects the outage nearest to it.
  // "Near" a scrubbed time: 30 minutes on the 24-hour view, scaled down with
  // the time window (about 2 minutes on the 1-hour view).
  const scrubWin = () => Math.max(2 * 60e3, 30 * 60e3 * S.windowH / 24);
  const tlChart = document.getElementById('tlChart'), tlScrub = document.getElementById('tlScrub'), tlLabel = document.getElementById('tlScrubLabel');
  let scrubbing = false;
  function scrubTimeAt(clientX) {
    const r = el.timeline.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    const span = S.windowH * 3600e3;
    return { t: dataNow() - span + f * span, x: clientX - tlChart.getBoundingClientRect().left };
  }
  function nearestOutage(t) {
    let best = null, bd = Infinity;
    for (const o of S.outages) {
      if (!outageVisible(o)) continue;
      const d = Math.abs(o.start - t);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  function scrubTo(clientX) {
    const { t, x } = scrubTimeAt(clientX);
    S.timeFocus = t;
    // Start drifting toward the nearest outage (keeping any current velocity).
    const target = nearestOutage(t);
    if (target) {
      const fr = framing(target);
      S.follow = S.follow || { vlon: 0, vlat: 0, vz: 0 };
      S.follow.lon = fr.lon; S.follow.lat = fr.lat; S.follow.zoom = fr.zoom;
    }
    const count = S.outages.filter((o) => outageVisible(o) && Math.abs(o.start - t) <= scrubWin()).length;
    const n = nearestOutage(t);
    tlScrub.hidden = false;
    const xl = x / UIZ;   // inside the zoomed timeline
    tlScrub.style.left = xl + 'px';
    tlLabel.textContent = `${new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} ${fmtTime(t)} \u00B7 ${count} outage${count === 1 ? '' : 's'}`
      + (n && Math.abs(n.start - t) <= scrubWin() ? ` \u00B7 ${n.name}${locsOf(n)[0] ? ', ' + locsOf(n)[0].label : ''}` : '');
    // Keep the label on screen near the ends; the line itself stays exact.
    const cw = tlChart.clientWidth, lw = tlLabel.offsetWidth;
    const shift = Math.max(lw / 2 - xl, Math.min(0, cw - xl - lw / 2));
    tlLabel.style.transform = `translateX(calc(-50% + ${shift}px))`;
    renderTimeline();
  }
  tlChart.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.tl-win')) return;   // the time-window button, not a scrub
    scrubbing = true; userInput();
    S.flight = null; S.spin = null; S.vel.lon = S.vel.lat = 0;
    S.follow = { vlon: 0, vlat: 0, vz: 0, lon: null };
    try { tlChart.setPointerCapture(e.pointerId); } catch (_) { /* */ }
    scrubTo(e.clientX);
  });
  tlChart.addEventListener('pointermove', (e) => { if (scrubbing) { S.lastInput = performance.now(); scrubTo(e.clientX); } });
  const endScrub = (e) => {
    if (!scrubbing) return;
    scrubbing = false;
    const { t } = scrubTimeAt(e.clientX);
    S.timeFocus = null;
    S.follow = null;   // the fly-to takes over from wherever the drift got to
    tlScrub.hidden = true;
    const n = nearestOutage(t);
    if (n) { closePath(); select(n); } else renderTimeline();
  };
  tlChart.addEventListener('pointerup', endScrub);
  tlChart.addEventListener('pointercancel', endScrub);

  let toastTimer = 0;
  /** high: near the top edge (speech messages) rather than under the header. */
  function toast(msg, kind, high) {
    el.toast.textContent = msg; el.toast.hidden = false;
    el.toast.classList.toggle('info', kind === 'info');
    el.toast.classList.toggle('high', !!high);
    el.toast.style.animation = 'none'; void el.toast.offsetWidth; el.toast.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.toast.hidden = true; }, 6000);
  }

  // ── Data ─────────────────────────────────────────────────────────────────
  function dataUrls() {
    const urls = [];
    if (qs.get('data')) urls.push(qs.get('data'));
    // On GitHub Pages (<owner>.github.io/<repo>/) read the data branch straight
    // from raw.githubusercontent.com, which - unlike ThousandEyes - allows CORS.
    const m = location.hostname.match(/^([^.]+)\.github\.io$/i);
    if (m) {
      const owner = m[1];
      const seg = location.pathname.split('/').filter(Boolean)[0];
      const repo = seg && !/\.html?$/.test(seg) ? seg : `${owner}.github.io`;
      urls.push(`https://raw.githubusercontent.com/${owner}/${repo}/data/outages.json`);
    }
    urls.push('data/outages.json');   // snapshot shipped with the app
    return urls;
  }

  async function loadData() {
    let lastErr;
    for (const u of dataUrls()) {
      try {
        const res = await fetch(u + (u.includes('?') ? '&' : '?') + 't=' + Math.floor(Date.now() / 60000), { cache: 'no-store' });
        if (!res.ok) throw new Error(`${u}: HTTP ${res.status}`);
        const json = await res.json();
        if (!json || !Array.isArray(json.network)) throw new Error(`${u}: unexpected format`);
        S.dataUrl = u;   // the pre-rendered speech sits next to it (speech/)
        return json;
      } catch (e) { lastErr = e; console.warn('[outages]', e.message || e); }
    }
    throw lastErr || new Error('No data source available');
  }

  function ingest(json) {
    const nowMs = Date.now();
    const latest = json.latestRoundId || Math.floor(Date.parse(json.generatedAt) / 1000);
    const prevSelId = S.selected && S.selected.id;
    const firstLoad = !S.data;
    S.data = json;
    S.outages = [...json.network, ...json.application].map((o) => ({
      ...o,
      ageMin: (nowMs - o.start) / 60000,
      // Still in progress if its last bad round is the latest (or previous) one.
      active: o.endRound >= latest - 300,
      // Per-location values the renderer would otherwise recompute every frame.
      locations: (o.locations || []).filter((l) => isFinite(l.lat) && isFinite(l.lon))
        .map((l) => ({ ...l, v: unitVec(l.lon, l.lat), label: String(l.name).split(',')[0] })),
    })).filter((o) => o.locations.length);
    S.outages.forEach((o) => { o.byWeight = o.locations.slice().sort((a, b) => b.n - a.n); });
    S.drawOrder = S.outages.slice().sort((a, b) => a.start - b.start);

    const fresh = S.outages.filter((o) => !S.seen.has(o.id));
    S.outages.forEach((o) => S.seen.add(o.id));
    S.selected = prevSelId ? S.outages.find((o) => o.id === prevSelId) || null : null;

    const gen = new Date(json.generatedAt);
    S.updatedT = gen.getTime(); showUpdated();

    renderStats(); renderList(); renderTimeline(); renderRoomNet();

    // Something new since the last refresh: call it out and go there.
    if (!firstLoad && fresh.length) {
      const o = fresh.sort((a, b) => b.start - a.start)[0];
      toast(`New ${o.kind} outage: ${o.name} · ${o.locations[0].name}`);
      if (FXI) FXI.newOutage(o);
      sfx('alert');
      if (now() - S.lastInput > 10000 || S.touring) { select.quiet = true; select(o, { fromTour: S.touring }); select.quiet = false; }
      speakOutage(o, true);
    }
  }

  async function refresh() {
    try {
      ingest(await loadData());
      if (cloudMode()) loadSpeechManifest();   // the clips that match this data
      if (!el.error.dataset.diag) el.error.hidden = true;
    } catch (e) {
      console.error(e);
      if (!S.data) { el.error.textContent = 'Could not load outage data. Retrying…'; el.error.hidden = false; }
    }
  }

  /** WebGL gets the 50m Natural Earth data: vector coastlines and borders stay
   *  sharp at any zoom, and the GPU draws ~80k segments without noticing. */
  async function loadGLWorld() {
    if (!glr) return;
    let world;
    try { world = await (await fetch('vendor/countries-50m.json')).json(); } catch (e) { reportError(e, 'world map 50m'); return; }
    glTry('world', () => {
      const r = glr.setWorld({
        land: topojson.feature(world, world.objects.land),
        coast: topojson.mesh(world, world.objects.land),
        borders: topojson.mesh(world, world.objects.countries, (a, b) => a !== b),
        texWidth: num('tex', /firefox/i.test(navigator.userAgent) ? 4096 : 8192),   // Firefox drops the 8192 land texture on some GPUs
      });
      S.texW = r.texW; S.segments = r.segments;
    });
  }

  async function loadWorld() {
    const world = await (await fetch(`vendor/countries-${CFG.detail}.json`)).json();
    S.land = topojson.feature(world, world.objects.land);
    S.borders = topojson.mesh(world, world.objects.countries, (a, b) => a !== b);

  }

  // ── Input ────────────────────────────────────────────────────────────────
  const now = () => performance.now();
  const pts = new Map();
  let pinch = 0, down = null, mid = null, lastTap = null;

  canvas.addEventListener('pointerdown', (e) => {
    userInput();
    S.flight = null;
    S.spin = null;   // grabbing the globe catches it mid-spin
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* */ }
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y); down = null; S.dragging = false;
      mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      return;
    }
    down = { x: e.clientX, y: e.clientY, t: now(), moved: false, lx: e.clientX, ly: e.clientY, lt: now() };
    S.dragging = true; S.vel.lon = S.vel.lat = 0;
  });

  // Mouse position over the globe, for weather on the city under it.
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') S.mouse = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerleave', () => { S.mouse = null; });
  canvas.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    userInput();
    if (pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) { bakeLean(); view.zoom = clampZoom(view.zoom * (d / pinch)); }
      pinch = d;
      // Moving both fingers together turns the globe too.
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (mid) rotateByPixels(m.x - mid.x, m.y - mid.y);
      mid = m;
      return;
    }
    if (!down) return;
    const dx = e.clientX - down.lx, dy = e.clientY - down.ly, dt = Math.max(1, now() - down.lt);
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true;
    const degPerPx = rotateByPixels(dx, dy);
    S.vel.lon += ((-dx * degPerPx) / dt - S.vel.lon) * 0.6; S.vel.lat += ((dy * degPerPx) / dt - S.vel.lat) * 0.6;
    capSpin();
    down.lx = e.clientX; down.ly = e.clientY; down.lt = now();
  });

  /** Manual zoom wins over lean-to-zoom: fold whatever the lean is adding into
   *  the view, then make the viewer's current distance the new zero. So after
   *  a pinch the globe stays exactly where the user put it, and leaning works
   *  relative to their new position. */
  function bakeLean() {
    const G = window.Glass;
    if (!G || !G.on) return;
    if (G.pose.z) view.zoom = clampZoom(view.zoom * Math.pow(2, G.pose.z * LEAN_ZOOM_GAIN));
    G.recalibrate();
  }

  function clampZoom(z) { return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z)); }

  /** Drag the surface under the finger: degrees per pixel shrink as you zoom in. */
  function rotateByPixels(dx, dy) {
    const degPerPx = 180 / (Math.PI * layout().base * view.zoom);
    view.lon = wrapLon(view.lon - dx * degPerPx);
    view.lat = clampLat(view.lat + dy * degPerPx);
    return degPerPx;
  }

  /** Animated zoom, optionally re-centring on a lon/lat. Reuses the flight path. */
  function zoomTo(z, centre) {
    const from = [view.lon, view.lat];
    const to = centre ? [centre[0], clampLat(centre[1])] : from;
    S.flight = { interp: d3.geoInterpolate(from, to), z0: view.zoom, z1: clampZoom(z), lift: 0, t0: now(), dur: 650 };
    S.vel.lon = S.vel.lat = 0;
  }

  function endPointer(e) {
    pts.delete(e.pointerId);
    if (pts.size < 2) { if (pinch) bakeLean(); pinch = 0; mid = null; }
    // Double tap: zoom in on that spot.
    if (down && !down.moved && e.type === 'pointerup') {
      const t = now();
      if (lastTap && t - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) {
        lastTap = null;
        const ll = proj.invert(e.clientX, e.clientY);
        bakeLean();
        zoomTo(view.zoom * 1.8, ll);
        sfx('zoom');
        down = null; S.dragging = false;
        return;
      }
      lastTap = { t, x: e.clientX, y: e.clientY };
    }
    if (down && !down.moved && e.type === 'pointerup') {
      // Tap on a city's weather (or its "Show forecast"): that place's forecast card.
      const wt = (S.wxTaps || []).find((h) => inBox({ x: e.clientX, y: e.clientY }, h.box));
      if (wt) {
        openWxCard({ lat: wt.loc.lat, lon: wt.loc.lon, name: wt.loc.label || String(wt.loc.name).split(',')[0] });
        down = null; S.dragging = false;
        return;
      }
      // Tap on this room's pin: show its card for a few seconds.
      const q = S.roomPt;
      if (q && Math.hypot(q.x - e.clientX, q.y - e.clientY) < 22) {
        S.roomPick = performance.now() + 8000;
        sfx('select');
        down = null; S.dragging = false;
        return;
      }
      S.roomPick = 0;
      // Tap on an earthquake: its card for a few seconds.
      const qh = quakeAt(e.clientX, e.clientY, 18);
      if (qh) {
        S.quakePick = { q: qh.q, until: performance.now() + 8000 };
        sfx('select');
        down = null; S.dragging = false;
        return;
      }
      S.quakePick = null;
      // Tap: the nearest internet outage, else a power county (when that
      // layer's on), else clear the selection.
      let bestNet = null, bestPwr = null, bdN = Infinity, bdP = Infinity;
      for (const h of S.hits) {
        const d = Math.hypot(h.x - e.clientX, h.y - e.clientY);
        if (d >= h.r) continue;
        if (h.pwr) { if (d < bdP) { bdP = d; bestPwr = h.pwr; } }
        else if (d < bdN) { bdN = d; bestNet = h.o; }
      }
      if (bestNet && bestPwr && bdP + 6 < bdN) openPowerCard(bestPwr);
      else if (bestNet) { closePowerCard(); select(bestNet); }
      else if (bestPwr) openPowerCard(bestPwr);
      else { closePowerCard(); select(null); }
    }
    if (down && now() - down.lt > 80) S.vel.lon = S.vel.lat = 0;   // held still before release: no flick
    else if (down) releaseFling();
    down = null; S.dragging = false;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); userInput(); S.flight = null;
    bakeLean();
    view.zoom = clampZoom(view.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.006 : 0.0015)));
  }, { passive: false });

  // Reset view (zoom is by pinch, double-tap, wheel, or leaning in with Glass mode).
  // Stop the browser itself from zooming the page on a pinch (Safari/WebKit gesture events).
  ['gesturestart', 'gesturechange'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault()));

  el.list.addEventListener('click', (e) => {
    const sortBtn = e.target.closest('[data-sort]');
    if (sortBtn) { e.stopPropagation(); userInput(); sfx('tap'); S.locSort = sortBtn.dataset.sort; renderList(); return; }
    const locRow = e.target.closest('.row.loc');
    if (locRow) {
      userInput();
      const g = S.locRows && S.locRows[+locRow.dataset.loc];
      if (!g) return;
      const o = g.outages.slice().sort((a, b) => (b.active - a.active) || (b.start - a.start))[0];
      select(o);
      // Frame the place itself, and ring it among the outage's locations.
      S.locPick = o.locations.find((l) => l.name === g.name) || null;
      zoomTo(Math.max(view.zoom, 2.4), [g.lon, g.lat]);
      return;
    }
    const row = e.target.closest('.row');
    if (!row) return;
    userInput();
    select(S.outages.find((o) => o.id === row.dataset.id) || null);
  });
  el.panel.addEventListener('pointerdown', userInput);

  // Time window toggle: 24 -> 1 -> 6 -> 12 -> 24 hours (remembered here).
  // Two buttons, one setting: in the Global Outages header and at the
  // top right of the timeline.
  const winBtns = [document.getElementById('winBtn'), document.getElementById('tlWinBtn')].filter(Boolean);
  const showWindow = () => { winBtns.forEach((b) => { b.textContent = windowLabel(S.windowH); b.dataset.h = String(S.windowH); }); showUpdated(); };
  showWindow();
  winBtns.forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    sfx('tap');
    userInput();
    S.windowH = WINDOWS[(WINDOWS.indexOf(S.windowH) + 1) % WINDOWS.length];
    try { localStorage.setItem('te-window', String(S.windowH)); } catch (_) { /* private mode */ }
    showWindow();
    if (S.selected && !outageVisible(S.selected)) select(null);
    renderStats(); renderList(); renderTimeline();
  }));

  // Region filter: the pill beside the time window shows the current choice;
  // tap it for a small menu - All, or tick the regions to show (with how many
  // outages each has in the window).
  const regionBtn = document.getElementById('regionBtn'), regionMenu = document.getElementById('regionMenu');
  const showRegion = () => { regionBtn.textContent = regionLabel(); regionBtn.dataset.on = S.regions ? '1' : ''; showUpdated(); };
  showRegion();
  function applyRegions() {
    try { localStorage.setItem('te-regions', JSON.stringify(S.regions ? [...S.regions] : null)); } catch (_) { /* private mode */ }
    showRegion();
    if (S.selected && !outageVisible(S.selected)) select(null);
    // Still showing: redo its card and framing for just the in-region places.
    else if (S.selected) { select.quiet = true; try { select(S.selected); } finally { select.quiet = false; } }
    renderStats(); renderList(); renderTimeline();
    renderRegionMenu();
  }
  function renderRegionMenu() {
    if (regionMenu.hidden) return;
    const count = (id) => S.outages.filter((o) => inWindow(o) && o.locations.some((l) => (l.region || (l.region = regionOf(l))) === id)).length;
    regionMenu.innerHTML = `<button class="rm-row rm-all${!S.regions ? ' on' : ''}" data-r="all"><i></i>All regions</button>`
      + REGIONS.map((r) => `<button class="rm-row${S.regions && S.regions.has(r.id) ? ' on' : ''}" data-r="${r.id}"><i></i>${esc(r.name)}<small>${count(r.id)}</small></button>`).join('');
  }
  regionBtn.addEventListener('click', (e) => {
    e.stopPropagation(); userInput(); sfx('tap');
    regionMenu.hidden = !regionMenu.hidden;
    if (!regionMenu.hidden) {
      renderRegionMenu();
      const r = regionBtn.getBoundingClientRect();
      regionMenu.style.top = ((r.bottom + 6) / UIZ) + 'px';
      regionMenu.style.right = (Math.max(8, innerWidth - r.right) / UIZ) + 'px';
    }
  });
  regionMenu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-r]');
    if (!b) return;
    e.stopPropagation(); userInput(); sfx('tap');
    const id = b.dataset.r;
    if (id === 'all') S.regions = null;
    else {
      const set = new Set(S.regions || []);
      if (set.has(id)) set.delete(id); else set.add(id);
      S.regions = set.size && set.size < REGIONS.length ? set : null;
    }
    applyRegions();
  });
  regionMenu.addEventListener('pointerdown', (e) => e.stopPropagation());
  document.addEventListener('pointerdown', (e) => { if (!regionMenu.hidden && !e.target.closest('#regionMenu, #regionBtn')) regionMenu.hidden = true; });

  // Filters: the Apps and Network totals are the buttons (tap the one that's
  // on again for all), plus a small All on the line between them.
  const filterEls = document.querySelectorAll('.stats [data-filter]');
  filterEls.forEach((c) => c.addEventListener('click', () => {
    sfx('tap');
    userInput();
    S.filter = c.dataset.filter === S.filter ? 'all' : c.dataset.filter;
    filterEls.forEach((x) => x.classList.toggle('on', x.dataset.filter === S.filter));
    document.querySelector('.stats').classList.toggle('filtered', S.filter !== 'all');
    if (S.selected && !outageVisible(S.selected)) select(null);
    renderList();
  }));

  el.cardClose.addEventListener('click', () => { userInput(); select(null); });
  document.getElementById('cardMoreBtn').addEventListener('click', () => {
    userInput(); sfx('tap');
    S.moreOpen = !S.moreOpen; renderMore(S.selected);
  });
  document.getElementById('cardMore').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rel],[data-ep]');
    const p = b && (b.dataset.ep != null ? S.moreEps && S.moreEps[+b.dataset.ep] : S.moreRel && S.moreRel[+b.dataset.rel]);
    if (!p) return;
    if (!outageVisible(p)) return;   // hidden by the current filters: shown, not opened
    userInput(); select(p);
  });
  const cardLoc = (e) => { const li = e.target.closest('[data-loc]'); return li ? S.cardLocList[+li.dataset.loc] : null; };
  el.cardLocs.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') S.locHover = cardLoc(e); });
  el.cardLocs.addEventListener('pointerleave', () => { S.locHover = null; });
  el.cardLocs.addEventListener('click', (e) => {
    const loc = cardLoc(e);
    if (!loc || !S.selected) return;
    userInput();
    const again = S.locPick === loc;
    S.locPick = again ? null : loc;
    el.cardLocs.querySelectorAll('[data-loc]').forEach((li) => li.classList.toggle('on', !again && S.cardLocList[+li.dataset.loc] === loc));
    sfx(again ? 'close' : 'select');
    // Zoom to that location; tapping it again goes back to the whole outage.
    flyTo(again ? S.selected : { locations: [loc] }, 1400);
  });
  el.tourBtn.addEventListener('click', () => {
    const on = !S.touring;
    sfx(on ? 'on' : 'off');
    S.lastInput = now();
    setTour(on);
    if (!on) S.lastInput = now();
    // Starting the tour with speech off: a small "Muted" note by the speaker
    // button, so it's clear the tour won't be narrated.
    if (on && window.Tts && !window.Tts.enabled) mutedHint();
  });
  function mutedHint() {
    const btn = document.getElementById('ttsBtn');
    if (!btn || btn.hidden) return;
    let tip = document.getElementById('mutedTip');
    if (!tip) { tip = document.createElement('div'); tip.id = 'mutedTip'; tip.className = 'muted-tip'; tip.textContent = 'Muted'; btn.appendChild(tip); }
    tip.classList.remove('show'); void tip.offsetWidth; tip.classList.add('show');
    clearTimeout(mutedHint.t);
    mutedHint.t = setTimeout(() => tip.classList.remove('show'), 2600);
  }

  // Redraw in the same task as the resize: a resized canvas is blank until it
  // is drawn again, and waiting for the next frame can show that as a flash.
  /** Resize and redraw in the same task, so the wiped canvas is never shown. */
  function resizeAndDraw() {
    resize();
    try {
      ctx.setTransform(S.pr, 0, 0, S.pr, 0, 0);
      if (!glr) drawSky();
      drawGlobe(performance.now(), layout());
    } catch (e) { /* the next frame will draw */ }
  }
  window.addEventListener('resize', resizeAndDraw);

  // The button column: centred vertically in the free space down the left,
  // between the title and the timeline, and never down into the outage card.
  // Wide screens only (narrow ones have their own spots in the CSS).
  const ctlEl = document.querySelector('.zoomctl');
  function placeCtl() {
    // Phones keep the CSS spot under the title: their card changes height with
    // every outage, which would keep nudging a centred column.
    if (matchMedia('(max-width: 900px)').matches) { ctlEl.style.top = ''; return; }
    const c = ctlEl.getBoundingClientRect();   // its height doesn't depend on top
    const brand = document.querySelector('.brand').getBoundingClientRect();
    const tl = document.querySelector('.timeline'), tlr = tl && tl.offsetParent ? tl.getBoundingClientRect() : null;
    const top0 = brand.bottom + 16, bottom0 = tlr ? tlr.top - 16 : innerHeight - 16;
    let top = top0 + Math.max(0, (bottom0 - top0 - c.height) / 2);
    const card = el.card.hidden ? null : el.card.getBoundingClientRect();
    if (card && card.height && top + c.height > card.top - 16) top = Math.max(top0, card.top - 16 - c.height);
    ctlEl.style.top = (top / UIZ).toFixed(1) + 'px';   // the column is zoomed with the UI
  }
  window.addEventListener('resize', placeCtl);
  if (window.ResizeObserver) new ResizeObserver(placeCtl).observe(el.card);
  new MutationObserver(placeCtl).observe(el.card, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(placeCtl).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  setTimeout(placeCtl, 0);

  // ── Glass mode controls ──────────────────────────────────────────────────
  const glassBtn = document.getElementById('glassBtn');
  const sheen = document.getElementById('sheen');
  const sheenGlare = sheen.querySelector('i');
  const camChip = document.getElementById('camChip');

  const swipeEl = document.getElementById('swipeHint');
  let swipeTimer = 0;
  function showSwipe(dir) {
    swipeEl.textContent = dir === 'left' ? '\u2190' : '\u2192';
    swipeEl.className = 'swipe-hint show ' + dir;
    clearTimeout(swipeTimer);
    swipeTimer = setTimeout(() => { swipeEl.className = 'swipe-hint'; }, 600);
  }

  function updateSheen() {
    if (!window.Glass || (!window.Glass.on && !sheen.classList.contains('on'))) return;
    const P = pose();
    // Reflections on glass drift WITH the viewer, against the scene behind it.
    // transform only: composited on the GPU, no full-screen repaint per frame.
    sheenGlare.style.transform = `translate3d(${(P.x * 30).toFixed(2)}vw, ${(-P.y * 25).toFixed(2)}vh, 0)`;
    camChip.classList.toggle('seen', !!P.seen);
  }

  if (window.Glass) {
    let camWasOn = false;
    window.Glass.onState((state, detail) => {
      if (state === 'face' || state === 'motion') { if (!camWasOn) sfx('camOn'); camWasOn = true; }
      else if (state === 'off') { if (camWasOn) sfx('camOff'); camWasOn = false; }
      else if (state === 'error') { sfx('error'); camWasOn = false; }
      // Render resolution follows the camera (1x while it's on).
      if (S.camOn !== camWasOn) S.camOn = camWasOn;
      const on = state === 'starting' || state === 'face' || state === 'motion';
      glassBtn.setAttribute('aria-pressed', String(on));
      glassBtn.classList.toggle('busy', state === 'starting');
      sheen.classList.toggle('on', state === 'face' || state === 'motion');
      camChip.hidden = !(state === 'face' || state === 'motion');
      setHud(state === 'face' || state === 'motion' ? 'dormant' : 'off');
      // The gesture guide opens with the camera; the palm hold (or ✕) closes it.
      // The gesture guide opens with the camera; an open palm (or the X) closes it.
      if (state === 'face' || state === 'motion') openGuide();
      else if (state === 'off' || state === 'error') { if (S.guideOpen) closeGuide(); }
      if (state === 'face') toast('Gestures Enabled', 'info');
      else if (state === 'motion') toast('Gestures Enabled', 'info');
      else if (state === 'error') toast(detail);
    });
    // Air swipe: spin the world three full turns in the swipe's direction,
    // launched hard and coasting to a stop exactly where it started.
    // Fist grab. One fist: the globe follows it, like dragging with a finger.
    // Two fists: their spacing zooms (apart = in) and their midpoint still
    // turns the globe. Hand results arrive at ~10-15 Hz, so movement is queued
    // and eased in per frame; letting go flings with the fist's last velocity.
    const GRAB_PAN = num('grabpan', 1.6);   // screen widths of drag per frame-width of fist travel
    let grabZoom0 = 1;
    // A fling too fast to track (see Glass.onSpin): spin the globe that way -
    // one turn, two for a really big throw - landing back where it was.
    if (window.Glass.onSpin) window.Glass.onSpin((sp) => {
      userInput();
      S.grab = null; S.dragging = false; S.grabTarget = null;
      sfx('whoosh');
      // Hand to the viewer's right -> the surface turns right (longitude falls).
      spinTurns(-sp.dir * (sp.dist > 0.55 ? 2 : 1));
    });
    window.Glass.onGrab((state, info) => {
      const now = performance.now();
      if (state === 'start' || state === 'mode') {
        if (state === 'start') {
          // A swipe spin or flight in progress hands over its motion as momentum.
          if (S.spin || S.flight) { S.spin = null; S.flight = null; S.vel.lon = S.vel.lat = 0; }
          userInput();
          S.grab = { lon: view.lon, lat: view.lat, vlon: 0, vlat: 0, t: now, every: 150 };
          S.dragging = true;
        }
        grabZoom0 = S.grabTarget || view.zoom;
        S.grabTarget = info.mode === 'zoom' ? grabZoom0 : null;
      } else if (state === 'move' && S.grab) {
        S.lastInput = now;
        const g = S.grab, gap = Math.max(30, now - g.t);
        if (gap > grabLate(g)) {
          // The fist is back after a gap: take hold again from where the globe
          // has coasted to, at its current speed - no snapping back.
          g.lon = view.lon; g.lat = view.lat; g.vlon = S.vel.lon; g.vlat = S.vel.lat;
        }
        g.every += (Math.min(400, gap) - g.every) * 0.3;
        if (info.rejected) {
          // Too fast to trust: carry on at the hand's last known speed.
          g.lon = wrapLon(g.lon + g.vlon * gap); g.lat = clampLat(g.lat + g.vlat * gap);
        } else {
          const degPerPx = 180 / (Math.PI * layout().base * view.zoom);
          const dLon = -info.dx * S.w * GRAB_PAN * degPerPx, dLat = info.dy * S.w * GRAB_PAN * degPerPx;
          g.lon = wrapLon(g.lon + dLon); g.lat = clampLat(g.lat + dLat);
          const sLon = dLon / gap, sLat = dLat / gap;
          // The hand clearly slowed or stopped: brake now (no smoothing), and if
          // the globe already carried on past it, settle there rather than be
          // pulled back - a hand on a real globe doesn't drag it backwards.
          const sp = Math.hypot(sLon, sLat), was = Math.hypot(g.vlon, g.vlat);
          if (sp < was * 0.35) {
            g.vlon = sLon; g.vlat = sLat;
            if (wrapLon(g.lon - view.lon) * S.vel.lon < 0) g.lon = view.lon;
            if ((g.lat - view.lat) * S.vel.lat < 0) g.lat = view.lat;
          } else {
            g.vlon += (sLon - g.vlon) * 0.6; g.vlat += (sLat - g.vlat) * 0.6;
          }
        }
        g.t = now;
        if (info.mode === 'zoom') S.grabTarget = clampZoom(grabZoom0 * Math.pow(info.ratio, 1.4));
      } else if (state === 'end') {
        // Let go: the globe simply keeps the momentum it has (see coast()).
        S.grab = null;
        S.dragging = false;
        S.grabTarget = null;
        releaseFling();
      }
      if (state === 'start') sfx('grab');
      if (state === 'end') { sfx('release'); setHud(window.Glass.armed ? 'ready' : 'dormant'); }
      else setHud(info.mode === 'zoom' ? 'zoom' : 'drag');
    });
    // Gesture mini-HUD (top centre): one badge that tells the whole story.
    //   dormant - camera on, gestures paused: grey hand, "Ready"
    //   hold    - palm being held: the ring fills
    //   ready   - armed: green hand, "Ready"
    //   drag / zoom - a fist grab in progress
    const gestureEl = document.getElementById('gesture');
    const gestureRing = document.getElementById('gestureRing');
    const gestureLabel = document.getElementById('gestureLabel');
    function setHud(state, progress) {
      if (state === 'off') { gestureEl.className = 'gesture'; return; }
      const cls = { dormant: 'dormant', hold: 'dormant holding', ready: 'ready', drag: 'ready active drag', zoom: 'ready active zoom',
        next: 'ready active pinch', prev: 'ready active pinch' }[state];
      gestureEl.className = 'gesture show ' + cls;
      gestureRing.style.strokeDashoffset = String(state === 'dormant' ? 100 : state === 'hold' ? 100 - (progress || 0) * 100 : 0);
      clearTimeout(setHud.t);
      if (state === 'next' || state === 'prev') {
        // A pinch flashes briefly, then the badge returns to Ready.
        setHud.t = setTimeout(() => setHud(window.Glass.armed ? 'ready' : 'dormant'), 800);
      }
      gestureLabel.textContent = state === 'next' ? 'Next' : state === 'prev' ? 'Previous' : state === 'drag' ? 'Drag'
        : state === 'zoom' ? `Zoom \u00D7${(S.grabTarget || view.zoom).toFixed(1)}`
        : state === 'ready' ? 'Ready' : 'Lift palm to activate';
    }
    // Gesture guide: opened from the "Tap here for Gesture Info" line under the
    // paused badge. The tour waits while it's open.
    const guide = document.getElementById('guide');
    const openGuide = () => { userInput(); if (guide.hidden) sfx('open'); guide.hidden = false; S.guideOpen = true; };
    const closeGuide = () => { if (!guide.hidden) sfx('close'); guide.hidden = true; S.guideOpen = false; userInput(); };
    document.getElementById('gestureInfoBtn').addEventListener('click', (e) => { e.stopPropagation(); openGuide(); });
    document.getElementById('guideClose').addEventListener('click', closeGuide);
    guide.addEventListener('click', (e) => { if (e.target === guide) closeGuide(); });
    window.Glass.onGesture((state, progress) => {
      if (state === 'hold') setHud('hold', progress);
      else if (state === 'armed') { sfx('ready'); setHud('ready'); if (S.guideOpen) closeGuide(); }
      else { if (state === 'paused') sfx('pause'); setHud('dormant'); }   // cancel / paused
      camChip.classList.toggle('armed', state === 'armed');
      if (state === 'armed' || state === 'paused') camChip.lastChild.textContent = state === 'armed' ? 'CAMERA \u00B7 GESTURES' : 'CAMERA';
    });
    // Pinch (experimental): right hand = next outage, left hand = previous,
    // in the same order as the outage list.
    if (window.Glass.onPinch) window.Glass.onPinch((hand) => {
      const list = S.outages.filter(outageVisible).slice().sort((a, b) => (b.active - a.active) || (b.start - a.start));
      if (!list.length) return;
      userInput();
      const i = list.indexOf(S.selected);
      const step = hand === 'right' ? 1 : -1;
      const next = i < 0 ? (step > 0 ? 0 : list.length - 1) : (i + step + list.length) % list.length;
      setHud(step > 0 ? 'next' : 'prev');
      sfx(step > 0 ? 'next' : 'prev');
      select(list[next]);
    });
    // Hand cursor (gestures v2): a translucent hand follows the open palm; its
    // centre dot is the pointer. A pinch clicks under the dot at once -
    // the same pointer events a finger tap makes, so every button, row, chip,
    // timeline and globe marker works. Hand results come ~6-15 times a second;
    // the cursor glides between them.
    const handCursor = document.getElementById('handCursor');
    // Each hand in view gets a silhouette drawn from its 21 tracked points: the
    // palm as one rounded shape and each finger as a rounded stroke through its
    // joints, all in one group so the overlaps merge into a single seamless
    // shadow. The dot rides the pointer hand.
    //
    // Motion: hand results arrive only ~6-15 times a second, so the cursor is
    // drawn slightly in the past and glides between the last two samples at
    // constant speed (snapshot interpolation, as network games do), timed by
    // each frame's CAPTURE time. If the next sample is late it carries on
    // briefly at the same speed, then waits. A light final smoothing rounds the
    // corners. ?handlag= (sample intervals, default 0.9) trades smoothness for
    // latency.
    const HC_LAG = num('handlag', 0.9), HC_EXTRAP = 0.35;
    const HC_SIZE = num('handsize', 140);
    // ?handviz=0: pointer dot only, no hand silhouettes.
    const HC_VIZ = qs.get('handviz') !== '0';
    // ?handalpha= sets how visible the silhouette is (default .035; grab/arming stay a touch stronger).
    if (qs.get('handalpha')) handCursor.style.setProperty('--hc-alpha', String(num('handalpha', 0.035)));
    // Drawing cost, for slow screens like the Desk Pro: each hand is its own
    // small layer, drawn around its palm centre and MOVED with a transform -
    // the GPU slides it, nothing is repainted. Only the finger shapes are
    // redrawn, and at most HC_SHAPE_HZ times a second (the camera only sees
    // them ~6-15 times a second anyway). No blur or blend modes: those are
    // recomputed over the globe every frame. The dot is a transformed layer too.
    const HC_SHAPE_HZ = 15;
    const SVGNS = 'http://www.w3.org/2000/svg';
    const hcDot = handCursor.querySelector('.hc-dot');
    const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
    const hc = { x: 0, y: 0, on: false, raf: 0, t: 0, hands: new Map(), latency: 150, every: 150, lastT: 0, shapeT: 0 };
    function hcHand(key) {
      let h = hc.hands.get(key);
      if (h) return h;
      const svg = document.createElementNS(SVGNS, 'svg');
      svg.setAttribute('class', 'hc-layer');
      svg.setAttribute('width', '1'); svg.setAttribute('height', '1');
      const g = document.createElementNS(SVGNS, 'g');
      g.setAttribute('class', 'hc-hand');
      svg.appendChild(g);
      const palm = document.createElementNS(SVGNS, 'polygon');
      palm.setAttribute('class', 'hc-palm');
      g.appendChild(palm);
      const fingers = FINGERS.map((_, i) => {
        const f = document.createElementNS(SVGNS, 'polyline');
        f.setAttribute('class', 'hc-finger' + (i === 0 ? ' hc-thumb' : i === 4 ? ' hc-pinky' : ''));
        g.appendChild(f);
        return f;
      });
      if (HC_VIZ) handCursor.insertBefore(svg, hcDot);
      h = { svg, g, palm, fingers, x: 0, y: 0, shape: null, buf: [], fresh: true };
      hc.hands.set(key, h);
      return h;
    }
    function hcFrame(t) {
      const dt = Math.min(100, t - (hc.t || t)); hc.t = t;
      const k = 1 - Math.exp(-dt / 35);
      const rt = performance.now() - hc.latency - hc.every * HC_LAG;   // render time, in capture-time terms
      const reshape = HC_VIZ && t - hc.shapeT >= 1000 / HC_SHAPE_HZ;
      if (reshape) hc.shapeT = t;
      for (const h of hc.hands.values()) {
        const b = h.buf, n = b.length;
        let A = b[Math.max(0, n - 2)], B = b[n - 1];
        for (let i = n - 1; i > 0; i--) if (b[i - 1].t <= rt) { A = b[i - 1]; B = b[i]; break; }
        const span = Math.max(1, B.t - A.t);
        const u = A === B ? 1 : Math.max(0, Math.min(1 + HC_EXTRAP, (rt - A.t) / span));
        const px = A.x + (B.x - A.x) * u, py = A.y + (B.y - A.y) * u;
        if (h.fresh2 !== false) { h.x = px; h.y = py; h.fresh2 = false; }
        h.x += (px - h.x) * k; h.y += (py - h.y) * k;
        if (h.primary) { hc.x = h.x; hc.y = h.y; }
        if (!HC_VIZ) continue;
        h.svg.style.transform = `translate3d(${h.x.toFixed(1)}px, ${h.y.toFixed(1)}px, 0)`;
        if (reshape || !h.shape) {
          const us = Math.min(1, u);   // the shape never extrapolates
          h.shape = A.shape.map((q, i) => [q[0] + (B.shape[i][0] - q[0]) * us, q[1] + (B.shape[i][1] - q[1]) * us]);
          const p = h.shape;
          const pt = (i) => `${(p[i][0] * HC_SIZE).toFixed(1)},${(p[i][1] * HC_SIZE).toFixed(1)}`;
          h.palm.setAttribute('points', [0, 1, 5, 9, 13, 17].map(pt).join(' '));
          FINGERS.forEach((f, i) => h.fingers[i].setAttribute('points', f.map(pt).join(' ')));
        }
      }
      hcDot.style.transform = `translate3d(${hc.x.toFixed(1)}px, ${hc.y.toFixed(1)}px, 0)`;
      S.handPt = { x: hc.x, y: hc.y, t };   // hover on the globe (the room pin)
      if (t - (hc.overT || 0) > 120) {   // what's under the dot, a few times a second
        hc.overT = t;
        handCursor.classList.toggle('over', !hc.grabbing && clickable(hc.x, hc.y));
      }
      hc.raf = hc.on ? requestAnimationFrame(hcFrame) : 0;
    }
    function clickable(x, y) {
      const elx = document.elementFromPoint(x, y);
      if (!elx) return false;
      if (elx === canvas) return S.hits.some((h) => Math.hypot(h.x - x, h.y - y) < h.r)
        || !!(S.roomPt && Math.hypot(S.roomPt.x - x, S.roomPt.y - y) < 22)
        || (S.wxTaps || []).some((h) => inBox({ x, y }, h.box));
      return !!elx.closest('button, a, li, .chip, .svc, [role="button"], #tlChart, .rn-row, [data-id]');
    }
    function clickAt(x, y) {
      const elx = document.elementFromPoint(x, y);
      if (!elx) return;
      const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, screenX: x, screenY: y,
        pointerId: 77, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, view: window };
      elx.dispatchEvent(new PointerEvent('pointerdown', o));
      elx.dispatchEvent(new PointerEvent('pointerup', { ...o, buttons: 0 }));
      elx.dispatchEvent(new MouseEvent('click', { ...o, buttons: 0 }));
    }
    if (window.Glass.onCursor) window.Glass.onCursor((c) => {
      if (!c.visible) {
        hc.on = false; handCursor.hidden = true;
        for (const h of hc.hands.values()) h.svg.remove();
        hc.hands.clear();
        return;
      }
      const seen = new Set(), arrive = performance.now(), ct = c.t || arrive;
      // How far behind real time results arrive, and how often (both smoothed).
      // Latency follows the SLOW frames quickly and the fast ones only slowly,
      // so the render clock stays steady instead of wobbling with each frame.
      const lat = arrive - ct;
      hc.latency += (lat - hc.latency) * (lat > hc.latency ? 0.5 : 0.03);
      if (hc.lastT && ct > hc.lastT) hc.every += (Math.min(500, ct - hc.lastT) - hc.every) * 0.2;
      hc.lastT = ct;
      for (const d of c.hands) {
        const h = hcHand(d.key);
        seen.add(d.key);
        h.buf.push({ t: ct, x: d.x * innerWidth, y: d.y * innerHeight, shape: d.shape });
        if (h.buf.length > 4) h.buf.shift();
        h.primary = !!d.primary;
        if (h.fresh) { h.fresh = false; if (h.primary && !hc.on) { hc.x = d.x * innerWidth; hc.y = d.y * innerHeight; } }
        h.g.classList.toggle('fist', !!d.fist);
        h.g.classList.toggle('arming', !!d.fist && c.arming > 0 && !c.grabbing);   // the fist that's about to grab
      }
      for (const [key, h] of hc.hands) if (!seen.has(key)) { h.svg.remove(); hc.hands.delete(key); }
      if (!hc.on) {
        hc.on = true; handCursor.hidden = false;
        if (!hc.raf) { hc.t = 0; hc.raf = requestAnimationFrame(hcFrame); }
      }
      S.lastInput = performance.now();
      handCursor.classList.toggle('grab', !!c.grabbing);
      handCursor.classList.toggle('idle', !c.armed);
      hc.grabbing = !!c.grabbing;
    });
    if (window.Glass.onClick) window.Glass.onClick(() => {
      const x = hc.x, y = hc.y;
      handCursor.classList.remove('clicked'); void handCursor.offsetWidth; handCursor.classList.add('clicked');
      sfx('tap');
      userInput();
      clickAt(x, y);
    });
    guide.dataset.v = window.Glass.version;
    // Tap: camera on/off. Press and hold (~0.6 s): camera debug view on/off
    // (turning the camera on too if needed) - for tuning on the device itself.
    let holdTimer = 0, held = false;
    glassBtn.addEventListener('pointerdown', () => {
      held = false;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        held = true;
        const on = !window.Glass.debug;
        window.Glass.setDebug(on);
        toast(on ? 'Camera debug view on (hold again to hide)' : 'Camera debug view off');
        sfx('tap');
      }, 600);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => glassBtn.addEventListener(t, () => clearTimeout(holdTimer)));
    glassBtn.addEventListener('contextmenu', (e) => e.preventDefault());   // touch long-press menu
    glassBtn.addEventListener('click', () => {
      userInput();
      if (held) { held = false; return; }   // that was a hold, not a tap
      if (window.Glass.on) window.Glass.stop(); else window.Glass.start();
    });
  } else {
    glassBtn.hidden = true;
  }

  // ── Weather radar (js/radar.js, RainViewer) ─────────────────────────────
  // The weather button cycles live radar -> the past hour, looped like a
  // weather app -> off (remembered on this device; past hour by default -
  // the key was renamed when that became the default, so it applies once). The
  // header line ("NOAA · RainViewer Radar", the credit RainViewer asks for, and the
  // frame time) shows while it's on. WebGL only.
  const radarBtn = document.getElementById('radarBtn');
  /** The map key (shown only while power is on) dims the layers that are off. */
  function syncMapKey() {
    const key = document.getElementById('mapKey');
    if (!key) return;
    const pwr = key.querySelector('.mk-pwr'), wx = key.querySelector('.mk-wx');
    if (pwr) pwr.classList.toggle('off', !(S.power && S.power.on));
    if (wx) wx.classList.toggle('off', !(radarBtn && !radarBtn.hidden && radarBtn.getAttribute('aria-pressed') === 'true'));
  }
  const radarTime = document.getElementById('radarTime'), radarWhen = radarTime.querySelector('b i'), radarClock = radarTime.querySelector('b em');
  if (window.Radar && window.Radar.enabled && glr) {
    window.Radar.setMaxTex(glr.info.maxTex || 4096);
    const RADAR_A = Math.max(0.1, Math.min(1, num('radaralpha', 0.75)));
    const STEP_MS = 700, FADE = 0.35, HOLD_MS = 1600;   // per frame; crossfade share; pause on the latest
    const MODES = ['live', 'loop', 'forecast', 'off'];
    let mode = 'loop';
    try { mode = localStorage.getItem('te-radar-mode2') || 'loop'; } catch (_) { /* default */ }
    if (!MODES.includes(mode)) mode = 'live';
    let frames = { n: 0, times: [] }, loopRaf = 0, loopT0 = 0, shownIdx = -1;
    const radarSrc = radarTime.querySelector('span'), radarSrcText = radarSrc.textContent;
    const label = (i) => {
      const t = frames.times[i];
      if (mode === 'forecast') {
        // Frames are on the hour: the one covering now reads "now", then +1h, +2h ...
        const ahead = t ? Math.max(0, Math.floor((t - Date.now()) / 3600e3) + 1) : 0;
        radarWhen.textContent = t ? (ahead ? `forecast +${ahead}h \u00B7 ` : 'forecast now \u00B7 ') : '';
      } else radarWhen.textContent = t && frames.n > 1 ? 'past hour \u00B7 ' : '';
      radarClock.textContent = t ? fmtTime(t) : '';
    };
    function loop(t) {
      if (!glr || frames.n < 2) { loopRaf = 0; return; }
      const n = frames.n, cycle = n * STEP_MS + HOLD_MS, x = (t - loopT0) % cycle;
      const i = Math.min(n - 1, Math.floor(x / STEP_MS)), f = (x - i * STEP_MS) / STEP_MS;
      const mix = i < n - 1 && f > 1 - FADE ? (f - (1 - FADE)) / FADE : 0;
      glr.setRadarPos(i, Math.min(n - 1, i + 1), mix);
      if (i !== shownIdx) { shownIdx = i; label(i); }
      loopRaf = requestAnimationFrame(loop);
    }
    const onFrames = (imgs, times, regs, dets, masks) => {
      if (!glr || mode === 'off') return;
      glr.setRadarFrames(imgs, RADAR_A, regs, window.Radar.regionBox, dets, window.Radar.detail, masks);
      frames = { n: imgs.length, times };
      radarTime.hidden = false;
      shownIdx = -1;
      if (frames.n > 1) { if (!loopRaf) { loopT0 = performance.now(); loopRaf = requestAnimationFrame(loop); } }
      else { if (loopRaf) { cancelAnimationFrame(loopRaf); loopRaf = 0; } label(0); }
    };
    // State/province lines for the weather view (Natural Earth, loaded once).
    let statesLoaded = false;
    const loadStates = () => {
      if (statesLoaded) return;
      statesLoaded = true;
      fetch('vendor/states-50m.json').then((r) => r.json())
        .then((d) => glTry('states', () => glr.setStates(d.lines)))
        .catch((e) => { statesLoaded = false; console.warn('[radar] states', e.message || e); });
    };
    const applyRadar = () => {
      radarBtn.setAttribute('aria-pressed', String(mode !== 'off'));
      radarBtn.dataset.mode = mode;
      document.getElementById('radarBtnLabel').textContent = { loop: 'Radar: past hour', live: 'Radar: live', forecast: 'Radar: forecast', off: 'Radar: off' }[mode];
      radarSrc.textContent = mode === 'forecast' ? 'NOAA GFS \u00B7 Forecast radar' : radarSrcText;
      if (mode === 'off') {
        window.Radar.stop();
        if (loopRaf) { cancelAnimationFrame(loopRaf); loopRaf = 0; }
        frames = { n: 0, times: [] };
        radarTime.hidden = true;
        if (glr) glr.setRadar(null);
        syncMapKey();
        return;
      }
      window.Radar.setForecast(mode === 'forecast');
      window.Radar.setAnimate(mode === 'loop');
      window.Radar.start(onFrames);
      loadStates();
      syncMapKey();
    };
    // Detail regions nearest where the globe is looking load first.
    setInterval(() => { if (mode !== 'off') window.Radar.setFocus(view.lon, view.lat); }, 2000);
    window.Radar.setFocus(view.lon, view.lat);
    radarBtn.addEventListener('click', () => {
      userInput();
      mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
      try { localStorage.setItem('te-radar-mode2', mode); } catch (_) { /* private mode */ }
      sfx(mode === 'off' ? 'off' : 'on');
      toast({ live: 'Weather radar: live', loop: 'Weather radar: past hour', forecast: 'Weather radar: forecast, next 6 hours', off: 'Weather radar off' }[mode], 'info');
      applyRadar();
    });
    /** Set the radar to a mode from elsewhere (the forecast card). */
    S.setRadarMode = (m) => {
      if (!MODES.includes(m)) return;
      mode = m;
      try { localStorage.setItem('te-radar-mode2', mode); } catch (_) { /* private mode */ }
      applyRadar();
    };
    window.TERadar = { set: S.setRadarMode, get: () => mode };   // for the Layers panel
    applyRadar();
  } else {
    radarBtn.hidden = true;
  }

  // ── US power outages (js/power.js, MassOutage; merged from a contributor) ─
  // Off until the Power button turns it on; the choice is remembered on this
  // device. Off, nothing about the globe, panel or cards changes.
  const powerBtn = document.getElementById('powerBtn');
  const powerTime = document.getElementById('powerTime');
  const pwrCard = document.getElementById('pwrCard');
  const fmtN = (n) => Math.round(n).toLocaleString('en-US');
  function closePowerCard() {
    S.pwrSel = null;
    if (pwrCard) pwrCard.hidden = true;
    document.querySelectorAll('#pwrList [aria-current]').forEach((x) => x.removeAttribute('aria-current'));
  }
  function openPowerCard(a) {
    if (!a) return;
    if (S.selected) select(null);
    const wxc = document.getElementById('wxCard');
    if (wxc && !wxc.hidden) wxc.hidden = true;
    S.pwrSel = a;
    userInput(); sfx('select');
    flyTo({ locations: [{ lon: a.lon, lat: a.lat, n: a.out, name: a.name }] }, 1600);
    const pw = S.power || {};
    document.getElementById('pwrTitle').textContent = a.name + ', ' + a.state;
    document.getElementById('pwrSrc').textContent = 'MassOutage \u00B7 ' + (pw.stale ? 'data may be stale' : pw.delayed ? 'feed delayed' : 'live')
      + (pw.asOf ? ' \u00B7 as of ' + fmtTime(Date.parse(pw.asOf)) : '');
    document.getElementById('pwrOut').textContent = fmtN(a.out);
    document.getElementById('pwrWhere').textContent = 'customers without power';
    const stats = [];
    if (a.pct) stats.push(`<div><dt>Share</dt><dd>${a.pct.toFixed(a.pct >= 1 ? 1 : 2)}%</dd></div>`);
    if (pw.national) stats.push(`<div><dt>US now</dt><dd>${fmtN(pw.national.customers)}</dd></div>`);
    document.getElementById('pwrStats').innerHTML = stats.join('');
    const rank = pw.areas ? pw.areas.findIndex((x) => x.fips === a.fips) + 1 : 0;
    const net = nearestInternet(a.lon, a.lat);
    const bits = [];
    if (rank) bits.push(`${a.name}, ${a.state} is #${rank} in the US right now by customers out.`);
    if (net) bits.push(`Internet outage in this area: ${net.name}.`);
    if (pw.delayed && pw.notice) bits.push(pw.notice);
    document.getElementById('pwrText').textContent = bits.join(' ');
    pwrCard.hidden = false;
    const r = document.querySelector('.wxbar').getBoundingClientRect();
    pwrCard.style.top = ((r.bottom + 8) / UIZ) + 'px';
    pwrCard.style.right = (Math.max(8, innerWidth - r.right) / UIZ) + 'px';
    document.querySelectorAll('#pwrList [data-fips]').forEach((x) => {
      if (x.dataset.fips === a.fips) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current');
    });
  }
  document.getElementById('pwrClose').addEventListener('click', () => { closePowerCard(); userInput(); sfx('close'); });
  pwrCard.addEventListener('pointerdown', (e) => e.stopPropagation());
  document.addEventListener('pointerdown', (e) => {
    if (!pwrCard.hidden && !e.target.closest('#pwrCard, #powerBtn, #pwrSec')) closePowerCard();
  });
  if (window.Power && window.Power.enabled) {
    const powerWhen = powerTime.querySelector('b i'), powerClock = powerTime.querySelector('b em');
    let on = false;
    try { on = localStorage.getItem('te-power-on') === '1'; } catch (_) { /* default off */ }
    let statesLoaded = false;
    const loadPowerStates = () => {
      if (!glr || statesLoaded) return;
      statesLoaded = true;
      fetch('vendor/states-50m.json').then((r) => r.json())
        .then((d) => glTry('states', () => glr.setStates(d.lines)))
        .catch((e) => { statesLoaded = false; console.warn('[power] states', e.message || e); });
    };
    const fillPwrList = (markers) => {
      const sec = document.getElementById('pwrSec'), ol = document.getElementById('pwrList');
      sec.hidden = !on;
      if (!on) { ol.innerHTML = ''; return; }
      const rows = markers || [];
      if (!rows.length) { ol.innerHTML = '<li class="empty">Loading live US outages\u2026</li>'; return; }
      ol.innerHTML = rows.slice(0, 6).map((a) => {
        const cur = S.pwrSel && S.pwrSel.fips === a.fips ? ' aria-current="true"' : '';
        const big = a.out >= 2000 || a.pct >= 5 ? ' big' : '';
        return `<li class="pwr-row${big}" data-fips="${esc(a.fips)}"${cur}><b>${esc(a.name)}, ${esc(a.state)}</b><span>${fmtN(a.out)}</span></li>`;
      }).join('');
    };
    document.getElementById('pwrList').addEventListener('click', (e) => {
      const row = e.target.closest('[data-fips]');
      if (!row || !S.power) return;
      const a = (S.power.markers || []).find((x) => x.fips === row.dataset.fips) || (S.power.areas || []).find((x) => x.fips === row.dataset.fips);
      if (a) { userInput(); openPowerCard(a); }
    });
    const applyPower = () => {
      powerBtn.setAttribute('aria-pressed', String(on));
      document.getElementById('powerBtnLabel').textContent = on ? 'Power: on' : 'Power: off';
      if (!S.power) S.power = { on: false, markers: [] };
      S.power.on = on;
      document.body.classList.toggle('power-on', on);
      if (glr && glr.setStatesOn) glr.setStatesOn(on);
      syncMapKey();
      if (!on) {
        window.Power.stop();
        powerTime.hidden = true;
        closePowerCard();
        fillPwrList([]);
        return;
      }
      loadPowerStates();
      fillPwrList(S.power.markers);
      window.Power.start((snap) => {
        S.power = { on: true, markers: snap.markers, areas: snap.areas, national: snap.national, asOf: snap.asOf, stale: snap.stale, delayed: snap.delayed, notice: snap.notice };
        powerTime.hidden = false;
        powerTime.classList.toggle('stale', !!(snap.stale || snap.delayed));
        const n = snap.national && snap.national.customers;
        powerWhen.textContent = snap.stale ? 'stale \u00B7 ' : snap.delayed ? 'delayed \u00B7 ' : '';
        powerClock.textContent = (n ? fmtN(n) + ' customers out' : '') + (snap.asOf ? ' \u00B7 ' + fmtTime(Date.parse(snap.asOf)) : '');
        document.getElementById('pwrFlag').textContent = snap.stale ? 'stale data' : snap.delayed ? 'feed delayed' : '';
        fillPwrList(snap.markers);
        if (S.pwrSel) {
          const next = snap.areas.find((x) => x.fips === S.pwrSel.fips);
          if (next) openPowerCard(next); else closePowerCard();
        }
      });
    };
    powerBtn.addEventListener('click', () => {
      userInput();
      on = !on;
      try { localStorage.setItem('te-power-on', on ? '1' : '0'); } catch (_) { /* private mode */ }
      sfx(on ? 'on' : 'off');
      toast(on ? 'US power outages on the globe' : 'Power outages off', 'info');
      applyPower();
    });
    applyPower();
  } else {
    powerBtn.hidden = true;
  }

  // ── Speaker button: spoken summaries (experimental, js/tts.js) ───────────
  // Tap: speech on/off. On downloads the voice model (~90 MB, once - then
  // cached) and switches camera gestures off; turning gestures on switches
  // speech off. Press and hold: how fast speech is being made on this device.
  const ttsBtn = document.getElementById('ttsBtn');
  if (window.Tts && window.Tts.available) {
    const T = window.Tts;
    T.manifestLoader = loadSpeechManifest;
    const devName = (d) => ({ auto: 'Auto', webgpu: 'GPU', wasm: 'CPU', cloud: 'Cloud' }[d] || d);
    const ttsUi = () => {
      ttsBtn.setAttribute('aria-pressed', String(T.enabled));
      ttsBtn.classList.toggle('busy', T.enabled && T.state === 'loading');
      ttsBtn.classList.toggle('thinking', T.enabled && T.state === 'ready' && T.generating && !T.speaking);
      ttsBtn.classList.toggle('talking', T.enabled && T.speaking);
    };
    T.onChange((state) => {
      ttsUi();
      if (!T.enabled) return;
      if (state === 'speakerror') { toast('Speech: ' + T.error, '', true); return; }
      if (state === 'activity') return;
      if (state === 'ready') {
        sfx('ready');
        toast(`Speech ready (${devName(T.info.device)})`, 'info', true);
        if (S.selected && !S.touring) speakOutage(S.selected, false); else speakOverview();
      } else if (state === 'error') { sfx('error'); toast('Speech failed to load: ' + T.error, '', true); T.setEnabled(false); }
    });
    const ttsStats = () => {
      const st = T.stats;
      const now = T.generating && T.waitMs > 1500 ? ` \u00B7 working on a sentence for ${Math.round(T.waitMs / 1000)} s\u2026` : '';
      const err = T.error ? ` \u00B7 last error: ${T.error}` : '';
      return ttsStatsBase(st) + now + err;
    };
    const ttsStatsBase = (st) => {
      if (!st.length) return T.info ? (T.info.device === 'cloud' ? 'Speech from the cloud (pre-rendered) - nothing played yet' : `Speech on ${devName(T.info.device)}, loaded in ${(T.info.loadMs / 1000).toFixed(1)} s - nothing spoken yet`) : 'Speech has not run yet';
      if (T.info && T.info.device === 'cloud') return `Speech from the cloud (pre-rendered${T.info.voice ? ', voice ' + T.info.voice : ''}): plays instantly, no CPU used here`;
      const sum = st.reduce((a, x) => ({ ms: a.ms + x.ms, sec: a.sec + x.sec }), { ms: 0, sec: 0 }), rtf = sum.ms / 1000 / sum.sec;
      return `Speech on ${T.info ? devName(T.info.device) + ' ' + T.info.dtype : '?'}: `
        + `${rtf < 1 ? (1 / rtf).toFixed(1) + '\u00D7 faster' : rtf.toFixed(1) + '\u00D7 slower'} than real time over ${st.length} sentence${st.length === 1 ? '' : 's'}`;
    };
    // Press and hold: pick a voice (and see how fast speech is on this device).
    const voicePick = document.getElementById('voicePick');
    const voiceName = (v) => v.split('_')[1].replace(/^./, (c) => c.toUpperCase());
    const SPEEDS = [[0.8, '0.8\u00D7'], [0.9, '0.9\u00D7'], [1, 'Normal'], [1.1, '1.1\u00D7'], [1.25, '1.25\u00D7'], [1.5, '1.5\u00D7']];
    const GROUPS = [['af', 'American \u00B7 female'], ['am', 'American \u00B7 male'], ['bf', 'British \u00B7 female'], ['bm', 'British \u00B7 male']];
    function openVoices() {
      const cur = T.opts.voice;
      const sp = T.opts.speed;
      voicePick.innerHTML = `<div class="vp-head"><b>Voice</b><span>${esc(ttsStats())}</span></div>`
        + `<div class="vp-group vp-speed"><i>Runs on</i><div>${[['auto', 'Auto'], ['webgpu', 'GPU'], ['wasm', 'CPU'], ['cloud', 'Cloud']].map(([d, label]) => `<button data-device="${d}" class="${T.opts.device === d ? 'on' : ''}">${label}</button>`).join('')}</div></div>`
        + `<div class="vp-group vp-speed"><i>Speed</i><div>${SPEEDS.map(([x, label]) => `<button data-speed="${x}" class="${Math.abs(x - sp) < 0.01 ? 'on' : ''}">${label}</button>`).join('')}</div></div>`
        + GROUPS.map(([g, label]) => `<div class="vp-group"><i>${label}</i><div>`
          + T.voices.filter((v) => v.startsWith(g + '_')).map((v) => `<button data-voice="${v}" class="${v === cur ? 'on' : ''}">${voiceName(v)}</button>`).join('')
          + '</div></div>').join('');
      const b = ttsBtn.getBoundingClientRect();
      voicePick.style.left = (b.right + 12) / UIZ + 'px';
      voicePick.hidden = false;
      const h = voicePick.offsetHeight * UIZ;
      voicePick.style.top = Math.max(8, Math.min(innerHeight - h - 8, b.top)) / UIZ + 'px';
      // Grey out GPU where the browser won't hand one out (the Desk Pro, today).
      T.gpuAvailable().then((ok) => {
        const g = voicePick.querySelector('[data-device="webgpu"]');
        if (g && !ok) { g.classList.add('na'); g.textContent = 'GPU (not available)'; }
      });
    }
    const closeVoices = () => { voicePick.hidden = true; };
    voicePick.addEventListener('click', (e) => {
      const dev = e.target.closest('[data-device]');
      if (dev) {
        e.stopPropagation(); userInput();
        const d = dev.dataset.device, name = devName(d);
        if (d === T.opts.device) return;
        T.setDevice(d);
        voicePick.querySelectorAll('[data-device]').forEach((q) => q.classList.toggle('on', q === dev));
        sfx('select');
        toast(T.enabled ? `Speech now on ${name} - reloading the voice\u2026` : `Speech will run on ${name}`, 'info', true);
        return;
      }
      const spd = e.target.closest('[data-speed]');
      if (spd) {
        e.stopPropagation(); userInput();
        T.setSpeed(parseFloat(spd.dataset.speed));
        voicePick.querySelectorAll('[data-speed]').forEach((q) => q.classList.toggle('on', q === spd));
        sfx('select');
        if (T.enabled && T.mode !== 'cloud') T.speak(say('speedSample'));
        else if (T.mode === 'cloud') toast('Speed applies to live speech; cloud speech is pre-rendered at normal speed', 'info', true);
        else toast(`Speed: ${spd.textContent} (turn speech on to hear it)`, 'info', true);
        return;
      }
      const btn = e.target.closest('[data-voice]');
      if (!btn) return;
      e.stopPropagation(); userInput();
      T.setVoice(btn.dataset.voice);
      voicePick.querySelectorAll('[data-voice]').forEach((q) => q.classList.toggle('on', q === btn));
      sfx('select');
      if (T.enabled && T.mode !== 'cloud') T.speak(say('voiceHello', { v: voiceName(btn.dataset.voice) }));
      else if (T.mode === 'cloud') toast(`Voice saved for live speech; cloud speech uses ${S.speech && S.speech.voice ? voiceName(S.speech.voice) : 'the server\'s voice'}`, 'info', true);
      else toast(`Voice: ${voiceName(btn.dataset.voice)} (turn speech on to hear it)`, 'info', true);
    });
    document.addEventListener('pointerdown', (e) => { if (!voicePick.hidden && !voicePick.contains(e.target) && e.target !== ttsBtn && !ttsBtn.contains(e.target)) closeVoices(); }, true);
    let ttsHold = 0, ttsHeld = false;
    ttsBtn.addEventListener('pointerdown', () => {
      ttsHeld = false; clearTimeout(ttsHold);
      ttsHold = setTimeout(() => { ttsHeld = true; sfx('open'); openVoices(); }, 600);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => ttsBtn.addEventListener(t, () => clearTimeout(ttsHold)));
    ttsBtn.addEventListener('contextmenu', (e) => e.preventDefault());
    ttsBtn.addEventListener('click', () => {
      userInput();
      if (ttsHeld) { ttsHeld = false; return; }
      if (!voicePick.hidden) { closeVoices(); return; }
      const on = !T.enabled;
      T.setEnabled(on);
      sfx(on ? 'on' : 'off');
      if (on && T.state === 'loading') toast('Speech on - loading the voice model\u2026', 'info', true);
      else if (!on) toast('Speech off', 'info', true);
    });
    ttsUi();
  } else {
    ttsBtn.hidden = true;
  }

  // Tap the weather by the clock (top right): the local forecast card - now
  // (feels like, humidity, wind, high/low), the weather service's forecast in
  // its own words, the next few periods and any alert - with a button to
  // hear it said.
  const wxLine = document.querySelector('.wxbar .local');
  const wxCard = document.getElementById('wxCard');
  let wxAskT = 0;
  /** Say the full forecast now (turning speech on if it was off). */
  function speakForecast(place) {
    const T = window.Tts;
    if (!T) return;
    const placeText = () => {
      if (!place || !N) return null;
      const rec = placeWx(place);
      const t = rec.brief ? N.weather(rec.brief, place.name) : '';
      return t ? { text: t } : null;
    };
    if (!T.enabled) { T.setEnabled(true); toast('Speech on - getting the forecast\u2026', 'info', true); }
    clearInterval(wxAskT);
    let tries = 0;
    wxAskT = setInterval(() => {
      const w = T.state === 'ready' ? (place ? placeText() : weatherSpeech()) : null;
      if (!w && ++tries <= 120 && T.enabled) return;   // up to a minute
      clearInterval(wxAskT);
      if (!w) { if (T.enabled) toast('The forecast isn\u2019t available right now', 'info'); return; }
      // Asked for: it goes now, even over the tour's narration.
      overviewOn = false;
      T.stop();
      speakProtected(w.text || '', w.clips);
    }, 500);
  }
  const wxIcon = (cv, code, day, size) => {
    const g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = cv.height = Math.round(size * dpr);
    cv.style.width = cv.style.height = size + 'px';
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawWx(code, day, size / 2, size / 2, size * 0.9, g);
  };
  // The card shows this room's area, or another place (a city's weather on
  // the globe). Other places are fetched on demand and kept for 10 minutes.
  let wxPlace = null;
  const wxPlaces = new Map();
  const meteoUrl = (lat, lon) => 'https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(3) + '&longitude=' + lon.toFixed(3)
    + '&current=temperature_2m,weather_code,is_day,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,precipitation'
    + '&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max&forecast_days=1&timezone=auto'
    + '&hourly=temperature_2m,weather_code,precipitation_probability,is_day&forecast_hours=13'
    + (WX_C ? '' : '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch');
  function placeWx(pl) {
    const key = `${pl.lat.toFixed(2)},${pl.lon.toFixed(2)}`, got = wxPlaces.get(key);
    if (got && Date.now() - got.at < 10 * 60e3) return got;
    const rec = { at: Date.now(), brief: null, now: null, loading: true };
    wxPlaces.set(key, rec);
    Promise.all([
      window.WxBrief ? window.WxBrief.get(pl.lat, pl.lon, { fahrenheit: !WX_C }).catch(() => null) : null,
      fetch(meteoUrl(pl.lat, pl.lon)).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([b, n]) => { rec.brief = b; rec.now = n; rec.loading = false; if (wxPlace === pl && !wxCard.hidden) renderWxCard(); });
    return rec;
  }
  function renderWxCard() {
    const pl = wxPlace, rec = pl ? placeWx(pl) : null;
    const w = pl ? rec.brief : S.wxBrief, n = pl ? rec.now : S.wxNow, room = S.room || {}, deg = '\u00B0';
    const WMO = (window.WxBrief && window.WxBrief.WMO) || {};
    document.getElementById('wxcTitle').textContent = `${pl ? pl.name : (w && w.city) || room.city || 'Local'} weather`;
    document.getElementById('wxcSrc').textContent = !w && !n ? '' : (w && w.source === 'nws' ? 'National Weather Service' : 'Open-Meteo')
      + (n && w && w.source === 'nws' ? ' \u00B7 now from Open-Meteo' : '');
    wxCard.classList.toggle('no-now', !(n && n.current));
    // This device's own place: where it came from, and a way to make it exact.
    const locRow = document.getElementById('wxcLoc');
    locRow.hidden = !!pl || !navigator.geolocation;
    if (!pl) {
      const precise = !!(S.room && S.room.precise);
      locRow.classList.toggle('precise', precise);
      document.getElementById('wxcLocText').textContent = precise ? 'Exact location (this device)' : 'Approximate - from the network';
      document.getElementById('wxcLocBtn').textContent = precise ? 'Use network location' : 'Use my exact location';
    }
    const c = n && n.current, d = n && n.daily;
    if (c) {
      wxIcon(document.getElementById('wxcIcon'), c.weather_code, c.is_day === 1, 56);
      document.getElementById('wxcTemp').textContent = `${Math.round(c.temperature_2m)}${deg}`;
      document.getElementById('wxcDesc').textContent = (WMO[c.weather_code] || '').replace(/^./, (x) => x.toUpperCase());
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], dir = dirs[Math.round(((c.wind_direction_10m || 0) % 360) / 45) % 8];
      const time = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
      const stats = [
        ['Feels like', `${Math.round(c.apparent_temperature)}${deg}`],
        ['High / low', d ? `${Math.round(d.temperature_2m_max[0])}${deg} / ${Math.round(d.temperature_2m_min[0])}${deg}` : ''],
        ['Humidity', `${Math.round(c.relative_humidity_2m)}%`],
        ['Wind', `${dir} ${Math.round(c.wind_speed_10m)} ${WX_C ? 'km/h' : 'mph'}`],
        ['Rain chance', d && d.precipitation_probability_max ? `${d.precipitation_probability_max[0]}%` : ''],
        ['Sunrise / set', d ? `${time(d.sunrise[0])} / ${time(d.sunset[0])}` : ''],
      ].filter((x) => x[1]);
      document.getElementById('wxcStats').innerHTML = stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    }
    // Hourly: the next 12 hours (Open-Meteo), starting with the coming hour.
    const hr = n && n.hourly, hourly = document.getElementById('wxcHourly');
    if (hr && hr.time) {
      const nowMs = Date.now() - 30 * 60e3, cells = [];
      hr.time.forEach((t, i) => {
        // Times are the place's own wall clock: shown as they are, compared
        // with now through its UTC offset.
        const wall = Date.parse(t + 'Z'), at = wall - (n.utc_offset_seconds || 0) * 1000;
        if (at >= nowMs && cells.length < 12) {
          cells.push({ label: new Date(wall).toLocaleTimeString([], { hour: 'numeric', timeZone: 'UTC' }), temp: hr.temperature_2m[i],
            code: hr.weather_code[i], day: hr.is_day[i] === 1, pop: hr.precipitation_probability ? hr.precipitation_probability[i] : null });
        }
      });
      hourly.innerHTML = cells.map((c, i) => `<li><span class="wxh-t">${i === 0 ? 'Now' : esc(c.label)}</span><canvas data-h="${i}"></canvas>`
        + `<b>${Math.round(c.temp)}${deg}</b><span class="wxh-p">${c.pop ? c.pop + '%' : ''}</span></li>`).join('');
      hourly.querySelectorAll('canvas').forEach((cv) => { const c = cells[+cv.dataset.h]; wxIcon(cv, c.code, c.day, 20); });
    } else hourly.innerHTML = '';
    document.getElementById('wxcAlerts').innerHTML = ((w && w.alertInfo) || []).map((a) => `<div class="wxc-alert"><b>${esc(a.event)}</b>${a.headline ? `<span>${esc(a.headline)}</span>` : ''}</div>`).join('');
    const now = w && w.periods && w.periods[0];
    document.getElementById('wxcText').textContent = now && now.detailed ? `${now.name}: ${now.detailed}` : '';
    const list = document.getElementById('wxcPeriods');
    const ps = (w && w.periods) || [];
    list.innerHTML = ps.slice(w && w.source === 'nws' ? 1 : 0, 7).map((q, i) => `<li><canvas data-i="${i}"></canvas><span class="wxp-n">${esc(q.name)}</span>`
      + `<span class="wxp-s">${esc(q.short)}</span><span class="wxp-p">${q.pop ? q.pop + '%' : ''}</span>`
      + `<b class="wxp-t${q.isDay ? '' : ' night'}">${q.temp != null ? q.temp + deg : ''}${q.low != null ? `<i>${q.low}${deg}</i>` : ''}</b></li>`).join('');
    const shown = ps.slice(w && w.source === 'nws' ? 1 : 0, 7);
    list.querySelectorAll('canvas').forEach((cv) => { const q = shown[+cv.dataset.i]; wxIcon(cv, q.code, q.isDay, 22); });
    if (!w && !c) document.getElementById('wxcText').textContent = pl && !rec.loading ? 'No forecast for here right now.' : 'Getting the forecast\u2026';
  }
  /** Open the card: this room's area (no place), or a place {lat, lon, name}. */
  function openWxCard(place) {
    closePowerCard();
    userInput(); sfx('open');
    wxPlace = place && isFinite(place.lat) ? place : null;
    const srch = document.getElementById('wxcSearch');
    if (srch) { srch.hidden = true; document.getElementById('wxcFind').classList.remove('on'); }
    // Cloud speech only has this room's forecast pre-rendered.
    const canSpeak = !!window.Tts && !(wxPlace && cloudMode());
    document.getElementById('wxcSpeak').hidden = !canSpeak;
    renderWxCard();
    wxIdle();
    // Say it straight away only if the voice is already on; otherwise the
    // card's Hear the forecast button turns it on.
    if (canSpeak && window.Tts.enabled) speakForecast(wxPlace);
    wxCard.hidden = false;
    // Just below the clock and weather, lined up with their right edge.
    const r = document.querySelector('.wxbar').getBoundingClientRect();
    wxCard.style.top = ((r.bottom + 8) / UIZ) + 'px';
    wxCard.style.right = (Math.max(8, innerWidth - r.right) / UIZ) + 'px';
    if (!wxPlace && !S.wxBrief && S.room && window.WxBrief) {
      window.WxBrief.get(S.room.lat, S.room.lon, { fahrenheit: !WX_C }).then((w) => { if (w) { S.wxBrief = w; if (!wxCard.hidden) renderWxCard(); } }).catch(() => {});
    }
  }
  const closeWxCard = () => { clearTimeout(wxIdleT); if (!wxCard.hidden) { wxCard.hidden = true; sfx('close'); } };
  // Left alone, the card closes itself after a minute (not while its forecast
  // is still being spoken); any touch, scroll or hover on it starts the minute again.
  let wxIdleT = 0;
  const wxIdle = () => {
    clearTimeout(wxIdleT);
    wxIdleT = setTimeout(function tick() {
      if (wxCard.hidden) return;
      if (window.Tts && window.Tts.busy) { wxIdleT = setTimeout(tick, 5000); return; }
      closeWxCard();
    }, 60e3);
  };
  ['pointerdown', 'pointermove', 'wheel', 'scroll', 'keydown', 'input'].forEach((t) => wxCard.addEventListener(t, wxIdle, { passive: true }));
  if (wxLine) wxLine.addEventListener('click', (e) => { e.stopPropagation(); if (wxCard.hidden || wxPlace) openWxCard(null); else closeWxCard(); });
  document.getElementById('wxcClose').addEventListener('click', (e) => { e.stopPropagation(); closeWxCard(); });
  document.getElementById('wxcLocBtn').addEventListener('click', async (e) => {
    e.stopPropagation(); userInput(); sfx('tap');
    const btn = e.currentTarget;
    if (S.room && S.room.precise) { await useNetworkLocation(); toast('Using the network\u2019s location', 'info'); renderWxCard(); return; }
    btn.textContent = 'Locating\u2026'; btn.disabled = true;
    try {
      const r = await usePreciseLocation();
      toast(`Location set${r.city ? ': ' + r.city : ''}`, 'info');
    } catch (err) { toast(err.message, 'info'); }
    btn.disabled = false;
    renderWxCard();
  });
  // Search: another city (or a ZIP / postcode) by name - Open-Meteo's free
  // geocoder - and its forecast in this same card.
  const wxSearch = document.getElementById('wxcSearch'), wxQ = document.getElementById('wxcQ'), wxHits = document.getElementById('wxcHits');
  const wxFind = document.getElementById('wxcFind');
  let wxHitList = [], wxQT = 0, wxQN = 0;
  wxFind.addEventListener('click', (e) => {
    e.stopPropagation(); userInput(); sfx('tap');
    const open = wxSearch.hidden;
    wxSearch.hidden = !open; wxFind.classList.toggle('on', open);
    if (open) { wxQ.value = ''; wxHits.innerHTML = ''; wxQ.focus(); }
  });
  const showHits = (list) => {
    wxHitList = list;
    wxHits.innerHTML = list.length ? list.map((h, i) => `<li data-h="${i}">${esc(h.name)}<small>${esc([h.admin1, h.country].filter(Boolean).join(', '))}</small></li>`).join('')
      : '<li class="none">No places found</li>';
  };
  // "Birmingham UK", "Paris, France", "Portland OR": the geocoder wants just
  // the place name, so the last word(s) narrow its results instead.
  const PLACE_ALIAS = { uk: 'united kingdom', gb: 'united kingdom', england: 'united kingdom', scotland: 'united kingdom', wales: 'united kingdom',
    us: 'united states', usa: 'united states', au: 'australia', nz: 'new zealand', uae: 'united arab emirates' };
  const US_STATES = { al: 'alabama', ak: 'alaska', az: 'arizona', ar: 'arkansas', ca: 'california', co: 'colorado', ct: 'connecticut', de: 'delaware', fl: 'florida', ga: 'georgia', hi: 'hawaii', id: 'idaho', il: 'illinois', in: 'indiana', ia: 'iowa', ks: 'kansas', ky: 'kentucky', la: 'louisiana', me: 'maine', md: 'maryland', ma: 'massachusetts', mi: 'michigan', mn: 'minnesota', ms: 'mississippi', mo: 'missouri', mt: 'montana', ne: 'nebraska', nv: 'nevada', nh: 'new hampshire', nj: 'new jersey', nm: 'new mexico', ny: 'new york', nc: 'north carolina', nd: 'north dakota', oh: 'ohio', ok: 'oklahoma', or: 'oregon', pa: 'pennsylvania', ri: 'rhode island', sc: 'south carolina', sd: 'south dakota', tn: 'tennessee', tx: 'texas', ut: 'utah', vt: 'vermont', va: 'virginia', wa: 'washington', wv: 'west virginia', wi: 'wisconsin', wy: 'wyoming' };
  const geoFetch = async (name) => {
    const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=' + encodeURIComponent(name));
    const j = r.ok ? await r.json() : null;
    return (j && j.results) || [];
  };
  const geocode = async (q) => {
    const n = ++wxQN;
    try {
      let list = await geoFetch(q);
      const parts = q.split(/[,\s]+/).filter(Boolean);
      if (!list.length && parts.length > 1) {
        // Try the place without its last one or two words, kept to results
        // whose state / country matches them.
        for (const cut of [1, 2]) {
          if (parts.length <= cut) break;
          const want = parts.slice(-cut).join(' ').toLowerCase();
          const full = PLACE_ALIAS[want] || US_STATES[want] || want;
          const got = (await geoFetch(parts.slice(0, -cut).join(' ')))
            .filter((h) => [h.country, h.admin1, h.country_code].some((v) => v && String(v).toLowerCase().startsWith(full)));
          if (got.length) { list = got; break; }
        }
      }
      if (n === wxQN) showHits(list.slice(0, 6));
    } catch (_) { if (n === wxQN) showHits([]); }
  };
  wxQ.addEventListener('input', () => {
    clearTimeout(wxQT);
    const q = wxQ.value.trim();
    if (q.length < 2) { wxHits.innerHTML = ''; return; }
    wxQT = setTimeout(() => geocode(q), 300);
  });
  const pickHit = (h) => {
    if (!h) return;
    wxSearch.hidden = true; wxFind.classList.remove('on');
    openWxCard({ lat: h.latitude, lon: h.longitude, name: h.name });
  };
  wxSearch.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearTimeout(wxQT);
    if (!wxHitList.length && wxQ.value.trim().length > 1) await geocode(wxQ.value.trim());
    pickHit(wxHitList[0]);
  });
  wxHits.addEventListener('click', (e) => { const li = e.target.closest('li[data-h]'); if (li) { e.stopPropagation(); pickHit(wxHitList[+li.dataset.h]); } });
  wxQ.addEventListener('keydown', (e) => e.stopPropagation());
  // Hear the forecast: plays it (turning the voice on if needed); tapped
  // while it's talking, it stops.
  document.getElementById('wxcSpeak').addEventListener('click', (e) => {
    e.stopPropagation(); userInput(); sfx('tap');
    const T = window.Tts;
    if (T && T.enabled && T.busy) { clearInterval(wxAskT); overviewOn = false; T.stop(); return; }
    speakForecast(wxPlace);
  });
  // Show radar: the past hour, looping, with the globe turned to this area.
  document.getElementById('wxcRadar').addEventListener('click', (e) => {
    e.stopPropagation(); userInput(); sfx('on');
    if (S.setRadarMode) S.setRadarMode('loop');
    const keep = wxPlace;
    closeWxCard();
    select(null);
    const at = keep || S.room;
    if (at && isFinite(at.lat)) zoomTo(Math.max(view.zoom, 2.6), [at.lon, at.lat]);
    toast('Weather radar: past hour', 'info');
  });
  wxCard.addEventListener('pointerdown', (e) => e.stopPropagation());
  document.addEventListener('pointerdown', (e) => { if (!wxCard.hidden && !e.target.closest('.wx-card, .wxbar .local')) closeWxCard(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeWxCard(); });

  // ── Search: flights, places and vendor outages ──────────────────────────
  // One box: flight numbers / callsigns / airlines (live flights), vendors with
  // outages in the current data, outage locations, countries and US states,
  // then any city (the same geocoder as the weather card).
  {
    const sBtn = document.getElementById('searchBtn'), sPanel = document.getElementById('searchPanel');
    const sForm = document.getElementById('searchForm'), sQ = document.getElementById('searchQ');
    const sHits = document.getElementById('searchHits');
    let hits = [], qn = 0, qt = 0;
    const ago = (o) => { const m = Math.max(0, Math.round((Date.now() - o.start) / 60000)); return m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };
    const norm = (x) => String(x || '').toLowerCase();
    function localHits(q) {
      const ql = norm(q).trim(), out = [];
      if (ql.length < 2) return out;
      // Flights
      const F = window.Flights;
      if (F && F.find) for (const f of F.find(q, 6)) {
        out.push({ g: 'Flights', icon: 'plane', title: f.flight ? `${f.flight} · ${f.cs}` : f.cs, sub: [f.airline, (Math.round(f.alt * 3.281 / 100) * 100).toLocaleString() + ' ft'].filter(Boolean).join(' · '), go: () => {
          F.turnOn();
          const at = F.focus(f.id);
          if (at) zoomTo(Math.max(view.zoom, 2.6), at);
        } });
      }
      // Vendor outages (active first, then newest)
      const outs = S.outages.filter((o) => norm(o.name).includes(ql))
        .sort((a, b) => (b.active - a.active) || (b.start - a.start)).slice(0, 6);
      for (const o of outs) {
        out.push({ g: 'Outages', icon: o.kind, title: o.name, sub: `${o.kind === 'network' ? 'Network' : 'Application'} outage · ${o.active ? 'ACTIVE' : 'cleared'} · ${ago(o)} · ${o.locations.length} location${o.locations.length === 1 ? '' : 's'}`, active: o.active, go: () => select(o) });
      }
      // Outage locations
      const locs = new Map();
      for (const o of S.outages) for (const l of o.locations) {
        if (!norm(l.name).includes(ql)) continue;
        const g = locs.get(l.name) || { name: l.name, lon: l.lon, lat: l.lat, outs: [] };
        g.outs.push(o); locs.set(l.name, g);
      }
      for (const g of [...locs.values()].sort((a, b) => b.outs.length - a.outs.length).slice(0, 5)) {
        out.push({ g: 'Places', icon: 'pin', title: g.name, sub: `${g.outs.length} outage${g.outs.length === 1 ? '' : 's'} here`, go: () => {
          const o = g.outs.slice().sort((a, b) => (b.active - a.active) || (b.start - a.start))[0];
          select(o);
          S.locPick = o.locations.find((l) => l.name === g.name) || null;
          zoomTo(Math.max(view.zoom, 2.4), [g.lon, g.lat]);
          showPlaceTag({ lat: g.lat, lon: g.lon, name: g.name });
        } });
      }
      // Countries and US states
      const P = S.places && S.places.data;
      if (P) {
        const pl = [...P.countries.map((c) => ({ ...c, z: 1.5, kind: 'Country' })), ...P.states.map((c) => ({ ...c, z: 2.1, kind: 'State / province' }))]
          .filter((c) => norm(c.n).startsWith(ql)).slice(0, 4);
        for (const c of pl) out.push({ g: 'Places', icon: 'pin', title: c.n.charAt(0) + c.n.slice(1).toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()), sub: c.kind, go: () => { zoomTo(Math.max(view.zoom, c.z), [c.lon, c.lat]); showPlaceTag({ lat: c.lat, lon: c.lon, name: c.n.charAt(0) + c.n.slice(1).toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()) }); } });
      }
      return out;
    }
    const ICONS = {
      plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
      network: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
      application: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h6v6H9z"/>',
      pin: '<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
      city: '<path d="M4 21V9l5-3v15M9 21V4l7 3v14M16 21v-9l4 2v7M3 21h18"/>',
    };
    function render(list, busy) {
      hits = list;
      if (!list.length) { sHits.innerHTML = sQ.value.trim().length < 2 ? '<p class="search-tip">Try a flight (DL802), an airline, a city, a country, or a vendor like Microsoft.</p>' : busy ? '<p class="search-tip">Searching…</p>' : '<p class="search-tip">No matches.</p>'; return; }
      let html = '', grp = '';
      list.forEach((h, i) => {
        if (h.g !== grp) { grp = h.g; html += `<h4>${esc(grp)}</h4>`; }
        html += `<button type="button" class="search-hit${h.active ? ' active' : ''}" data-i="${i}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[h.icon] || ICONS.pin}</svg><span><b>${esc(h.title)}</b><small>${esc(h.sub)}</small></span></button>`;
      });
      if (busy) html += '<p class="search-tip">Looking up cities…</p>';
      sHits.innerHTML = html;
    }
    async function run() {
      const q = sQ.value.trim(), n = ++qn;
      const local = localHits(q);
      if (q.length < 3 || /\d/.test(q)) { render(local); return; }
      render(local, true);
      let cities = [];
      try { cities = await geoFetch(q); } catch (_) { /* offline: local hits only */ }
      if (n !== qn) return;
      const seen = new Set(local.map((h) => norm(h.title)));
      const more = cities.slice(0, 5).filter((c) => !seen.has(norm(c.name))).map((c) => ({
        g: 'Cities', icon: 'city', title: c.name, sub: [c.admin1, c.country].filter(Boolean).join(', '),
        go: () => { zoomTo(Math.max(view.zoom, 2.6), [c.longitude, c.latitude]); showPlaceTag({ lat: c.latitude, lon: c.longitude, name: [c.name, c.admin1 || c.country].filter(Boolean).join(', ') }); },
      }));
      render(local.concat(more));
    }
    function open() {
      userInput(); sfx('on');
      if (window.Flights && window.Flights.prefetch) window.Flights.prefetch();
      loadPlaces();
      sPanel.hidden = false; sBtn.setAttribute('aria-expanded', 'true');
      render([]);
      sQ.focus();   // in the tap itself, so touch keyboards open
      setTimeout(() => { if (document.activeElement !== sQ) sQ.focus(); }, 60);
    }
    function close() {
      sPanel.hidden = true; sBtn.setAttribute('aria-expanded', 'false');
      sQ.value = ''; sHits.innerHTML = ''; sQ.blur();
    }
    function pick(h) {
      if (!h) return;
      userInput(); sfx('select');
      close();
      try { h.go(); } catch (e) { console.warn('[search]', e); }
    }
    sBtn.addEventListener('click', (e) => { e.stopPropagation(); if (sPanel.hidden) open(); else { sfx('close'); close(); } });
    document.getElementById('searchX').addEventListener('click', (e) => { e.stopPropagation(); sfx('close'); close(); });
    sQ.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(run, 180); });
    sQ.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    sForm.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(qt); if (!hits.length) run().then(() => pick(hits[0])); else pick(hits[0]); });
    sHits.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { e.stopPropagation(); pick(hits[+b.dataset.i]); } });
    sPanel.addEventListener('pointerdown', (e) => { e.stopPropagation(); userInput(); });
    sPanel.addEventListener('wheel', (e) => e.stopPropagation());
  }

  // ── A searched place's tag: pinned on the globe with its current weather ──
  // Name, temperature and conditions (Open-Meteo, as the weather card), and a
  // Forecast button that opens the full weather card for the place. It stays
  // until closed or another place is picked.
  let placeTag = null;
  const tagEl = document.createElement('div');
  tagEl.className = 'place-tag'; tagEl.hidden = true;
  tagEl.innerHTML = '<div class="pt-box"><canvas class="pt-ico" width="32" height="32"></canvas><div class="pt-txt"><b class="pt-name"></b><span class="pt-wx">Getting the weather…</span></div>'
    + '<button type="button" class="pt-fc">Forecast<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg></button>'
    + '<button type="button" class="pt-x" aria-label="Remove this place">&times;</button></div><i class="pt-pin"></i>';
  document.body.appendChild(tagEl);
  ['pointerdown', 'wheel'].forEach((t) => tagEl.addEventListener(t, (e) => { e.stopPropagation(); userInput(); }, { passive: true }));
  tagEl.querySelector('.pt-fc').addEventListener('click', (e) => { e.stopPropagation(); if (placeTag) openWxCard(placeTag.pl); });
  tagEl.querySelector('.pt-x').addEventListener('click', (e) => { e.stopPropagation(); sfx('close'); hidePlaceTag(); });
  function showPlaceTag(pl) {
    if (!pl || !isFinite(pl.lat) || !isFinite(pl.lon)) return;
    placeTag = { pl, v: unitVec(pl.lon, pl.lat), shown: '' };
    tagEl.querySelector('.pt-name').textContent = pl.name;
    tagEl.querySelector('.pt-wx').textContent = 'Getting the weather…';
    tagEl.querySelector('.pt-ico').style.visibility = 'hidden';
    placeWx(pl);   // start fetching now
  }
  function hidePlaceTag() { placeTag = null; tagEl.hidden = true; }
  function drawPlaceTag() {
    if (!placeTag) return;
    const s = proj.point(placeTag.pl.lon, placeTag.pl.lat, placeTag.v);
    tagEl.hidden = !s;
    if (!s) return;
    tagEl.style.transform = `translate(${s[0].toFixed(1)}px, ${s[1].toFixed(1)}px)`;
    // Fill in the weather once it's here (placeWx caches it for 10 minutes).
    const rec = placeWx(placeTag.pl), c = rec.now && rec.now.current;
    const key = c ? `${c.temperature_2m}|${c.weather_code}` : rec.loading ? 'loading' : 'none';
    if (key === placeTag.shown) return;
    placeTag.shown = key;
    const WMO = (window.WxBrief && window.WxBrief.WMO) || {};
    const ico = tagEl.querySelector('.pt-ico');
    if (c) {
      tagEl.querySelector('.pt-wx').textContent = `${Math.round(c.temperature_2m)}°${WX_C ? 'C' : 'F'} · ${(WMO[c.weather_code] || '').replace(/^./, (x) => x.toUpperCase())}`;
      wxIcon(ico, c.weather_code, c.is_day === 1, 32); ico.style.visibility = '';
    } else tagEl.querySelector('.pt-wx').textContent = rec.loading ? 'Getting the weather…' : 'No weather for here right now';
  }
  if (!window.Tts) document.getElementById('wxcSpeak').hidden = true;
  if (!(window.Radar && window.Radar.enabled && glr)) document.getElementById('wxcRadar').hidden = true;

  // ── Free mode + floating callout ─────────────────────────────────────────
  const floatEl = document.getElementById('float');
  const floatProgress = document.getElementById('floatProgress');
  const modeBtn = document.getElementById('modeBtn');
  let floatSize = { w: 0, h: 0 }, floatShown = false;

  function fillFloat(o, metrics, locs) {
    floatEl.className = 'float ' + o.kind;
    document.getElementById('floatIcon').innerHTML = iconHtml(o);
    document.getElementById('floatKind').innerHTML = (o.kind === 'network' ? 'Network outage' : 'Application outage')
      + (o.active ? '<span class="pill">● ACTIVE</span>' : `<span class="pill cleared">✓ CLEARED ${clearedAgo(o)}</span>`);
    document.getElementById('floatName').textContent = o.name;
    document.getElementById('floatMetrics').innerHTML = metrics.slice(0, 3)
      .map(([b, t]) => `<div><b>${esc(b)}</b><span>${esc(t)}</span></div>`).join('');
    document.getElementById('floatLocs').textContent = locs.slice(0, 3).map((l) => l.label || l.name.split(',')[0]).join(' · ')
      + (locs.length > 3 ? ` +${locs.length - 3}` : '');
    // Measured once here, not per frame.
    floatSize = { w: floatEl.offsetWidth, h: floatEl.offsetHeight };
    floatShown = false;
  }

  function hideFloat() {
    if (floatShown) { floatEl.classList.remove('show'); floatShown = false; }
  }

  /** Pin the callout beside the outage's main location, once the camera has
   *  arrived. Moves by transform only, so following the globe is cheap. */
  function updateFloat() {
    const o = S.selected;
    if (!S.free || !o || S.flight) { hideFloat(); return; }
    const hub = weightOf(o)[0];
    const p = proj.point(hub.lon, hub.lat, hub.v);
    if (!p) { hideFloat(); return; }
    const w = floatSize.w * UIZ, h = floatSize.h * UIZ, gap = 46, pad = 16;   // on screen
    let right = true;
    let x = p[0] + gap, y = p[1] - h - gap * 0.6;
    if (x + w > S.w - pad) { x = p[0] - gap - w; right = false; }
    x = Math.max(pad, Math.min(S.w - w - pad, x));
    y = Math.max(pad, Math.min(S.h - h - pad, y));
    floatEl.style.transform = `translate3d(${(x / UIZ).toFixed(1)}px, ${(y / UIZ).toFixed(1)}px, 0)`;
    if (!floatShown) { floatEl.classList.add('show'); floatShown = true; }
    // Leader line from the location to the callout's nearest bottom corner.
    const ax = right ? x : x + w, ay = Math.min(y + h, Math.max(y, p[1]));
    ctx.strokeStyle = `rgba(${RGB[o.kind]},0.85)`; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(ax, ay); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(p[0], p[1], 2.5, 0, 2 * Math.PI); ctx.fill();
  }

  function setMode(free, save = true) {
    S.free = free;
    document.body.classList.toggle('free', free);
    modeBtn.setAttribute('aria-pressed', String(free));
    modeBtn.setAttribute('aria-label', free ? 'HUD mode: show panels' : 'Free mode: hide panels for a clean globe');
    if (!free) hideFloat();
    showChrome();
    invalidateLayout(false);   // globe glides to its new centre
    if (save) { try { localStorage.setItem('te-globe-mode', free ? 'free' : 'hud'); } catch (_) { /* */ } }
  }
  modeBtn.addEventListener('click', () => { userInput(); setMode(!S.free); sfx('toggle'); });

  // Free mode: the control column fades away when nobody is touching the
  // screen, and any touch brings it back. Capture phase, so the reveal happens
  // even if the touch lands on the globe.
  const CHROME_HIDE_MS = 4000;
  let chromeTimer = 0;
  function showChrome() {
    document.body.classList.remove('chrome-hidden');
    clearTimeout(chromeTimer);
    if (S.free) chromeTimer = setTimeout(() => { if (S.free) document.body.classList.add('chrome-hidden'); }, CHROME_HIDE_MS);
  }
  document.addEventListener('pointerdown', showChrome, true);
  document.addEventListener('wheel', showChrome, { capture: true, passive: true });
  {
    let saved = null;
    try { saved = localStorage.getItem('te-globe-mode'); } catch (_) { /* */ }
    const m = qs.get('mode') || saved;
    if (m === 'free') setMode(true, false);
  }

  // ── Self-update ──────────────────────────────────────────────────────────
  // Every minute, fetch this page fresh (unique query = past every cache) and
  // compare it with what was loaded. Any deploy changes it (asset versions
  // live in the HTML), so a difference means "new version": reload once the
  // screen has been left alone for a moment.
  const UPDATE_EVERY_MS = 60000, UPDATE_IDLE_MS = 20000;
  let pageSig = null, updatePending = false;
  function sig(text) { let h = 0; for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0; return h; }
  async function fetchPageSig() {
    const u = new URL(location.href); u.hash = ''; u.searchParams.set('u', Date.now());
    const r = await fetch(u.toString(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return sig(await r.text());
  }
  function reloadNow(msg) {
    try { sessionStorage.setItem('te-resume-glass', window.Glass && window.Glass.on ? '1' : ''); } catch (_) { /* */ }
    try { sessionStorage.setItem('te-resume-tts', window.Tts && window.Tts.enabled ? '1' : ''); } catch (_) { /* */ }
    toast(msg || 'Updating\u2026', 'info');
    setTimeout(() => location.reload(), 900);
  }
  function startAutoUpdate() {
    if (qs.get('autoupdate') === '0' || location.protocol === 'file:') return;
    fetchPageSig().then((s0) => { pageSig = s0; }).catch(() => {});
    setInterval(async () => {
      if (!updatePending) {
        try {
          const s1 = await fetchPageSig();
          if (pageSig === null) pageSig = s1;
          else if (s1 !== pageSig) updatePending = true;
        } catch (_) { return; }
      }
      const idle = performance.now() - S.lastInput > UPDATE_IDLE_MS;
      const busy = (window.Glass && window.Glass.grabbing) || S.guideOpen || S.dragging;
      if (updatePending && idle && !busy) reloadNow();
    }, UPDATE_EVERY_MS);
  }
  // Credits, for anyone who goes looking: tap the LIVE badge five times
  // quickly, or run TERoomApp.about() in the browser console.
  const CREDIT = { app: 'TERoomApp', author: 'Christopher Hunt', github: 'github.com/lucidium2000/TERoomApp', since: 2026 };
  window.TERoomApp = Object.freeze({ ...CREDIT, about() { return `${CREDIT.app} \u00B7 created by ${CREDIT.author} \u00B7 ${CREDIT.github}`; } });
  {
    const live = document.querySelector('.brand .live');
    let taps = [];
    if (live) {
      live.style.pointerEvents = 'auto';
      live.addEventListener('click', () => {
        const t = performance.now();
        taps = taps.filter((x) => t - x < 2500).concat(t);
        if (taps.length >= 5) { taps = []; toast(`Created by ${CREDIT.author} \u00B7 ${CREDIT.github}`, 'info'); }
      });
    }
  }
  // Manual: press and hold the ThousandEyes logo for a second.
  {
    const logo = document.querySelector('.brand-logo');
    let t = 0;
    logo.addEventListener('pointerdown', () => { clearTimeout(t); t = setTimeout(() => { sfx('tap'); reloadNow('Reloading\u2026'); }, 1000); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => logo.addEventListener(ev, () => clearTimeout(t)));
    logo.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // ── Main loop ────────────────────────────────────────────────────────────
  // Adaptive pacing: if a frame's work regularly overruns a 60 Hz slot, render
  // every other vsync (30 fps) instead. Steady 30 looks far smoother than a
  // stuttering 40-50. Steps back up when there's headroom. ?maxfps=30 forces it.
  let last = now(), workAvg = 8, frameCap = num('maxfps', 60) <= 30 ? 30 : 60, lastDraw = 0;
  const FORCED_CAP = num('maxfps', 0) > 0 && num('maxfps', 0) <= 30;
  function frame(t) {
    // Schedule first: one bad frame must never stop the globe (and with it, all input).
    requestAnimationFrame(frame);
    // While the camera is on, render at 30: the globe shares the GPU with the
    // hand/face models, and a slow-turning globe looks nearly the same at 30.
    const cap = window.Glass && window.Glass.on ? 30 : frameCap;
    if (cap === 30 && t - lastDraw < 1000 / 30 - 4) return;
    lastDraw = t;
    adaptScale(t);   // before drawing: a resized (wiped) canvas is redrawn this same frame
    const dt = Math.min(64, t - last); last = t;
    const t0 = performance.now();
    perfT = t0;
    try {
      step(t, dt);
      easeLayout(dt);
      ctx.setTransform(S.pr, 0, 0, S.pr, 0, 0);
      if (!glr) drawSky();   // (also covers WebGL having been dropped mid-run)
      perfMark('sky');
      drawGlobe(t, layout());
      updateFloat();
      updateSheen();
    } catch (e) {
      if (!frame.warned) { frame.warned = true; console.error('[globe] frame error', e); }
    }
    const work = performance.now() - t0;
    workAvg += (work - workAvg) * 0.05;
    if (!FORCED_CAP) {
      if (frameCap === 60 && workAvg > 13) frameCap = 30;
      else if (frameCap === 30 && workAvg < 7) frameCap = 60;
    }
    perfFrame(t, work);
  }

  // Dynamic resolution, deliberately sluggish. Resizing a canvas wipes it, so
  // every change risks a visible flash; it only steps down after two straight
  // 3-second windows below ~22 fps (a one-off stall - a model loading, a GC
  // pause - can't trigger it), and only steps back up after two windows above
  // ~50 fps and at least 20 s since the last change. It runs at the START of a
  // frame, so a resized canvas is always redrawn before it's shown.
  let winT0 = 0, winFrames = 0, slowWins = 0, fastWins = 0, lastScaleChange = -Infinity;
  S.rescales = 0;
  function adaptScale(t) {
    if (FIXED_SCALE) return;
    if (!winT0) { winT0 = t; winFrames = 0; return; }
    winFrames++;
    if (t - winT0 < 3000) return;
    const fps = (winFrames * 1000) / (t - winT0);
    winT0 = t; winFrames = 0;
    if (document.hidden) { slowWins = fastWins = 0; return; }
    slowWins = fps < 22 ? slowWins + 1 : 0;
    fastWins = fps > 50 ? fastWins + 1 : 0;
    let next = S.scale;
    if (slowWins >= 2 && S.scale > 0.5) next = Math.max(0.5, S.scale * 0.8);
    else if (fastWins >= 2 && S.scale < 1 && t - lastScaleChange > 20000) next = Math.min(1, S.scale * 1.15);
    if (Math.abs(next - S.scale) > 0.01) {
      S.scale = next; slowWins = fastWins = 0; lastScaleChange = t; S.rescales++;
      resize();
    }
  }

  // Refresh relative times without refetching.
  setInterval(() => {
    if (!S.data) return;
    const n = Date.now();
    S.outages.forEach((o) => { o.ageMin = (n - o.start) / 60000; });
    renderList(); renderTimeline();
  }, 60000);

  (async function start() {
    // Each step is independent: a globe/GPU problem must never block the data.
    try { resize(); } catch (e) { reportError(e, 'resize'); }
    requestAnimationFrame(frame);
    const data = refresh();
    try { await loadWorld(); } catch (e) { reportError(e, 'world map'); }
    await data;
    // The land texture is the slowest one-off step, so it comes after the data
    // is on screen. Until then the WebGL globe shows ocean only.
    if (glr) setTimeout(loadGLWorld, 50);
    setInterval(refresh, CFG.refreshMs);
    // Tour runs from launch unless explicitly disabled with tour=0.
    if (CFG.tour !== '0' || CFG.signage) { S.lastInput = -Infinity; }
    // Camera back on after a self-update (permission is already granted).
    let resumeGlass = false;
    try { resumeGlass = sessionStorage.getItem('te-resume-glass') === '1'; sessionStorage.removeItem('te-resume-glass'); } catch (_) { /* */ }
    if ((qs.get('glass') === '1' || resumeGlass) && window.Glass) window.Glass.start();
    tickClock(); setInterval(tickClock, 15000);
    setTimeout(localWeather, 2500); setInterval(localWeather, 15 * 60e3);
    let resumeTts = false;
    try { resumeTts = sessionStorage.getItem('te-resume-tts') === '1'; sessionStorage.removeItem('te-resume-tts'); } catch (_) { /* */ }
    if (resumeTts && window.Tts) { window.Tts.setEnabled(true); document.getElementById('ttsBtn').setAttribute('aria-pressed', 'true'); }
    startAutoUpdate();
    if (window.RoomNet) window.RoomNet.start({ onUpdate: renderRoomNet });
  })();
})();
