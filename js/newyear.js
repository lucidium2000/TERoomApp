// Part of TERoomApp - created by Christopher Hunt (github.com/lucidium2000).
/* New Year around the world (the Holiday switch, Dec 26 - Jan 1; js/holiday.js).
 *
 * Before New Year's Eve: a countdown to this device's midnight, light confetti,
 * and a ThousandEyes crystal ball that fades in over New York now and then with
 * the days and hours left. For each midnight on the way, and biggest of all for
 * this device's own, the view turns to the city celebrating and the ball drops
 * there: 10 to 1, the year lights up, rings run over the globe. From the
 * first midnight (Kiribati, 10:00 UTC on Dec 31): fireworks over each city as
 * it reaches the new year, a golden midnight line sweeping west, and a banner
 * naming who just celebrated and who's next. City times come from the
 * browser's own time zone data, so daylight saving is right. */
(function () {
  'use strict';
  if (!window.Holiday || !window.Santa) return;
  const { bannerBox } = window.Santa.kit;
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

  // ── The ball ──────────────────────────────────────────────
  // A crystal ball on a pole over New York, upright on the screen so it reads
  // at any zoom. It fades in and out on Santa's timing, sliding down to the
  // year in light bulbs with the time left under it. At each midnight around the world it's in the city
  // celebrating: a 10-to-1 count, the year lights up and rings of light spread
  // over the globe. The ball (a rippling light show over triangles of crystal)
  // and the sign are pre-drawn: too many shapes to draw every frame.
  const HOME = 'New York';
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
        if (z > 0) facets.push({ tri, z, d: Math.hypot(x + 0.05, y + 0.1), arm: Math.cos(6 * Math.atan2(y + 0.1, x + 0.05)), id: r * 97 + q * 13 + i });
      });
    }
  }
  const LIGHTS = [[40, 70, 190], [150, 50, 190], [240, 80, 60], [255, 168, 60], [255, 240, 205]];
  /** One more frame of the light show: a star rippling outward, looping. */
  function buildFrame() {
    if (!facets) cutFacets();
    const f = frames.length, c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = HALF * 2;
    g.translate(HALF, HALF);
    g.beginPath(); g.arc(0, 0, BR, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#2a1430'; g.fillRect(-BR, -BR, 2 * BR, 2 * BR);
    g.strokeStyle = 'rgba(255,240,225,.22)'; g.lineWidth = 0.8;
    for (const { tri, z, d, arm, id } of facets) {
      const wave = Math.sin(d * 6 - f / STEPS * 2 * Math.PI + 1.1 * arm), u = clamp(((wave * 0.5 + 0.5) * 3.4 + 0.75 * (rnd(id) - 0.4) + 0.2) / 4) * 3.999, i = Math.floor(u);
      const glint = rnd(id + f * 7.3) > 0.975;   // now and then a facet catches the light
      g.fillStyle = glint ? '#fff' : `rgb(${LIGHTS[i].map((v, j) => Math.min(255, Math.round((v + (LIGHTS[i + 1][j] - v) * (u - i)) * (0.74 + 0.36 * z)))).join()})`;
      g.beginPath(); tri.forEach((v, j) => g[j ? 'lineTo' : 'moveTo'](v[0] * BR, v[1] * BR)); g.closePath(); g.fill(); g.stroke();
    }
    const over = (x, y, r0, r1, a, b) => { const s = g.createRadialGradient(x, y, r0, x, y, r1); s.addColorStop(0, a); s.addColorStop(1, b); g.fillStyle = s; g.fillRect(-BR, -BR, 2 * BR, 2 * BR); };
    over(-BR * 0.35, -BR * 0.42, 0, BR * 0.9, 'rgba(255,255,255,.45)', 'rgba(255,255,255,0)');
    over(0, 0, BR * 0.62, BR, 'rgba(20,6,30,0)', 'rgba(20,6,30,.55)');
    frames.push(c);
  }
  /** The ball: halo, crystal, sparkles. R: its radius; hot: 0-1, extra glow (more in the landing flash). */
  function drawBall(ctx, x, y, R, t, hot) {
    ctx.save();
    ctx.translate(x, y);
    const H = R * (2.6 + 1.7 * hot), gl = ctx.createRadialGradient(0, 0, R * 0.6, 0, 0, H);
    gl.addColorStop(0, `rgba(255,196,130,${Math.min(1, 0.55 + 0.3 * hot)})`); gl.addColorStop(0.35, `rgba(241,94,34,${Math.min(0.5, 0.2 + 0.1 * hot)})`); gl.addColorStop(1, 'rgba(241,94,34,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, H, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    const z = R / BR * HALF;
    ctx.drawImage(frames[Math.floor(t / LOOP * STEPS) % STEPS % frames.length], -z, -z, 2 * z, 2 * z);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {   // each sparkle flares and fades, then moves
      const life = 900 + i * 130, n = Math.floor(t / life + i * 0.37), f = (t / life + i * 0.37) % 1;
      const a = rnd(n + i * 31) * Math.PI * 2, d = R * Math.sqrt(rnd(n * 3 + i * 17)) * 0.95, S = R * (0.14 + 0.18 * rnd(n + i * 7)) * Math.sin(f * Math.PI) * (1 + 0.4 * Math.min(1, hot));
      for (let j = 0; j < 8; j++) { const an = j * Math.PI / 4, rr = j % 2 ? S * 0.12 : S; ctx[j ? 'lineTo' : 'moveTo'](d * Math.cos(a) + rr * Math.cos(an), d * Math.sin(a) + rr * Math.sin(an)); }
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  // The year in light bulbs, off and lit, over the logo.
  const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif', SIGN = { w: 480, h: 230, s: 140 };
  const logo = new Image();
  logo.src = 'assets/te-logo.png';
  const signs = {};
  function sign(year, lit) {
    const key = year + (lit ? '+' : '-');
    if (signs[key]) return signs[key];
    const c = signs[key] = document.createElement('canvas'), g = c.getContext('2d'), z = SIGN.s;
    c.width = SIGN.w; c.height = SIGN.h;
    const font = (q) => { q.font = `800 ${z}px "Helvetica Neue", Helvetica, Arial, Roboto, sans-serif`; q.textAlign = 'center'; q.textBaseline = 'alphabetic'; q.lineJoin = 'round'; if ('letterSpacing' in q) q.letterSpacing = '9px'; };
    const at = [String(year), SIGN.w / 2 + 4, SIGN.h - 70];
    // The numerals, packed with bulbs like the ones in Times Square.
    const n = document.createElement('canvas'), q = n.getContext('2d');
    n.width = SIGN.w; n.height = SIGN.h; font(q);
    q.lineWidth = 7; q.fillStyle = q.strokeStyle = lit ? '#e8852b' : '#111a2c'; q.strokeText(...at); q.fillText(...at);
    q.globalCompositeOperation = 'source-atop';
    q.fillStyle = lit ? '#fffbe8' : '#93a3ba';
    q.beginPath();
    for (let r = 0, y = 4; y < SIGN.h; y += 7.6, r++) for (let x = r % 2 ? 4.4 : 0; x < SIGN.w; x += 8.8) { q.moveTo(x + 3.3, y); q.arc(x, y, 3.3, 0, Math.PI * 2); }
    q.fill();
    font(g);
    g.strokeStyle = 'rgba(8,14,28,.92)'; g.lineWidth = 26; g.strokeText(...at);   // a dark edge, clear of the map
    if (lit) { g.shadowColor = '#f97316'; g.shadowBlur = 26; }
    g.strokeStyle = lit ? '#f15e22' : '#64748b'; g.lineWidth = 13; g.strokeText(...at);
    g.shadowBlur = 0;
    g.drawImage(n, 0, 0);
    return c;
  }
  function drawSign(ctx, x, y, s, year, lit, alpha, brand = true) {
    const z = s / SIGN.s, put = (on, a) => { if (a > 0) { ctx.globalAlpha = alpha * a; ctx.drawImage(sign(year, on), x - SIGN.w / 2 * z, y - 30 * z, SIGN.w * z, SIGN.h * z); } };
    ctx.save();
    put(false, 1 - lit); put(true, lit);
    if (brand && logo.complete && logo.naturalWidth) {
      ctx.globalAlpha = alpha;
      const lw = s * 2.4, lh = lw * logo.naturalHeight / logo.naturalWidth;
      const ly = y + (SIGN.h - 30 - 50) * z, m = 0.1 * s;
      ctx.fillStyle = 'rgba(11,20,36,.88)'; ctx.beginPath(); ctx.roundRect(x - lw / 2 - m, ly - m * 0.6, lw + 2 * m, lh + 1.2 * m, m); ctx.fill();   // keeps it clear of map labels
      ctx.drawImage(logo, x - lw / 2, ly, lw, lh);
    }
    ctx.restore();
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

  function cityBall(ctx, cam, proj3, t, w, h, P, ms) {
    if (frames.length < STEPS) buildFrame();   // one a frame, so nothing stalls
    const base = Math.max(0.7, Math.min(1.8, Math.min(w, h) / 800));   // sized to the screen, whatever the zoom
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
    const soon = !!event(P, ms, SHOW + LEAD), c = P.cities.find((x) => x.name === HOME), at = spot(c), need = 147 * base;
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
    const R = 24 * base, plate = at.y - 14 * base, plateH = 24 * base, S = 60 * base, signTop = plate - plateH - 6 * base - 0.96 * S, low = signTop + 0.17 * S - R;
    const travel = Math.max(0, Math.min(64 * base, at.room - need)), y = low - travel * (1 - smooth(clamp((age - FADE) / 8000)));
    const landed = clamp((age - FADE - 7600) / 600);
    ctx.save();
    ctx.globalAlpha = alpha;
    pole(ctx, at.x, at.y, low - travel - R - 7 * base, 3 * base);
    drawBall(ctx, at.x, y, R, t, 0.15 + 0.35 * landed);
    // Under it the year in lights, and under that the time left.
    drawSign(ctx, at.x, signTop, S, P.year, 1, alpha, false);
    const text = togo(P, ms);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(15 * base)}px ${FONT}`;
    const pw = Math.max(ctx.measureText(text).width + 22 * base, 112 * base);
    ctx.fillStyle = 'rgba(11,20,36,.9)'; ctx.strokeStyle = '#f15e22'; ctx.lineWidth = 1.5 * base;
    ctx.beginPath(); ctx.roundRect(at.x - pw / 2, plate - plateH, pw, plateH, 7 * base); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff7ed'; ctx.fillText(text, at.x, plate - plateH / 2 + 0.5 * base);
    ctx.restore();
  }

  /** Time left for the plate: days and hours, then hours and minutes, then minutes and seconds. */
  function togo(P, ms) {
    const s = Math.ceil((P.local - ms) / 1000), n = (v, one) => `${v} ${one}${v === 1 ? '' : 's'}`;
    if (s <= 0) return 'Happy New Year!';
    const d = Math.floor(s / 86400), hr = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
    return d ? `${n(d, 'day')} ${n(hr, 'hour')}` : hr ? `${n(hr, 'hour')} ${m} min` : `${m} min ${s % 60} s`;
  }

  function pole(ctx, x, foot, top, pw) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = pw; ctx.beginPath(); ctx.moveTo(x, foot); ctx.lineTo(x, top); ctx.stroke();
    ctx.strokeStyle = '#f1f5f9'; ctx.lineWidth = pw * 0.4; ctx.stroke();
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(x, top, pw * 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /** The real thing: 10 to 1, the year lighting up, confetti, rings over the globe. */
  function midnight(ctx, proj3, t, base, P, ev, left, spot) {
    const c = placeOf(P, ev), big = ev.stage === BIG, done = left <= 0, age = done ? -left : 0;
    const act = smooth(clamp(Math.min(ev.stage.drop - left, left + ev.stage.stay) / FADE));
    if (!c) return;
    if (done) rings(ctx, proj3, c, base, age, ev.stage.stay);
    const at = spot(c);
    if (!at) return;
    const k = base * Math.min(big ? 1.1 : 1, at.room / (258 * base));   // smaller where there's little space above the city
    if (k < 0.45 * base) return;
    const R = 44 * k, s = 76 * k, signTop = at.y - 14 * k - 1.62 * s, low = signTop - R + 2 * k;
    const travel = Math.max(0, Math.min(190 * k, low - R - 10 * k - (at.y - at.room))), y = low - travel * clamp(left / ev.stage.drop);
    const flash = done ? 1.6 * Math.exp(-age / 450) : 0, flick = age < 500 ? (Math.floor(age / 70) % 2 ? 1 : 0.35) : 1;
    ctx.save();
    ctx.globalAlpha = act;
    pole(ctx, at.x, at.y, low - travel - R - 7 * k, 5 * k);
    drawSign(ctx, at.x, signTop, s, P.year, done ? flick : 0, act);
    drawBall(ctx, at.x, y, R * (1 + 0.1 * flash), t, done ? act + flash : 0.15 + clamp(1 - left / 10e3) * 0.7);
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

  let warned = false;
  const NY = window.NewYear = { schedule, at: null };   // .at: freeze the animation, for screenshots
  window.Holiday.register('newyear', {
    info: 'New Year countdown and fireworks around the world',
    banner: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l2.2 7.3 7.3 2.2-7.3 2.2L12 20.5l-2.2-7.3L2.5 11l7.3-2.2z"/></svg>'
      + '<p><b class="ny-head"></b> <span class="ny-clock"></span><br><span class="ny-line"></span></p>',
    tick,
    /** Around a midnight: the city js/app.js should turn to, a little below the middle (see stepShot there). */
    shot(ms) {
      const P = schedule(ms), ev = event(P, ms, LEAD), c = ev && placeOf(P, ev);
      return c ? { key: ev.at, lon: c.lon, lat: Math.min(75, c.lat + 14) } : null;
    },
    draw(ctx, cam, proj3, k, w, h) {
      const t = NY.at != null ? NY.at : performance.now(), ms = window.Holiday.now(), P = schedule(ms);
      ctx.save();
      try {
        confetti(ctx, w, h, t, k);
        lights(ctx, proj3, k, P, ms);
        midnightLine(ctx, cam, proj3, k, P, ms, t);
        fireworks(ctx, proj3, k, w, h, P, ms, t);
        cityBall(ctx, cam, proj3, t, w, h, P, ms);
      } catch (e) {
        if (!warned) { warned = true; console.warn('[holiday]', e); }
      }
      ctx.restore();
    },
  });
})();
