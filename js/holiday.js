// Part of TERoomApp - created by Christopher Hunt (github.com/lucidium2000).
/* The Holiday switch: picks the theme for the date, and owns the button, the
 * banner at the top and the draw call. Off by default. By this device's date:
 *
 *   Dec 1 - 25       santa    (js/santa.js: Santa, the North Star, snow)
 *   Dec 26 - Jan 1   newyear  (js/newyear.js: New Year around the world)
 *   otherwise        none: the switch is hidden
 *
 * It's re-checked as the page runs, so a screen left on changes theme itself.
 * Any time of year: ?santa=1 or ?newyear=1 shows that theme, switched on.
 * ?holidaydate=2026-12-31T15:00:00Z pretends it's that moment (for testing). */
(function () {
  'use strict';
  const qs = new URLSearchParams(location.search);
  const btn = document.getElementById('holidayBtn');
  const pretend = Date.parse(qs.get('holidaydate') || '');
  const shift = isFinite(pretend) ? pretend - Date.now() : 0;
  const now = () => Date.now() + shift;

  const forced = ['newyear', 'santa'].find((n) => qs.has(n) && qs.get(n) !== '0') || null;
  function themeFor(ms) {
    if (forced) return forced;
    const d = new Date(ms), m = d.getMonth(), day = d.getDate();
    if (m === 11) return day <= 25 ? 'santa' : 'newyear';
    return m === 0 && day === 1 ? 'newyear' : null;
  }

  let on = false;
  try { on = localStorage.getItem('te-holiday') === '1'; } catch (_) { /* private mode */ }
  if (forced) on = true;
  else if (qs.get('santa') === '0') on = false;

  const banner = document.createElement('div');
  banner.className = 'holiday-banner';
  banner.hidden = true;
  document.body.appendChild(banner);

  const themes = {};
  let name = null, shown = null;   // the date's theme; the one whose banner is up
  function show() {
    name = themeFor(now());
    const th = themes[name], active = !!(on && th);
    if (shown !== (active ? name : null)) {
      shown = active ? name : null;
      banner.classList.remove('hush');
      banner.classList.toggle('newyear', shown === 'newyear');
      banner.style.opacity = '';
      const tip = document.querySelector('.ball-tip');
      if (tip) tip.hidden = true;
      banner.innerHTML = active ? th.banner || '' : '';
    }
    banner.hidden = !active || !th.banner;
    if (active && th.tick) th.tick(banner, now());
    if (!btn) return;
    if (th) {
      btn.dataset.info = th.info; btn.title = 'Holiday mode: ' + th.info;
      btn.removeAttribute('data-gone');
    } else btn.setAttribute('data-gone', '');   // out of season: the Layers panel leaves it out
    const pressed = String(active);
    if (btn.getAttribute('aria-pressed') !== pressed) {
      btn.setAttribute('aria-pressed', pressed);
      btn.querySelector('span').textContent = active ? 'Holiday: on' : 'Holiday: off';
    }
  }
  if (btn) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      on = !on;
      try { localStorage.setItem('te-holiday', on ? '1' : '0'); } catch (_) { /* */ }
      try { if (window.Sfx) window.Sfx.play('tap'); } catch (_) { /* */ }
      show();
    });
  }
  setInterval(show, 1000);   // the countdown, and the change of theme at midnight

  window.Holiday = {
    now,
    /** A theme: { info, banner? (html), draw(ctx, cam, proj3, k, w, h), tick?(bannerEl, ms), shot?(ms), linkAt?(x, y) }. */
    register(n, th) { themes[n] = th; show(); },
    get on() { return shown !== null; },
    get theme() { return name; },
    /** The web address a click at this point opens, or null (the New Year's ball). */
    linkAt(x, y) {
      const th = shown && themes[shown];
      return th && th.linkAt ? th.linkAt(x, y) : null;
    },
    /** Where the theme wants the camera now ({ key, lon, lat }), or null. */
    shot() {
      const th = shown && themes[shown];
      return th && th.shot ? th.shot(now()) : null;
    },
    /** Called by app.js after the other overlay layers (WebGL globe only). */
    draw(ctx, cam, proj3, k, w, h) {
      if (shown && cam) themes[shown].draw(ctx, cam, proj3, k, w, h);
    },
  };
  show();
})();
