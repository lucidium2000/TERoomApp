// Part of TERoomApp - created by Christopher Hunt (github.com/lucidium2000).
/* New Year around the world (the Holiday switch, Dec 26 - Jan 1; js/holiday.js).
 *
 * Before New Year's Eve: a countdown to this device's midnight, light confetti,
 * a star with the new year above the pole and a ThousandEyes blimp. From the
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
  const short = (ms) => { const m = Math.ceil(ms / MIN); return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : `${m} min`; };
  const names = (s) => s.names.slice(0, 2).join(' & ');
  function tick(el, ms) {
    const P = schedule(ms), left = P.local - ms;
    const past = P.stops.filter((s) => s.at <= ms), next = P.stops[past.length];
    const head = left > 0 ? `Next stop: ${P.year}` : `Happy New Year ${P.year}!`;
    const clock = left > 0 ? countdown(left) : '';
    let line;
    if (!past.length) line = 'ThousandEyes keeps watch until midnight, your time.';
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

  // ── The blimp ──────────────────────────────────────────
  const BW = 170, BH = 92, SC = 3, PERIOD = 46000;
  const BULBS = 11;
  let sprites = null;
  const logo = new Image();
  logo.onload = () => { sprites = null; };   // redrawn with the logo once it's in
  logo.src = 'assets/te-logo.png';
  function buildBlimp() {
    sprites = {};
    for (const dir of ['R', 'L']) {
      const c = document.createElement('canvas'); c.width = BW * SC; c.height = BH * SC;
      const g = c.getContext('2d');
      g.scale(SC, SC); g.translate(BW / 2, 40);
      g.save();
      if (dir === 'L') g.scale(-1, 1);
      g.lineJoin = 'round';
      // tail fins
      g.fillStyle = '#f15e22'; g.strokeStyle = '#7c2d12'; g.lineWidth = 0.8;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-42, 8 * s); g.lineTo(-68, 26 * s); g.lineTo(-74, 24 * s); g.lineTo(-62, 3 * s); g.closePath(); g.fill(); g.stroke(); }
      // gondola
      g.strokeStyle = '#94a3b8'; g.lineWidth = 0.9;
      for (const x of [-9, 11]) { g.beginPath(); g.moveTo(x, 22); g.lineTo(x * 0.9, 31); g.stroke(); }
      g.fillStyle = '#1e293b'; g.strokeStyle = '#facc15';
      g.beginPath(); if (g.roundRect) g.roundRect(-14, 30, 30, 10, 4); else g.rect(-14, 30, 30, 10); g.fill(); g.stroke();
      g.fillStyle = '#fde68a';
      for (const x of [-9, -2, 5]) g.fillRect(x, 32.6, 4.4, 3.6);
      // envelope, shaded from above, with orange nose and tail
      g.save();
      g.beginPath(); g.ellipse(0, 0, 66, 24, 0, 0, Math.PI * 2);
      const gr = g.createLinearGradient(0, -24, 0, 24);
      gr.addColorStop(0, '#f8fafc'); gr.addColorStop(0.45, '#dbe4ee'); gr.addColorStop(1, '#64748b');
      g.fillStyle = gr; g.fill(); g.clip();
      g.fillStyle = 'rgba(241,94,34,.92)'; g.fillRect(-70, -26, 20, 52); g.fillRect(52, -26, 20, 52);
      g.strokeStyle = 'rgba(30,41,59,.16)'; g.lineWidth = 0.7;
      for (const y of [8, 17]) { g.beginPath(); g.ellipse(0, 0, 66, y, 0, 0, Math.PI * 2); g.stroke(); }
      g.restore();
      g.strokeStyle = 'rgba(15,23,42,.55)'; g.lineWidth = 0.8;
      g.beginPath(); g.ellipse(0, 0, 66, 24, 0, 0, Math.PI * 2); g.stroke();
      g.restore();
      // The logo on its own dark panel, never mirrored so it always reads.
      const pw = 82, ph = 17;
      g.fillStyle = '#0b1424'; g.strokeStyle = '#facc15'; g.lineWidth = 0.9;
      g.beginPath(); if (g.roundRect) g.roundRect(-pw / 2, -ph / 2, pw, ph, 4); else g.rect(-pw / 2, -ph / 2, pw, ph); g.fill(); g.stroke();
      if (logo.complete && logo.naturalWidth) {
        const z = Math.min((pw - 8) / logo.naturalWidth, (ph - 3) / logo.naturalHeight), lw = logo.naturalWidth * z, lh = logo.naturalHeight * z;
        g.drawImage(logo, -lw / 2, -lh / 2, lw, lh);
      }
      sprites[dir] = c;
    }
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

  function blimp(ctx, cam, proj3, k, t, w, h) {
    if (!sprites) buildBlimp();
    const u = (t % PERIOD) / PERIOD, r = 1.3, tilt = 0.26;
    const at = (a) => proj3([0, 1, 2].map((j) => r * (Math.cos(a) * cam.e[j] + Math.sin(a) * (Math.cos(tilt) * cam.c[j] + Math.sin(tilt) * cam.n[j])) + 0.14 * cam.n[j]));
    // Zoomed out: round the globe, behind it half the time. Zoomed in: across the top of the screen.
    const orbit = cam.Rw * r < 0.62 * Math.min(w, h);
    let p, q, s;
    if (orbit) { const th = u * Math.PI * 2; p = at(th); q = at(th + 0.03); s = k * (0.72 + 0.33 * Math.sin(th)); }
    else {
      const v = u / 0.6, bn = bannerBox(), minY = (bn ? bn.bottom : 0) + 125 * k;
      const xy = (z) => [w + 120 * k - z * (w + 240 * k), Math.max(minY, h * (0.32 - 0.05 * Math.sin(z * Math.PI)))];
      if (v <= 1) { p = xy(v); q = xy(v + 0.002); }
      s = k;
    }
    if (!p || !q) { hush(false); return; }
    const flip = q[0] < p[0], y = p[1] + Math.sin(t / 900) * 3 * k;
    ctx.save();
    ctx.translate(p[0], y);
    ctx.rotate(Math.sin(t / 1300) * 0.03);
    ctx.scale(s, s);
    // propeller, then the airship, then a string of lights twinkling along its belly
    const px = flip ? 18 : -17;
    ctx.strokeStyle = 'rgba(226,232,240,.75)'; ctx.lineWidth = 1.6;
    const pr = 7 * Math.sin(t / 38);
    ctx.beginPath(); ctx.moveTo(px, 35 - pr); ctx.lineTo(px, 35 + pr); ctx.stroke();
    ctx.drawImage(sprites[flip ? 'L' : 'R'], -BW / 2, -40, BW, BH);
    for (let c = 0; c < 3; c++) {
      ctx.fillStyle = ['#fde047', '#fb923c', '#38bdf8'][c];
      ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(t / 480 + c * 1.05));
      ctx.beginPath();
      for (let i = c; i < BULBS; i += 3) { const x = -50 + i * 10, by = 24 * Math.sqrt(1 - (x / 66) ** 2); ctx.moveTo(x + 1.7, by); ctx.arc(x, by, 1.7, 0, Math.PI * 2); }
      ctx.fill();
    }
    ctx.restore();
    // Something to say once a lap, while it's out in front.
    const from = 0.15, LEN = 0.17;
    if (u > from && u < from + LEN) {
      const age = (u - from) * PERIOD, pop = Math.min(1, age / 220);
      bubble(ctx, p[0], y - 34 * s, k * (0.6 + 0.4 * pop), Math.min(1, (LEN * PERIOD - age) / 400), SAYINGS[ORDER[Math.floor(t / PERIOD) % ORDER.length]], w, TALK);
    } else hush(false);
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
        blimp(ctx, cam, proj3, k, t, w, h);
      } catch (e) {
        if (!warned) { warned = true; console.warn('[holiday]', e); }
      }
      ctx.restore();
    },
  });
})();
