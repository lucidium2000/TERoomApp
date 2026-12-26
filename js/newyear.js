// Part of TERoomApp - created by Christopher Hunt (github.com/lucidium2000).
/* New Year around the world (the Holiday switch, Dec 26 - Jan 1; js/holiday.js).
 *
 * Before New Year's Eve: a countdown to this device's midnight, light confetti,
 * a star with the new year above the pole and a ThousandEyes crystal ball that
 * drops down a lit pole now and then; for each midnight on the way, and biggest
 * of all for this device's own, it's a real countdown. From the
 * first midnight (Kiribati, 10:00 UTC on Dec 31): fireworks over each city as
 * it reaches the new year, a golden midnight line sweeping west, and a banner
 * naming who just celebrated and who's next. City times come from the
 * browser's own time zone data, so daylight saving is right. */
(function () {
  'use strict';
  if (!window.Holiday || !window.Santa) return;
  const { star, bubble, bannerBox, hush } = window.Santa.kit;
  const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;

  // [name, lon, lat, time zone]. The first of each midnight is the one named first.
  const CITIES = [
    ['Kiritimati, Kiribati', -157.4, 1.9, 'Pacific/Kiritimati'],
    ['Chatham Islands', -176.5, -44, 'Pacific/Chatham'],
    ['Auckland', 174.8, -36.8, 'Pacific/Auckland'], ['Samoa', -171.8, -13.8, 'Pacific/Apia'],
    ['Fiji', 178.4, -18.1, 'Pacific/Fiji'],
    ['Sydney', 151.2, -33.9, 'Australia/Sydney'], ['Melbourne', 145, -37.8, 'Australia/Melbourne'], ['Noumea', 166.4, -22.3, 'Pacific/Noumea'],
    ['Adelaide', 138.6, -34.9, 'Australia/Adelaide'],
    ['Brisbane', 153, -27.5, 'Australia/Brisbane'], ['Guam', 144.8, 13.4, 'Pacific/Guam'],
    ['Darwin', 130.8, -12.5, 'Australia/Darwin'],
    ['Tokyo', 139.7, 35.7, 'Asia/Tokyo'], ['Seoul', 127, 37.6, 'Asia/Seoul'],
    ['Singapore', 103.8, 1.35, 'Asia/Singapore'], ['Hong Kong', 114.2, 22.3, 'Asia/Hong_Kong'], ['Beijing', 116.4, 39.9, 'Asia/Shanghai'],
    ['Manila', 121, 14.6, 'Asia/Manila'], ['Perth', 115.9, -32, 'Australia/Perth'],
    ['Bangkok', 100.5, 13.75, 'Asia/Bangkok'], ['Jakarta', 106.8, -6.2, 'Asia/Jakarta'], ['Hanoi', 105.8, 21, 'Asia/Ho_Chi_Minh'],
    ['Yangon', 96.2, 16.8, 'Asia/Yangon'],
    ['Dhaka', 90.4, 23.8, 'Asia/Dhaka'],
    ['Kathmandu', 85.3, 27.7, 'Asia/Kathmandu'],
    ['Mumbai', 72.9, 19.1, 'Asia/Kolkata'], ['Delhi', 77.2, 28.6, 'Asia/Kolkata'], ['Bengaluru', 77.6, 13, 'Asia/Kolkata'],
    ['Karachi', 67, 24.9, 'Asia/Karachi'], ['Tashkent', 69.2, 41.3, 'Asia/Tashkent'],
    ['Kabul', 69.2, 34.5, 'Asia/Kabul'],
    ['Dubai', 55.3, 25.2, 'Asia/Dubai'],
    ['Tehran', 51.4, 35.7, 'Asia/Tehran'],
    ['Istanbul', 29, 41, 'Europe/Istanbul'], ['Riyadh', 46.7, 24.7, 'Asia/Riyadh'], ['Nairobi', 36.8, -1.3, 'Africa/Nairobi'],
    ['Cairo', 31.2, 30, 'Africa/Cairo'], ['Johannesburg', 28, -26.2, 'Africa/Johannesburg'], ['Athens', 23.7, 38, 'Europe/Athens'], ['Helsinki', 24.9, 60.2, 'Europe/Helsinki'],
    ['Paris', 2.35, 48.9, 'Europe/Paris'], ['Berlin', 13.4, 52.5, 'Europe/Berlin'], ['Madrid', -3.7, 40.4, 'Europe/Madrid'], ['Rome', 12.5, 41.9, 'Europe/Rome'], ['Lagos', 3.4, 6.5, 'Africa/Lagos'],
    ['London', -0.1, 51.5, 'Europe/London'], ['Lisbon', -9.1, 38.7, 'Europe/Lisbon'], ['Dublin', -6.3, 53.3, 'Europe/Dublin'], ['Accra', -0.2, 5.6, 'Africa/Accra'],
    ['Cape Verde', -23.5, 14.9, 'Atlantic/Cape_Verde'],
    ['South Georgia', -36.5, -54.3, 'Atlantic/South_Georgia'],
    ['Rio de Janeiro', -43.2, -22.9, 'America/Sao_Paulo'], ['Buenos Aires', -58.4, -34.6, 'America/Argentina/Buenos_Aires'], ['Santiago', -70.7, -33.4, 'America/Santiago'],
    ["St. John's", -52.7, 47.6, 'America/St_Johns'],
    ['Halifax', -63.6, 44.6, 'America/Halifax'], ['Puerto Rico', -66.1, 18.4, 'America/Puerto_Rico'], ['Caracas', -66.9, 10.5, 'America/Caracas'],
    ['New York', -74, 40.7, 'America/New_York'], ['Raleigh', -78.6, 35.8, 'America/New_York'], ['Toronto', -79.4, 43.7, 'America/Toronto'], ['Miami', -80.2, 25.8, 'America/New_York'], ['Bogota', -74.1, 4.7, 'America/Bogota'], ['Lima', -77, -12, 'America/Lima'],
    ['Chicago', -87.6, 41.9, 'America/Chicago'], ['Mexico City', -99.1, 19.4, 'America/Mexico_City'], ['Austin', -97.7, 30.3, 'America/Chicago'],
    ['Denver', -105, 39.7, 'America/Denver'], ['Phoenix', -112.1, 33.4, 'America/Phoenix'], ['Calgary', -114.1, 51, 'America/Edmonton'],
    ['San Francisco', -122.4, 37.8, 'America/Los_Angeles'], ['Los Angeles', -118.2, 34, 'America/Los_Angeles'], ['Seattle', -122.3, 47.6, 'America/Los_Angeles'], ['Las Vegas', -115.1, 36.2, 'America/Los_Angeles'],
    ['Anchorage', -149.9, 61.2, 'America/Anchorage'],
    ['Marquesas Islands', -139.5, -9, 'Pacific/Marquesas'],
    ['Honolulu', -157.9, 21.3, 'Pacific/Honolulu'],
    ['American Samoa', -170.7, -14.3, 'Pacific/Pago_Pago'],
  ];
  const vec = (lon, lat, r = 1) => { const a = lon * Math.PI / 180, b = lat * Math.PI / 180; return [r * Math.cos(b) * Math.cos(a), r * Math.cos(b) * Math.sin(a), r * Math.sin(b)]; };

  /** How far a time zone is ahead of UTC at a moment, in ms. */
  function offset(tz, ms) {
    const p = {};
    for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ms)) p[x.type] = +x.value;
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms;
  }

  // ── The schedule: each city's midnight, and the distinct midnights in order ──
  let plan = null;
  function schedule(ms) {
    const d = new Date(ms);
    // On Jan 1 it's the year just reached; any other day, the next one.
    const year = d.getFullYear() + (d.getMonth() === 0 && d.getDate() === 1 ? 0 : 1);
    if (plan && plan.year === year) return plan;
    const utc = Date.UTC(year, 0, 1), cities = [], stops = [];
    for (const [name, lon, lat, tz] of CITIES) {
      let at;
      try { at = utc - offset(tz, utc); } catch (_) { continue; }   // a zone this browser doesn't know
      cities.push({ name, lon, lat, at });
    }
    cities.slice().sort((a, b) => a.at - b.at).forEach((c) => {   // (stable: list order within a midnight)
      const last = stops[stops.length - 1];
      if (last && last.at === c.at) last.names.push(c.name); else stops.push({ at: c.at, names: [c.name] });
    });
    plan = { year, utc, local: new Date(year, 0, 1).getTime(), cities, stops };
    return plan;
  }

  // ── Banner ─────────────────────────────────────────────
  const two = (n) => String(n).padStart(2, '0');
  function countdown(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
    return `${d ? d + 'd ' : ''}${d || h ? two(h) + 'h ' : ''}${two(m)}m ${two(s % 60)}s`;
  }
  const short = (ms) => { if (ms < MIN) return `${Math.ceil(ms / 1000)} s`; const m = Math.ceil(ms / MIN); return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : `${m} min`; };
  const names = (s) => s.names.slice(0, 2).join(' & ');
  function tick(el, ms) {
    const P = schedule(ms), left = P.local - ms;
    const past = P.stops.filter((s) => s.at <= ms), next = P.stops[past.length];
    const head = left > 0 ? `Next stop: ${P.year}` : `Happy New Year ${P.year}!`;
    const clock = left > 0 ? countdown(left) : '';
    let line;
    if (!past.length) line = 'ThousandEyes keeps watch until midnight.';
    else if (next) line = `${names(past[past.length - 1])} ${ms - past[past.length - 1].at < 10 * MIN ? 'just reached' : 'already in'} ${P.year}. Next: ${next.names[0]} in ${short(next.at - ms)}`;
    else line = `The whole world is in ${P.year}. Here's to a year of clear visibility.`;
    const put = (sel, t) => { const n = el.querySelector(sel); if (n && n.textContent !== t) n.textContent = t; };
    put('.ny-head', head); put('.ny-clock', clock); put('.ny-line', line);
  }

  // ── Confetti ───────────────────────────────────────────
  const COLS = ['#f15e22', '#fde68a', '#16bdeb', '#f8fafc', '#a78bfa'];
  let bits = null;
  function confetti(ctx, w, h, t, k) {
    if (!bits) bits = Array.from({ length: 60 }, (_, i) => ({ c: i % COLS.length, x: Math.random(), y: Math.random(), v: 0.016 + Math.random() * 0.022, ph: Math.random() * 6.28, s: 2 + Math.random() * 2.2 }));
    ctx.save();
    ctx.globalAlpha = 0.6; ctx.lineWidth = 2; ctx.lineCap = 'butt';
    COLS.forEach((col, c) => {   // one path per colour
      ctx.strokeStyle = col; ctx.beginPath();
      for (const b of bits) {
        if (b.c !== c) continue;
        const y = ((b.y + (t / 1000) * b.v) % 1) * (h + 20) - 10, x = (b.x * w + Math.sin(t / 1500 + b.ph) * 18 + w) % w;
        const a = t / 700 + b.ph, L = b.s * (0.35 + 0.65 * Math.abs(Math.sin(t / 430 + b.ph)));   // tumbling
        ctx.moveTo(x - L * Math.cos(a), y - L * Math.sin(a)); ctx.lineTo(x + L * Math.cos(a), y + L * Math.sin(a));
      }
      ctx.stroke();
    });
    ctx.restore();
  }

  // ── The midnight line ──────────────────────────────────────────
  /** Where the sun says it's midnight: 180 at 12:00 UTC on Dec 31, west to -180 a day later.
   *  (Clocks follow borders, not the sun, so cities celebrate a little before or after it.) */
  function midnightLine(ctx, cam, proj3, k, P, ms, t) {
    const h = (ms - (P.utc - 12 * HOUR)) / HOUR;
    if (h < -2 || h > 24) return;
    const lon = 180 - 15 * Math.max(0, h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const trace = (lo) => {
      ctx.beginPath();
      let pen = false;
      for (let la = -88; la <= 88; la += 4) {
        const p = proj3(vec(lo, la, 1.004));
        if (!p) { pen = false; continue; }
        if (pen) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
        pen = true;
      }
      ctx.stroke();
    };
    const glow = 0.8 + 0.2 * Math.sin(t / 600);
    // Fading behind it (the part already in the new year): touching bands, the same width at any zoom.
    const band = 9 * k, step = band / (cam.Rw * Math.PI / 180);
    ctx.lineWidth = band * 1.15; ctx.lineCap = 'butt';
    for (let i = 1; i <= 6; i++) { ctx.strokeStyle = `rgba(253,224,71,${(0.13 * (1 - i / 7)).toFixed(3)})`; trace(lon + i * step); }
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(250,204,21,${(0.28 * glow).toFixed(3)})`; ctx.lineWidth = 7 * k; trace(lon);
    ctx.strokeStyle = `rgba(255,243,196,${(0.9 * glow).toFixed(3)})`; ctx.lineWidth = 1.6 * k; trace(lon);
    ctx.restore();
  }

  // ── Fireworks ──────────────────────────────────────────
  const RAYS = 20, RISE = 650, LIFE = 2100, MAX_SHOWS = 9;
  const FIRE = ['253,224,71', '241,94,34', '56,189,248', '248,113,113', '167,139,250', '74,222,128'];
  let shows = [], nextAt = 0;
  function launch(o, t) { shows.push(Object.assign({ t0: t, col: FIRE[(Math.random() * FIRE.length) | 0], spin: Math.random(), size: 0.75 + Math.random() * 0.5 }, o)); }
  function fireworks(ctx, proj3, k, w, h, P, ms, t) {
    if (t < nextAt - 5000) nextAt = 0;
    if (t >= nextAt) {
      nextAt = t + 260;
      // Busiest in a city's first 10 minutes, then now and then for the rest of its first hour.
      const live = [];
      for (const c of P.cities) {
        const age = ms - c.at;
        if (age < 0 || age >= HOUR || (age >= 10 * MIN && Math.random() > 0.2)) continue;
        if (proj3(vec(c.lon, c.lat))) live.push(c);
      }
      if (live.length && shows.length < MAX_SHOWS) {
        const c = live[(Math.random() * live.length) | 0];
        launch({ lon: c.lon + (Math.random() - 0.5) * 3, lat: c.lat + (Math.random() - 0.5) * 3 }, t);
      }
      // This device's own midnight: across the whole screen for three minutes.
      const mine = ms - P.local;
      if (mine >= 0 && mine < 3 * MIN && shows.length < MAX_SHOWS + 5) launch({ x: 0.08 + Math.random() * 0.84, y: 0.15 + Math.random() * 0.4, size: 2.2 + Math.random() }, t);
    }
    shows = shows.filter((s) => t - s.t0 < RISE + LIFE && t >= s.t0);
    if (!shows.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (const s of shows) {
      const age = t - s.t0, up = Math.min(1, age / RISE), e = 1 - (1 - up) * (1 - up);
      let p, q;
      if (s.x != null) { p = [s.x * w, h * (1 - (1 - s.y) * e)]; q = [p[0], p[1] + 26 * k * (1 - up)]; }
      else { p = proj3(vec(s.lon, s.lat, 1 + 0.09 * e)); q = proj3(vec(s.lon, s.lat, 1 + 0.09 * Math.max(0, e - 0.35))); }
      if (!p) continue;
      if (up < 1) {
        if (!q) continue;
        ctx.strokeStyle = `rgba(${s.col},.8)`; ctx.lineWidth = 1.6 * k;
        ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
        continue;
      }
      const u = (age - RISE) / LIFE, a = Math.pow(1 - u, 1.4), R = 27 * k * s.size, out = 1 - Math.pow(1 - u, 3), tail = 1 - Math.pow(1 - Math.max(0, u - 0.09), 3);
      const drop = R * 0.45 * u * u;
      ctx.beginPath();   // one path per burst
      for (let i = 0; i < RAYS; i++) {
        const an = (i + s.spin) / RAYS * Math.PI * 2, rr = R * (i % 2 ? 1 : 0.62), cx = Math.cos(an), cy = Math.sin(an);
        ctx.moveTo(p[0] + cx * rr * tail, p[1] + cy * rr * tail + drop); ctx.lineTo(p[0] + cx * rr * out + 0.1, p[1] + cy * rr * out + drop);
      }
      ctx.strokeStyle = `rgba(${s.col},${(0.35 * a).toFixed(3)})`; ctx.lineWidth = 4 * k; ctx.stroke();
      ctx.strokeStyle = `rgba(255,250,235,${a.toFixed(3)})`; ctx.lineWidth = 1.3 * k; ctx.stroke();
    }
    ctx.restore();
  }

  /** A small gold light on every city already in the new year. */
  function lights(ctx, proj3, k, P, ms) {
    ctx.beginPath();
    let any = false;
    for (const c of P.cities) {
      if (c.at > ms) continue;
      const p = proj3(vec(c.lon, c.lat, 1.002));
      if (!p) continue;
      any = true; ctx.moveTo(p[0] + 1.8 * k, p[1]); ctx.arc(p[0], p[1], 1.8 * k, 0, Math.PI * 2);
    }
    if (any) { ctx.fillStyle = 'rgba(253,224,71,.9)'; ctx.fill(); }
  }

  // ── The ball ──────────────────────────────────────────
  // A crystal ball of lit facets with the logo round its middle. Pre-drawn as a
  // few frames of turning by one facet, so they loop; the glints are live.
  const BR = 40, HALF = 48, SC = 3, TURNS = 10, ROWS = 11, COLUMNS = 20, PERIOD = 46000;
  let frames = null;
  const logo = new Image();
  logo.onload = () => { frames = null; };   // redrawn with the logo once it's in
  logo.src = 'assets/te-logo.png';
  function buildBall() {
    frames = [];
    const mix = (c, d, f) => c.map((v, i) => v + (d[i] - v) * f);
    for (let f = 0; f < TURNS; f++) {
      const c = document.createElement('canvas'); c.width = c.height = HALF * 2 * SC;
      const g = c.getContext('2d');
      g.scale(SC, SC); g.translate(HALF, HALF);
      g.fillStyle = '#334155'; g.beginPath(); g.arc(0, 0, BR, 0, Math.PI * 2); g.fill();
      g.save(); g.beginPath(); g.arc(0, 0, BR, 0, Math.PI * 2); g.clip();
      const pt = (row, col) => {
        const la = Math.PI * (row / ROWS - 0.5), lo = (col + f / TURNS) * 2 * Math.PI / COLUMNS;
        return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
      };
      g.lineWidth = 0.35; g.strokeStyle = 'rgba(15,23,42,.55)'; g.lineJoin = 'round';
      for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLUMNS; q++) {
        const A = pt(r, q), B = pt(r, q + 1), C = pt(r + 1, q + 1), D = pt(r + 1, q);
        [[A, B, C], [A, C, D]].forEach((tri, i) => {   // each facet is two triangles, one catching more light
          const n = [0, 1, 2].map((j) => (tri[0][j] + tri[1][j] + tri[2][j]) / 3);
          if (n[2] < -0.05) return;
          const lit = Math.max(0, -0.45 * n[0] - 0.6 * n[1] + 0.66 * n[2]);   // from the upper left
          let col = mix([51, 85, 140], [226, 240, 255], Math.min(1, lit * 1.05));
          col = mix(col, [241, 94, 34], 0.6 * Math.max(0, n[0] * 0.7 + n[1] * 0.55 - 0.1));   // orange glow from the lower right
          col = mix(col, [255, 255, 255], i ? 0.22 * lit : 0);
          g.fillStyle = `rgb(${col.map(Math.round).join()})`;
          g.beginPath(); tri.forEach((v, j) => g[j ? 'lineTo' : 'moveTo'](v[0] * BR, v[1] * BR)); g.closePath(); g.fill(); g.stroke();
        });
      }
      g.fillStyle = '#0b1424'; g.fillRect(-BR, -9.5, BR * 2, 19);
      g.fillStyle = '#facc15'; g.fillRect(-BR, -10.3, BR * 2, 1.1); g.fillRect(-BR, 9.2, BR * 2, 1.1);
      g.restore();
      if (logo.complete && logo.naturalWidth) {
        const z = Math.min(69 / logo.naturalWidth, 16 / logo.naturalHeight), lw = logo.naturalWidth * z, lh = logo.naturalHeight * z;
        g.drawImage(logo, -lw / 2, -lh / 2, lw, lh);
      }
      g.strokeStyle = 'rgba(224,242,254,.8)'; g.lineWidth = 0.9; g.beginPath(); g.arc(0, 0, BR, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#facc15'; g.fillRect(-5, -BR - 3.5, 10, 4.5);   // the cap it hangs from
      frames.push(c);
    }
  }
  /** The ball at a point: halo, crystal, glints. s: scale (1 = 40 px radius); hot: 0-1, extra glow. */
  function drawBall(ctx, x, y, s, t, alpha, hot) {
    if (alpha <= 0) return;
    if (!frames) buildBall();
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y); ctx.scale(s, s);
    const H = BR * (1.7 + 0.8 * hot), gl = ctx.createRadialGradient(0, 0, BR * 0.8, 0, 0, H);
    gl.addColorStop(0, `rgba(253,230,138,${0.5 + 0.35 * hot})`); gl.addColorStop(0.4, 'rgba(241,94,34,.18)'); gl.addColorStop(1, 'rgba(241,94,34,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, H, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(frames[Math.floor(t / 130) % TURNS], -HALF, -HALF, HALF * 2, HALF * 2);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {   // each glint flares and fades, then moves to another facet
      const life = 900 + i * 130, n = Math.floor(t / life + i * 0.37), f = (t / life + i * 0.37) % 1;
      const rnd = (z) => { const v = Math.sin(n * 127.1 + i * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
      const a = rnd(1) * Math.PI * 2, d = BR * Math.sqrt(rnd(2)) * 0.95, gx = d * Math.cos(a), gy = d * Math.sin(a);
      if (Math.abs(gy) < 13) continue;   // not over the logo
      const R = (5 + 4 * rnd(3)) * Math.sin(f * Math.PI);
      for (let j = 0; j < 8; j++) { const an = j * Math.PI / 4, rr = j % 2 ? R * 0.16 : R; ctx[j ? 'lineTo' : 'moveTo'](gx + rr * Math.cos(an), gy + rr * Math.sin(an)); }
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  const SAYINGS = [
    'New year, same true north: visibility.',
    'Resolution #1: fewer war rooms.',
    'Resolution #2: stop blaming the network. (Unless it is.)',
    'New year, new hops. Same clear path.',
    "Auld lang sign-in: we saw that outage coming.",
    'Ten, nine, eight... still zero packet loss.',
    'May your latency drop faster than the ball.',
    'Out with the old routes, in with the new.',
    'Toasting to dashboards that stay green.',
    'Every time zone, every hop, one clear view.',
    'This year: more agents, fewer mysteries.',
    'Cheers to finding it before the first ticket.',
  ];
  const ORDER = SAYINGS.map((_, i) => i);
  for (let i = ORDER.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ORDER[i], ORDER[j]] = [ORDER[j], ORDER[i]]; }
  const TALK = { head: 'Happy New Year!', fill: '#fff7ed', line: '#f15e22', headCol: '#c2410c', bodyCol: '#431407' };

  const FADE = 1500;
  const BIG = { drop: 60e3, stay: 25e3 };    // this device's midnight: the last minute, over the globe
  const ZONE = { drop: 20e3, stay: 12e3 };   // every other midnight on the way
  const MINI = { drop: 11e3, stay: 9e3 };    // in between: once every PERIOD, just for show
  const clamp = (v) => Math.max(0, Math.min(1, v));

  /** The ball on its lit pole, `left` ms before landing (negative once it's down).
   *  under(left): what to write below it. Returns where the ball is. */
  function dropBall(ctx, x, k, top, end, t, left, stage, alpha, under) {
    const S1 = 1.35 * k, done = left <= 0, y = top + (end - top) * clamp(1 - left / stage.drop), foot = end + BR * S1 + 6 * k;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(148,163,184,.75)'; ctx.lineWidth = 3 * k; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, top - BR * S1); ctx.lineTo(x, foot); ctx.stroke();
    for (let c = 0; c < 2; c++) {   // chasing lights down the pole
      ctx.fillStyle = c ? '#fde047' : '#fb923c';
      ctx.globalAlpha = alpha * (Math.floor(t / 260) % 2 === c ? 1 : 0.35);
      ctx.beginPath();
      for (let i = c, yy; (yy = top - BR * S1 + i * 13 * k) <= foot; i += 2) { ctx.moveTo(x + 2.2 * k, yy); ctx.arc(x, yy, 2.2 * k, 0, Math.PI * 2); }
      ctx.fill();
    }
    ctx.restore();
    drawBall(ctx, x, y, S1 * (done ? 1 + 0.12 * Math.exp(left / 700) : 1), t, alpha, done ? 1 : clamp(1 - left / 10e3) * 0.7);
    const text = under(left);
    if (text) {
      const into = done ? Math.min(1, -left / 300) : 1 - (left / 1000 - (Math.ceil(left / 1000) - 1));   // a number pops in, then fades for the next
      const size = (done ? 74 : 66) * k * (done ? 0.7 + 0.3 * into : 1.25 - 0.25 * Math.min(1, into * 4)), ty = foot + 44 * k;
      ctx.save();
      ctx.globalAlpha = alpha * (done ? 1 : Math.min(1, (1 - into) * 4));
      ctx.font = `800 ${Math.round(size)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(11,20,36,.8)'; ctx.lineWidth = 9 * k; ctx.strokeText(text, x, ty);
      ctx.strokeStyle = '#f15e22'; ctx.lineWidth = 4 * k; ctx.strokeText(text, x, ty);
      ctx.fillStyle = '#fff7ed'; ctx.fillText(text, x, ty);
      ctx.restore();
    }
    return y - (BR + 13) * S1;   // where a speech bubble points
  }

  function ball(ctx, cam, t, w, h, P, ms) {
    const base = Math.max(0.7, Math.min(1.8, Math.min(w, h) / 800));   // sized to the screen, not the globe's zoom
    const bn = bannerBox(), roof = bn ? bn.bottom : 60, R = BR * 1.35;
    const within = (left, stage) => left <= stage.drop && left >= -stage.stay;
    const fade = (left, stage) => clamp(Math.min(stage.drop - left, left + stage.stay) / FADE);
    const count = (left) => (left <= 0 ? String(P.year) : left <= 10e3 ? String(Math.ceil(left / 1000)) : '');

    // This device's own midnight: the big one.
    const mine = P.local - ms;
    if (within(mine, BIG)) {
      const top = roof + R * base + 14;   // (its numbers stay clear of the outage card)
      hush(false);
      dropBall(ctx, cam.C[0], base, top, Math.max(top + 40, h * 0.73 - 145 * base), t, mine, BIG, fade(mine, BIG), count);
      return;
    }

    // The smaller ones stand to the right of the outage card.
    const sk = base * 0.72, x = Math.min(w - 90 * sk, cam.C[0] + 0.21 * w), top = roof + R * sk + 14, end = Math.max(top + 40, h * 0.6);
    const talk = (y, left, stage, head, line) => {   // once it's down, for as long as it stays
      const age = -left, a = Math.min(1, (stage.stay - age) / 400);
      if (age > 0 && a > 0) bubble(ctx, x, y, base * (0.6 + 0.4 * Math.min(1, age / 220)), a, line, w, Object.assign({}, TALK, { head }));
      else hush(false);
    };
    const lap = Math.floor(t / PERIOD), say = SAYINGS[ORDER[lap % ORDER.length]];

    // A midnight somewhere else in the world.
    const zone = P.stops.find((s) => within(s.at - ms, ZONE));
    if (zone) {
      const left = zone.at - ms;
      talk(dropBall(ctx, x, sk, top, end, t, left, ZONE, fade(left, ZONE), count), left, ZONE, `Happy New Year, ${zone.names[0]}!`, say);
      return;
    }

    // Otherwise a drop just for show, once every PERIOD - unless a real one is about to start.
    const left = MINI.drop - (t % PERIOD), busy = P.stops.some((s) => within(s.at - ms, { drop: ZONE.drop + MINI.drop + MINI.stay, stay: 0 })) || within(mine, { drop: BIG.drop + MINI.drop + MINI.stay, stay: 0 });
    if (busy || !within(left, MINI)) { hush(false); return; }
    const days = Math.floor(mine / DAY);
    const head = mine <= 0 ? 'Happy New Year!' : mine >= DAY ? `${days} day${days === 1 ? '' : 's'} to ${P.year}` : `${short(mine)} to ${P.year}`;
    talk(dropBall(ctx, x, sk, top, end, t, left, MINI, fade(left, MINI), () => ''), left, MINI, head, say);
  }

  let warned = false;
  const NY = window.NewYear = { schedule, at: null };   // .at: freeze the animation, for screenshots
  window.Holiday.register('newyear', {
    info: 'New Year countdown and fireworks around the world',
    banner: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l2.2 7.3 7.3 2.2-7.3 2.2L12 20.5l-2.2-7.3L2.5 11l7.3-2.2z"/></svg>'
      + '<p><b class="ny-head"></b> <span class="ny-clock"></span><br><span class="ny-line"></span></p>',
    tick,
    draw(ctx, cam, proj3, k, w, h) {
      const t = NY.at != null ? NY.at : performance.now(), ms = window.Holiday.now(), P = schedule(ms);
      ctx.save();
      try {
        confetti(ctx, w, h, t, k);
        lights(ctx, proj3, k, P, ms);
        midnightLine(ctx, cam, proj3, k, P, ms, t);
        star(ctx, proj3, k * 1.15, t, String(P.year));
        fireworks(ctx, proj3, k, w, h, P, ms, t);
        ball(ctx, cam, t, w, h, P, ms);
      } catch (e) {
        if (!warned) { warned = true; console.warn('[holiday]', e); }
      }
      ctx.restore();
    },
  });
})();
