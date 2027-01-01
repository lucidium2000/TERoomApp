// Part of TERoomApp - created by Christopher Hunt (github.com/lucidium2000).
/* New Year around the world (the Holiday switch, Dec 26 - Jan 1; js/holiday.js).
 *
 * Before New Year's Eve: a ball like the one in Times Square fades in over New
 * York now and then, with light confetti, the days and hours left, and a banner at the top. For each
 * midnight on the way, and biggest of all for this device's own, the view turns
 * to the city celebrating and the ball drops there: 10 to 1, the year lights up,
 * rings run over the globe. From the first midnight (Kiribati, 10:00 UTC on Dec
 * 31): fireworks over each city as it reaches the new year, and a golden midnight
 * line sweeping west. City times come from the browser's own time zone data, so
 * daylight saving is right. */
(function () {
  'use strict';
  if (!window.Holiday || !window.Santa) return;
  const { bannerBox } = window.Santa.kit;
  const MIN = 60e3, HOUR = 60 * MIN;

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
  // On the banner until the first midnight, a new one every 20 seconds.
  const SAYINGS = [
    'ThousandEyes keeps watch until midnight.',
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
  const names = (s) => s.names.slice(0, 2).join(' & ');
  function tick(el, ms) {
    const P = schedule(ms), left = P.local - ms;
    const past = P.stops.filter((s) => s.at <= ms), next = P.stops[past.length];
    const head = left > 0 ? `Next stop: ${P.year}` : `Happy New Year ${P.year}!`;
    const clock = left > 0 ? countdown(left) : '';
    let line;
    if (!past.length) line = SAYINGS[Math.floor(ms / 20e3) % SAYINGS.length];
    else if (next) line = `${names(past[past.length - 1])} ${ms - past[past.length - 1].at < 10 * MIN ? 'just reached' : 'already in'} ${P.year}. Next: ${next.names[0]} in ${short(next.at - ms)}`;
    else line = `The whole world is in ${P.year}. Here's to a year of clear visibility.`;
    const put = (sel, t) => { const n = el.querySelector(sel); if (n && n.textContent !== t) n.textContent = t; };
    el.style.opacity = ballUp.toFixed(2);   // it comes and goes with the ball
    put('.ny-head', head); put('.ny-clock', clock); put('.ny-line', line);
  }

  // ── Confetti ───────────────────────────────────────────
  const COLS = ['#f15e22', '#fde68a', '#16bdeb', '#f8fafc', '#a78bfa'];
  let bits = null;
  function confetti(ctx, w, h, t, alpha) {   // only while the ball's up
    if (alpha < 0.01) return;
    if (!bits) bits = Array.from({ length: 60 }, (_, i) => ({ c: i % COLS.length, x: Math.random(), y: Math.random(), v: 0.016 + Math.random() * 0.022, ph: Math.random() * 6.28, s: 2 + Math.random() * 2.2 }));
    ctx.save();
    ctx.globalAlpha = 0.6 * alpha; ctx.lineWidth = 2; ctx.lineCap = 'butt';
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
    if (event(P, ms)) ctx.globalAlpha = 1 - ballUp;   // it would run right behind the pole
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

  // ── The ball ──────────────────────────────────────────────
  // A crystal ball on a pole over New York, upright on the screen so it reads
  // at any zoom. It fades in and out on Santa's timing, sliding down to the
  // year in light bulbs with the time left under it. At each midnight around the world it's in the city
  // celebrating: a 10-to-1 count, the year lights up and rings of light spread
  // over the globe. The ball (a rippling light show over triangles of crystal)
  // and the sign are pre-drawn: too many shapes to draw every frame.
  const HOME = 'New York';
  const SIZE = 0.6;
  const WIDE = 4.65, POLE = 0.42;   // the sign's and the pole's widths, in ball radii (from photos of the real one)
  const PERIOD = 32000, SHOW = PERIOD * 0.55;   // as Santa's (js/santa.js)
  const BIG = { drop: 60e3, stay: 25e3 };    // this device's own midnight
  const ZONE = { drop: 20e3, stay: 12e3 };   // every other one on the way
  const FADE = 1500, LEAD = 3000;            // the camera sets off LEAD before a drop
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const smooth = (v) => v * v * (3 - 2 * v);
  const rnd = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  const BR = 88, HALF = 92, STEPS = 28, LOOP = 2600;
  let facets = null;
  const frames = [];
  function cutFacets() {
    const ROWS = 19, COLS = 38, tilt = 0.28, dl = Math.PI / ROWS, dw = 2 * Math.PI / COLS;
    const pt = (la, lo) => { const x = Math.cos(la) * Math.sin(lo), y = -Math.sin(la), z = Math.cos(la) * Math.cos(lo); return [x, y * Math.cos(tilt) + z * Math.sin(tilt), z * Math.cos(tilt) - y * Math.sin(tilt)]; };
    facets = [];
    for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
      const a = r * dl - Math.PI / 2, o0 = (r % 2) * dw / 2, o1 = ((r + 1) % 2) * dw / 2, s = o1 > o0 ? 0 : 1;
      const A = pt(a, q * dw + o0), B = pt(a, (q + 1) * dw + o0), C = pt(a + dl, (q + s) * dw + o1), D = pt(a + dl, (q + s + 1) * dw + o1);
      [[A, B, C], [B, C, D]].forEach((tri, i) => {
        const [x, y, z] = [0, 1, 2].map((j) => (tri[0][j] + tri[1][j] + tri[2][j]) / 3);
        if (z > 0) facets.push({ tri, y, z, d: Math.hypot(x + 0.05, y + 0.1), arm: Math.cos(6 * Math.atan2(y + 0.1, x + 0.05)), id: r * 97 + q * 13 + i });
      });
    }
  }
  // Pink over blue, pearl at the rim, points of light all over.
  const PINK = [255, 72, 124], DUSK = [84, 60, 168], BLUE = [54, 98, 255], PEARL = [240, 232, 240];
  /** One more frame of the light show: a star rippling outward, looping. */
  function buildFrame() {
    if (!facets) cutFacets();
    const f = frames.length, c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = HALF * 2;
    g.translate(HALF, HALF);
    g.beginPath(); g.arc(0, 0, BR, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#2a1430'; g.fillRect(-BR, -BR, 2 * BR, 2 * BR);
    g.strokeStyle = 'rgba(255,240,225,.22)'; g.lineWidth = 0.8;
    for (const { tri, y, z, d, arm, id } of facets) {
      const wave = Math.sin(d * 6 - f / STEPS * 2 * Math.PI + 0.8 * arm);
      const v = clamp(0.5 + 0.62 * y + 0.13 * wave + 0.12 * (rnd(id) - 0.5)), rim = clamp((0.72 - z) / 0.55) * 0.9, lum = 0.98 + 0.2 * wave + 0.25 * (rnd(id + 9) - 0.5);
      const [p, q, m] = v < 0.5 ? [PINK, DUSK, v * 2] : [DUSK, BLUE, v * 2 - 1];
      g.fillStyle = `rgb(${p.map((c0, j) => { const c1 = (c0 + (q[j] - c0) * m) * lum; return Math.min(255, Math.round(c1 + (PEARL[j] - c1) * rim)); }).join()})`;
      g.beginPath(); tri.forEach((v, j) => g[j ? 'lineTo' : 'moveTo'](v[0] * BR, v[1] * BR)); g.closePath(); g.fill(); g.stroke();
      if (rnd(id + 40) > 0.6) {   // a point of light, twinkling
        const b = 0.55 + 0.45 * Math.sin(2 * Math.PI * (f / STEPS + rnd(id + 60)));
        g.fillStyle = `rgba(255,255,255,${(0.35 + 0.65 * b).toFixed(2)})`; g.beginPath(); g.arc(tri[1][0] * BR, tri[1][1] * BR, 1.1 + 1.3 * b, 0, Math.PI * 2); g.fill();
      }
    }
    const over = (x, y, r0, r1, a, b) => { const s = g.createRadialGradient(x, y, r0, x, y, r1); s.addColorStop(0, a); s.addColorStop(1, b); g.fillStyle = s; g.fillRect(-BR, -BR, 2 * BR, 2 * BR); };
    over(-BR * 0.35, -BR * 0.42, 0, BR * 0.9, 'rgba(255,255,255,.3)', 'rgba(255,255,255,0)');
    over(0, 0, BR * 0.62, BR, 'rgba(20,6,30,0)', 'rgba(20,10,40,.3)');
    frames.push(c);
  }
  /** The glow round the ball; drawn first, so the pole stays grey in it. hot: 0-1, more in the landing flash. */
  function halo(ctx, x, y, R, hot) {
    ctx.save();
    ctx.translate(x, y);
    const H = R * (2.6 + 1.7 * hot), gl = ctx.createRadialGradient(0, 0, R * 0.6, 0, 0, H);
    gl.addColorStop(0, `rgba(255,214,222,${Math.min(1, 0.55 + 0.3 * hot)})`); gl.addColorStop(0.35, `rgba(240,90,110,${Math.min(0.5, 0.2 + 0.1 * hot)})`); gl.addColorStop(1, 'rgba(240,90,110,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, H, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  /** The ball: crystal, collar, sparkles. R: its radius. */
  function drawBall(ctx, x, y, R, t, hot) {
    if (!frames.length) buildFrame();
    ctx.save();
    ctx.translate(x, y);
    const z = R / BR * HALF;
    ctx.drawImage(frames[Math.floor(t / LOOP * STEPS) % STEPS % frames.length], -z, -z, 2 * z, 2 * z);
    // The dark collar the pole comes out of, seen from below as in the street.
    ctx.fillStyle = '#0a0d1c'; ctx.beginPath(); ctx.ellipse(0, 0.68 * R, 0.36 * R, 0.19 * R, 0, 0, Math.PI * 2); ctx.fill();
    steel(ctx, 0, 0.66 * R, 1.06 * R, POLE * R);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {   // each sparkle flares and fades, then moves
      const life = 900 + i * 130, n = Math.floor(t / life + i * 0.37), f = (t / life + i * 0.37) % 1;
      const a = rnd(n + i * 31) * Math.PI * 2, d = R * Math.sqrt(rnd(n * 3 + i * 17)) * 0.95, S = R * (0.1 + 0.13 * rnd(n + i * 7)) * Math.sin(f * Math.PI) * (1 + 0.4 * Math.min(1, hot));
      for (let j = 0; j < 8; j++) { const an = j * Math.PI / 4, rr = j % 2 ? S * 0.12 : S; ctx[j ? 'lineTo' : 'moveTo'](d * Math.cos(a) + rr * Math.cos(an), d * Math.sin(a) + rr * Math.sin(an)); }
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const logo = new Image();
  logo.src = 'assets/te-logo.png';

  // The sign, after the one in Times Square: square, blocky numerals with cut
  // corners, packed with coral and white bulbs, on a dark panel with a rail
  // along the top. Each digit is a thick line through an 80 x 100 box.
  const DIGITS = {
    0: [[13.5, 25, 25, 13.5, 55, 13.5, 66.5, 25, 66.5, 75, 55, 86.5, 25, 86.5, 13.5, 75, 13.5, 25, 25, 13.5]],
    1: [[16, 27, 44, 13.5, 44, 100]],
    2: [[5, 30, 15, 13.5, 55, 13.5, 66.5, 25, 66.5, 38, 14, 86.5, 80, 86.5]],
    3: [[4, 13.5, 55, 13.5, 66.5, 25, 66.5, 38, 56, 50, 66.5, 62, 66.5, 75, 55, 86.5, 4, 86.5], [28, 50, 56, 50]],
    4: [[56, 100, 56, 0], [56, 4, 12, 64, 80, 64]],
    5: [[76, 13.5, 14, 13.5, 14, 46, 55, 46, 66.5, 57, 66.5, 75, 55, 86.5, 4, 86.5]],
    6: [[54, 0, 18, 50, 13.5, 62, 13.5, 75, 25, 86.5, 55, 86.5, 66.5, 75, 66.5, 62, 55, 50, 20, 50]],
    7: [[0, 13.5, 66, 13.5, 28, 104]],
    8: [[25, 13.5, 55, 13.5, 66.5, 25, 66.5, 38, 55, 50, 66.5, 62, 66.5, 75, 55, 86.5, 25, 86.5, 13.5, 75, 13.5, 62, 25, 50, 13.5, 38, 13.5, 25, 25, 13.5, 55, 13.5], [25, 50, 55, 50]],
    9: [[26, 100, 62, 50, 66.5, 38, 66.5, 25, 55, 13.5, 25, 13.5, 13.5, 25, 13.5, 38, 25, 50, 60, 50]],
  };
  const SIGN = { w: 480, h: 128, m: 34, up: 12, z: 1.6 };   // panel, margin for the glow, rail, pixels per unit
  const signs = {};
  /** v: which bulbs sparkle (0-2 while lit; -1: off). */
  function sign(year, v) {
    const key = year + '/' + v;
    if (signs[key]) return signs[key];
    const { w, h, m, up, z } = SIGN, lit = v >= 0;
    const make = () => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = (w + 2 * m) * z; c.height = (h + 2 * m) * z; g.scale(z, z); g.translate(m, m); return [c, g]; };
    const [c, g] = make(), [face, f] = make();
    // The numerals alone, then bulbs only where they are.
    f.strokeStyle = lit ? '#cf4038' : '#39445a'; f.lineWidth = 27; f.lineJoin = 'miter'; f.miterLimit = 6;
    [...String(year)].forEach((d, i) => {
      f.save();
      f.translate(16 + i * 116, 14); f.scale(1.25, 1);
      f.beginPath(); f.rect(0, 0, 80, 100); f.clip();
      for (const line of DIGITS[d]) { f.beginPath(); for (let j = 0; j < line.length; j += 2) f[j ? 'lineTo' : 'moveTo'](line[j], line[j + 1]); f.stroke(); }
      f.restore();
    });
    f.globalCompositeOperation = 'source-atop';
    const HUES = lit ? ['#ff8a78', '#ff6f61', '#ffa892', '#f4574c'] : ['#5b6880', '#66748d', '#525e75', '#5b6880'];
    for (let r = 0, y = 3; y < h; y += 5.6, r++) for (let q = 0, x = r % 2 ? 3 : 0; x < w; x += 6, q++) {
      const n = r * 131 + q * 7, star = lit && rnd(n + v * 977) > 0.86;
      f.fillStyle = star ? (rnd(n) > 0.35 ? '#ffffff' : '#ffe2a0') : HUES[Math.floor(rnd(n + 3) * 4)];
      f.beginPath(); f.arc(x, y, star ? 2.9 : 2.2, 0, Math.PI * 2); f.fill();
    }
    // The rail, the panel, the numerals' dark sides, then their faces.
    g.strokeStyle = '#7c8799'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(4, -up); g.lineTo(w - 4, -up);
    for (let i = 0; i <= 5; i++) { const x = 6 + i * (w - 12) / 5; g.moveTo(x, -up); g.lineTo(x, 0); }
    g.stroke();
    g.fillStyle = '#0a1120'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3b475c'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    const [side, s] = make();
    s.setTransform(1, 0, 0, 1, 0, 0); s.drawImage(face, 0, 0);
    s.globalCompositeOperation = 'source-in'; s.fillStyle = lit ? '#5a1a1c' : '#1c2536'; s.fillRect(0, 0, side.width, side.height);
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 5; i > 0; i--) g.drawImage(side, i * z, i * z);
    if (lit) { g.shadowColor = 'rgba(255,96,80,.9)'; g.shadowBlur = 20 * z; }
    g.drawImage(face, 0, 0);
    return (signs[key] = c);
  }
  /** The sign with its panel's top at y, `width` wide. Returns the panel's height. */
  function drawSign(ctx, x, y, width, year, lit, alpha, t) {
    const { w, h, m } = SIGN, k = width / w;
    const put = (v, a) => { if (a > 0) { ctx.globalAlpha = alpha * a; ctx.drawImage(sign(year, v), x - (w / 2 + m) * k, y - m * k, (w + 2 * m) * k, (h + 2 * m) * k); } };
    ctx.save();
    if (lit < 1) put(-1, 1);
    put(Math.floor(t / 280) % 3, lit);
    ctx.restore();
    return h * k;
  }
  /** The strip hung under the sign, as wide as it: for the time left, or the logo. */
  function strip(ctx, x, y, width, height) {
    ctx.fillStyle = '#0a1120'; ctx.strokeStyle = '#3b475c'; ctx.lineWidth = Math.max(1, width / 240);
    ctx.fillRect(x - width / 2, y, width, height); ctx.strokeRect(x - width / 2, y, width, height);
  }

  /** Rings of light spreading over the Earth from the city after a landing. */
  function rings(ctx, proj3, city, base, age, stay) {
    const RUN = 5200, C = vec(city.lon, city.lat), N = vec(city.lon, city.lat + 90), E = vec(city.lon + 90, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round';
    for (let i = 0; i < 12; i++) {
      const start = i < 3 ? i * 480 : (i - 2) * 2600, u = (age - start) / RUN;
      if (start > stay - RUN || u <= 0 || u >= 1) continue;
      const far = (2 + 130 * (1 - Math.pow(1 - u, 1.6))) * Math.PI / 180, cf = 1.004 * Math.cos(far), sf = 1.004 * Math.sin(far), a = (1 - u) * (i ? 0.6 : 1);
      ctx.beginPath();
      let pen = false;
      for (let lo = 0; lo <= 360; lo += 5) {
        const x = sf * Math.cos(lo * Math.PI / 180), y = sf * Math.sin(lo * Math.PI / 180);
        const p = proj3([0, 1, 2].map((j) => cf * C[j] + x * E[j] + y * N[j]));
        if (!p) { pen = false; continue; }
        ctx[pen ? 'lineTo' : 'moveTo'](p[0], p[1]); pen = true;
      }
      ctx.strokeStyle = `rgba(241,120,40,${(0.35 * a).toFixed(3)})`; ctx.lineWidth = 11 * base; ctx.stroke();
      ctx.strokeStyle = `rgba(255,222,150,${(0.95 * a).toFixed(3)})`; ctx.lineWidth = 2.6 * base; ctx.stroke();
    }
    ctx.restore();
  }

  /** Confetti thrown from the ball as it lands. */
  function burst(ctx, x, y, base, age, big) {
    const s = age / 1000, LAST = big ? 6 : 4.5;
    if (s <= 0 || s >= LAST) return;
    const N = big ? 220 : 110, out = 1 - Math.exp(-s * 1.7);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (LAST - s) / 1.5); ctx.lineWidth = 3 * base;
    COLS.forEach((col, c) => {   // one path per colour
      ctx.strokeStyle = col; ctx.beginPath();
      for (let i = c; i < N; i += COLS.length) {
        const a = rnd(i) * Math.PI * 2, v = (big ? 420 : 270) * base * (0.25 + 0.75 * rnd(i + 500));
        const px = x + Math.cos(a) * v * out + 10 * Math.sin(s * 3 + i), py = y + Math.sin(a) * v * 0.7 * out - 60 * base * out + 26 * base * s * s;
        const an = s * (2 + 4 * rnd(i + 90)) + i, L = 3.4 * base * (0.3 + 0.7 * Math.abs(Math.sin(s * 5 + i)));
        ctx.moveTo(px - L * Math.cos(an), py - L * Math.sin(an)); ctx.lineTo(px + L * Math.cos(an), py + L * Math.sin(an));
      }
      ctx.stroke();
    });
    ctx.restore();
  }

  /** The midnight being counted down or celebrated now, if any; `early`: ms sooner. This device's own comes first. */
  function event(P, ms, early = 0) {
    const on = (at, s) => at - ms <= s.drop + early && at - ms >= -s.stay;
    if (on(P.local, BIG)) return { at: P.local, stage: BIG, stop: P.stops.find((s) => s.at === P.local) };
    const stop = P.stops.find((s) => on(s.at, ZONE));
    return stop ? { at: stop.at, stage: ZONE, stop } : null;
  }

  const placeOf = (P, ev) => ev.stop && P.cities.find((x) => x.name === ev.stop.names[0]);
  let show = null;   // the appearance under way in New York
  let ballUp = 0;    // how visible the ball is, 0-1
  let spotlight = null;   // where it is on screen ({ x, y, r }), for clicks
  const LINK = 'https://nycnyeball.live';   // a click on the ball opens this
  const TIP = 'See my crystal on the NYE ball!';
  const onBall = (x, y) => !!spotlight && ballUp > 0.3 && Math.hypot(x - spotlight.x, y - spotlight.y) <= spotlight.r;

  // The label beside the ball while a mouse is on it (checked every frame, as the ball moves too).
  let mouse = null, tip = null;
  window.addEventListener('pointermove', (e) => {
    mouse = e.pointerType === 'mouse' && e.target.id === 'globe' ? { x: e.clientX, y: e.clientY } : null;
  }, { passive: true, capture: true });
  document.addEventListener('pointerleave', () => { mouse = null; });
  function hoverTip() {
    const show = !!mouse && onBall(mouse.x, mouse.y);
    if (!tip) {
      if (!show) return;
      tip = document.createElement('div');
      tip.className = 'ball-tip'; tip.textContent = TIP;
      document.body.appendChild(tip);
    }
    if (tip.hidden === show) tip.hidden = !show;
    if (!show) return;
    const { x, y, r } = spotlight, w = tip.offsetWidth, h = tip.offsetHeight;
    const left = x + r + 10 + w > window.innerWidth - 8 ? x - r - 10 - w : x + r + 10;
    tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(Math.max(8, y - h / 2))}px)`;
  }

  function cityBall(ctx, cam, proj3, t, w, h, P, ms) {
    if (frames.length < STEPS) buildFrame();   // one a frame, so nothing stalls
    ballUp = 0; spotlight = null;
    const base = SIZE * Math.max(0.7, Math.min(1.8, Math.min(w, h) / 800));   // sized to the screen, whatever the zoom
    const bn = bannerBox();
    /** Where the stand's foot is, and the space above it; null when the city's out of view. */
    const spot = (c) => {
      const p = c && proj3(vec(c.lon, c.lat, 1.002));
      if (!p || p[0] < 70 * base || p[0] > 2 * cam.C[0] - 70 * base || p[1] > h * 0.76) return null;
      const under = bn && p[0] > bn.left - 80 * base && p[0] < bn.right + 80 * base;
      return { x: p[0], y: p[1], room: p[1] - (under ? bn.bottom + 8 : 12) };
    };
    const ev = event(P, ms);
    if (ev) { show = null; midnight(ctx, proj3, t, base, P, ev, ev.at - ms, spot); return; }

    // In between: New York, on Santa's timing.
    const soon = !!event(P, ms, SHOW + LEAD), c = P.cities.find((x) => x.name === HOME), at = spot(c), need = 196 * base;
    if (show && (t < show.t0 || t > show.t0 + PERIOD)) show = null;
    if (!show) {
      if (soon || !at || at.room < need) return;
      show = { t0: t, seen: 0 };
    }
    const age = t - show.t0;
    show.seen += ((at && at.room >= need ? 1 : 0) - show.seen) * 0.12;   // fades if the city turns out of view
    if (!at || age > SHOW) return;
    const alpha = smooth(clamp(Math.min(age, SHOW - age) / FADE)) * show.seen;
    if (alpha < 0.01) return;
    ballUp = alpha;
    const R = 34 * base, W = WIDE * R, signH = W * SIGN.h / SIGN.w, slip = 27 * base, signTop = at.y - 11 * base - slip - signH, low = signTop - 1.2 * R;
    const travel = Math.max(0, Math.min(66 * base, at.room - need)), y = low - travel * (1 - smooth(clamp((age - FADE) / 8000)));
    const landed = clamp((age - FADE - 7600) / 600);
    ctx.save();
    ctx.globalAlpha = alpha;
    halo(ctx, at.x, y, R, 0.1 + 0.25 * landed);
    mast(ctx, at.x, low - travel - R - 7 * base, signTop + 2, R);
    steel(ctx, at.x, at.y - 12 * base, at.y, 4 * base);   // down to the city
    drawBall(ctx, at.x, y, R, t, 0.1 + 0.25 * landed);
    spotlight = { x: at.x, y, r: Math.max(R, 26) };
    // Under it the year in lights, and under that the time left.
    drawSign(ctx, at.x, signTop, W, P.year, 1, alpha, t);
    strip(ctx, at.x, signTop + signH, W, slip);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff7ed';
    ctx.font = `800 ${Math.round(18 * base)}px ${FONT}`;
    ctx.fillText(togo(P, ms), at.x, signTop + signH + slip / 2 + 0.5 * base, W - 12 * base);
    ctx.restore();
  }

  /** Time left for the plate: days and hours, then hours and minutes, then minutes and seconds. */
  function togo(P, ms) {
    const s = Math.ceil((P.local - ms) / 1000), n = (v, one) => `${v} ${one}${v === 1 ? '' : 's'}`;
    if (s <= 0) return 'Happy New Year!';
    const d = Math.floor(s / 86400), hr = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
    return d ? `${n(d, 'day')} ${n(hr, 'hour')}` : hr ? `${n(hr, 'hour')} ${m} min` : `${m} min ${s % 60} s`;
  }

  /** A length of the pole: square grey steel, lit from the left. */
  function steel(ctx, x, top, foot, pw) {
    ctx.fillStyle = '#7f8a97'; ctx.fillRect(x - pw / 2, top, pw, foot - top);
    ctx.fillStyle = '#b4bec9'; ctx.fillRect(x - pw / 2, top, pw * 0.2, foot - top);
    ctx.fillStyle = '#525c69'; ctx.fillRect(x + pw * 0.24, top, pw * 0.26, foot - top);
  }

  /** The whole pole, finished off at the top: a cap and a slimmer mast. */
  function mast(ctx, x, top, foot, R) {
    const pw = POLE * R, tip = top - 0.72 * R;
    steel(ctx, x, tip, top, pw * 0.3);
    steel(ctx, x, top - 0.2 * R, top, pw * 0.62);
    steel(ctx, x, top, foot, pw);
    ctx.fillStyle = '#c9d1da'; ctx.fillRect(x - pw * 0.68, top - 0.05 * R, pw * 1.36, 0.12 * R);
  }

  /** The real thing: 10 to 1, the year lighting up, confetti, rings over the globe. */
  function midnight(ctx, proj3, t, base, P, ev, left, spot) {
    const c = placeOf(P, ev), big = ev.stage === BIG, done = left <= 0, age = done ? -left : 0;
    const act = smooth(clamp(Math.min(ev.stage.drop - left, left + ev.stage.stay) / FADE));
    if (!c) return;
    if (done) rings(ctx, proj3, c, base, age, ev.stage.stay);
    const at = spot(c);
    if (!at) return;
    const k = base * Math.min(big ? 1.1 : 1, at.room / (360 * base));   // smaller where there's little space above the city
    if (k < 0.45 * base) return;
    ballUp = act;
    const R = 52 * k, W = WIDE * R, signH = W * SIGN.h / SIGN.w, slip = 50 * k, signTop = at.y - 12 * k - slip - signH, low = signTop - 1.2 * R;
    const travel = Math.max(0, Math.min(230 * k, low - 1.9 * R - 10 * k - (at.y - at.room))), y = low - travel * clamp(left / ev.stage.drop);
    const flash = done ? 1.6 * Math.exp(-age / 450) : 0, flick = age < 500 ? (Math.floor(age / 70) % 2 ? 1 : 0.35) : 1;
    ctx.save();
    ctx.globalAlpha = act;
    const hot = done ? act + flash : 0.15 + clamp(1 - left / 10e3) * 0.7;
    halo(ctx, at.x, y, R * (1 + 0.1 * flash), hot);
    mast(ctx, at.x, low - travel - R - 7 * k, signTop + 2, R);
    steel(ctx, at.x, at.y - 13 * k, at.y, 6 * k);   // down to the city
    drawBall(ctx, at.x, y, R * (1 + 0.1 * flash), t, hot);
    spotlight = { x: at.x, y, r: Math.max(R, 26) };
    drawSign(ctx, at.x, signTop, W, P.year, done ? flick : 0, act, t);
    strip(ctx, at.x, signTop + signH, W, slip);
    if (logo.complete && logo.naturalWidth) { const lw = Math.min(W * 0.8, (slip - 10 * k) * logo.naturalWidth / logo.naturalHeight), lh = lw * logo.naturalHeight / logo.naturalWidth; ctx.drawImage(logo, at.x - lw / 2, signTop + signH + (slip - lh) / 2, lw, lh); }
    ctx.restore();
    if (done) { burst(ctx, at.x, y, base, age, big); return; }
    if (left > 10e3) return;
    // 10 to 1, beside the ball: each number pops in, then fades for the next.
    const n = Math.ceil(left / 1000), into = n - left / 1000, size = 104 * k * (1.25 - 0.25 * Math.min(1, into * 4)), x = at.x + R * 1.8;
    ctx.save();
    ctx.globalAlpha = act * Math.min(1, (1 - into) * 4);
    ctx.font = `800 ${Math.round(size)}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(241,94,34,.35)'; ctx.lineWidth = size * 0.16; ctx.strokeText(n, x, y);
    ctx.strokeStyle = '#f15e22'; ctx.lineWidth = size * 0.06; ctx.strokeText(n, x, y);
    ctx.fillStyle = '#fff7ed'; ctx.fillText(n, x, y);
    ctx.restore();
  }

  let warned = false, bannerEl = null;
  const NY = window.NewYear = { schedule, at: null };   // .at: freeze the animation, for screenshots
  window.Holiday.register('newyear', {
    info: 'New Year countdown and fireworks around the world',
    banner: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l2.2 7.3 7.3 2.2-7.3 2.2L12 20.5l-2.2-7.3L2.5 11l7.3-2.2z"/></svg>'
      + '<p><b class="ny-head"></b> <span class="ny-clock"></span><br><span class="ny-line"></span></p>',
    tick,
    /** The link under a point: the ball's, while it's showing. */
    linkAt: (x, y) => (onBall(x, y) ? LINK : null),
    /** Around a midnight: the city js/app.js should turn to, a little below the middle (see stepShot there). */
    shot(ms) {
      const P = schedule(ms), ev = event(P, ms, LEAD), c = ev && placeOf(P, ev);
      return c ? { key: ev.at, lon: c.lon, lat: Math.min(75, c.lat + 14) } : null;
    },
    draw(ctx, cam, proj3, k, w, h) {
      const t = NY.at != null ? NY.at : performance.now(), ms = window.Holiday.now(), P = schedule(ms);
      ctx.save();
      try {
        confetti(ctx, w, h, t, ballUp);
        lights(ctx, proj3, k, P, ms);
        midnightLine(ctx, cam, proj3, k, P, ms, t);
        fireworks(ctx, proj3, k, w, h, P, ms, t);
        cityBall(ctx, cam, proj3, t, w, h, P, ms);
        const up = ballUp.toFixed(2);
        if (!bannerEl) bannerEl = document.querySelector('.holiday-banner');
        if (bannerEl.style.opacity !== String(+up)) bannerEl.style.opacity = up;
        hoverTip();
      } catch (e) {
        if (!warned) { warned = true; console.warn('[holiday]', e); }
      }
      ctx.restore();
    },
  });
})();
