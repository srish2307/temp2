/* Franbella loader: a cookie stretches until the page is ready, snaps, and opens like curtains.
   Pages say they are ready with a 'franbella:ready' event. Plays on the first page of a visit and on reload, not when moving between pages. */
(function () {
  'use strict';

  const loader = document.getElementById('site-loader');
  if (!loader) return;

  const root = document.documentElement;
  if (root.classList.contains('skip-loader') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    loader.remove();
    return;
  }

  const MIN_WAIT = 0.95;  // seconds the cookie is on screen before it may snap
  const MAX_WAIT = 4;     // never hold the page longer than this
  const CREAM = '#F8EDD8';
  // Chocolate is painted in four layers, dark at the edges to a wet highlight on top
  const CHOC = [
    { fill: '#34130C', size: 1, lift: 0 },
    { fill: '#5A2718', size: 0.74, lift: 0.14 },
    { fill: '#83442B', size: 0.34, lift: 0.4 },
    { fill: '#F3CFB0', size: 0.09, lift: 0.56 }
  ];
  const GOO = CHOC[1].fill, SHINE = '#B87856';

  const clamp = v => Math.max(0, Math.min(1, v));
  const inOut = u => u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
  const back = u => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;
  const f = n => n.toFixed(1);
  const random = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // Smooth, slightly uneven round shape
  function blob(x, y, r, seed, n, amp) {
    const rand = random(seed + 1), p = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, q = r * (1 + (rand() - 0.5) * 2 * amp);
      p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]);
    }
    let d = `M${f(p[0][0])} ${f(p[0][1])}`;
    for (let i = 0; i < n; i++) {
      const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], e = p[(i + 2) % n];
      d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
    }
    return d + 'Z';
  }

  const EDGE = blob(0, 0, 108, 7, 22, 0.014);
  const CHIPS = [[-58, -48, 15], [-8, -72, 12], [44, -54, 16], [76, -8, 12], [-84, 2, 12], [-34, -8, 17], [24, -8, 14], [-60, 48, 14], [-12, 38, 13], [36, 38, 17], [4, 80, 13], [62, 62, 10]];

  function cookie() {
    const rand = random(21);
    let crumbs = '';
    for (let i = 0; i < 46; i++) {
      const a = rand() * 6.28, q = Math.sqrt(rand()) * 94, r = 1.5 + rand() * 3.5;
      crumbs += `<ellipse cx="${f(Math.cos(a) * q)}" cy="${f(Math.sin(a) * q)}" rx="${f(r * 1.5)}" ry="${f(r)}" fill="${i % 2 ? '#FBDC9F' : '#BF7633'}" opacity=".5"/>`;
    }
    const chips = CHIPS.map(([x, y, r], i) =>
      `<path d="${blob(x + 1.5, y + 3, r * 1.08, i + 40, 7, 0.13)}" fill="#A9632B"/><path d="${blob(x, y, r, i + 40, 7, 0.13)}" fill="${GOO}"/>
       <path d="M${f(x - r * 0.5)} ${f(y - r * 0.1)}Q${f(x - r * 0.4)} ${f(y - r * 0.55)} ${f(x + r * 0.1)} ${f(y - r * 0.55)}" fill="none" stroke="${SHINE}" stroke-width="${f(r * 0.24)}" stroke-linecap="round"/>`).join('');
    return `<path d="${EDGE}" transform="translate(0 8)" fill="#A65F27"/><path d="${EDGE}" fill="url(#ld-gold)"/>${crumbs}
      <path d="M-88-28q14 6 18 20M14-96q-2 14 8 22M90 24q-14 2-20 14M-40 88q2-12-6-20" fill="none" stroke="#B86E2E" stroke-width="3" stroke-linecap="round" opacity=".6"/>${chips}`;
  }

  // The jagged line the cookie breaks along
  const jag = [];
  for (let y = -132; y <= 132; y += 6) jag.push([6 * Math.sin(y / 15) + 3 * Math.sin(y / 6.7), y]);
  const toPath = points => points.map(p => p.map(f).join(' ')).join('L');
  const line = toPath(jag), centre = toPath(jag.slice(7, -7));

  const half = side => `<g data-half="${side}"><g clip-path="url(#ld-${side})">${cookie()}<g clip-path="url(#ld-edge)">
      <path d="M${line}" fill="none" stroke="#C17A35" stroke-width="18"/>
      ${[[38, CHOC[0].fill], [30, CHOC[1].fill]].map(([w, c]) => `<path d="M${centre}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}</g></g></g>`;

  loader.setAttribute('role', 'status');
  loader.setAttribute('aria-label', 'Loading Franbella Bakehouse');
  loader.style.cssText = 'position:fixed;inset:0;z-index:2000;background:none;opacity:1;overflow:hidden';
  loader.innerHTML = `<svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid meet" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;max-width:100%;max-height:100%;overflow:visible">
    <defs>
      <radialGradient id="ld-gold" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#F6C980"/><stop offset=".55" stop-color="#E5A656"/><stop offset="1" stop-color="#CB7F37"/></radialGradient>
      <clipPath id="ld-edge"><path d="${EDGE}"/><path d="${EDGE}" transform="translate(0 8)"/></clipPath>
      <clipPath id="ld-l"><path d="M${line}L-200 132L-200-132Z"/></clipPath>
      <clipPath id="ld-r"><path d="M${line}L200 132L200-132Z"/></clipPath>
    </defs>
    <rect data-curtain="l" x="-3000" y="-3000" width="3200.5" height="6400" fill="${CREAM}"/>
    <rect data-curtain="r" x="199.5" y="-3000" width="3200" height="6400" fill="${CREAM}"/>
    <ellipse data-shadow cx="200" cy="272" rx="60" ry="6" fill="#E2D2B2"/>
    ${half('l')}${half('r')}
    <g data-choc>${CHOC.map(layer => `<path fill="${layer.fill}"/>`).join('')}</g>
    <image data-logo href="assets/logos/Logo%201.svg" x="140" y="296" width="120" height="47"/>
  </svg>`;

  const $ = selector => loader.querySelector(selector);
  const el = {
    l: $('[data-half="l"]'), r: $('[data-half="r"]'), cl: $('[data-curtain="l"]'), cr: $('[data-curtain="r"]'),
    shadow: $('[data-shadow]'), choc: $('[data-choc]'), logo: $('[data-logo]')
  };
  // Chocolate strands and how far each one stretches before it snaps
  // (left end, right end, thickness, limit, sag): one heavy pour in the middle with stray threads around it
  const strands = [[11, 12, 7, 44, 0.08], [17, 16, 20, 68, 0.1], [22, 23, 36, 97, 0.2], [28, 27, 22, 80, 0.26], [34, 33, 8, 38, 0.12]]
    .map(([i, j, h, limit, sag]) => ({ i, j, h, limit, sag, snapped: 0 }));

  // Turns a centre line with a thickness at each point into one path per chocolate layer
  function pour(paths, points) {
    CHOC.forEach((layer, n) => {
      const top = [], bottom = [];
      for (const [x, y, t] of points) {
        const cy = y - t * layer.lift, half = t * layer.size;
        top.push(`${f(x)} ${f(cy - half)}`);
        bottom.unshift(`${f(x)} ${f(cy + half)}`);
      }
      paths[n] += `M${top.concat(bottom).join('L')}Z`;
    });
  }

  // The cookie is drawn 216 units wide and scaled down, so the logo and cookie sit comfortably together
  const SCALE = 0.66, CENTRE_Y = 188;

  function draw(time, drop, pull, part) {
    const distance = pull + part, angle = pull * 0.13, y = (drop - 1) * 420;
    const place = `translate(200 ${CENTRE_Y}) scale(${SCALE})`;
    el.l.setAttribute('transform', `${place} translate(${-distance} ${y}) rotate(${-angle})`);
    el.r.setAttribute('transform', `${place} translate(${distance} ${y}) rotate(${angle})`);
    el.choc.setAttribute('transform', place);
    el.cl.setAttribute('transform', `translate(${-part * SCALE} 0)`);
    el.cr.setAttribute('transform', `translate(${part * SCALE} 0)`);
    const visible = 1 - clamp(part / 30);
    el.shadow.setAttribute('rx', 62 * clamp(drop) + pull * 0.6);
    el.shadow.setAttribute('opacity', visible);
    el.logo.setAttribute('opacity', visible * clamp(time / 0.3));

    const at = (side, i) => {
      const a = side * angle * Math.PI / 180, x = jag[i][0] + side * 13, jy = jag[i][1];
      return [side * distance + x * Math.cos(a) - jy * Math.sin(a), y + x * Math.sin(a) + jy * Math.cos(a)];
    };
    const paths = CHOC.map(() => ''), STEPS = 28;
    if (pull > 0.5) for (const s of strands) {
      const [x1, y1] = at(-1, s.i), [x2, y2] = at(1, s.j), gap = x2 - x1;
      if (!s.snapped && pull > s.limit) { s.snapped = time; s.dropX = (x1 + x2) / 2; s.dropY = (y1 + y2) / 2 + gap * s.sag; }
      const points = [];
      if (!s.snapped) {
        // Pooled at both ends, thinning to a thread that sags, with a bead gathering at the lowest point
        const thread = Math.max(1.5, s.h * 1.25 * Math.exp(-((Math.max(0, gap - 26) / 95) ** 1.5) * 2.4)), sag = gap * s.sag * (1 + 0.06 * Math.sin(time * 3 + s.i));
        const bead = Math.min(s.h * 0.34, gap / 26);
        for (let k = 0; k <= STEPS; k++) {
          const u = k / STEPS, edge = Math.abs(2 * u - 1);
          const swell = bead * Math.exp(-(((u - 0.52) / 0.07) ** 2));
          points.push([x1 + gap * u, y1 + (y2 - y1) * u + sag * (1 - edge ** 2) + swell * 0.5, thread + (s.h - thread) * edge ** 2.6 + swell]);
        }
        pour(paths, points);
      } else {
        // Each end droops into a short drip, and the bead falls
        const since = time - s.snapped, len = Math.min(17, s.h) + 30 * Math.exp(-since * 9);
        for (const [x, y0, dir] of [[x1, y1, 1], [x2, y2, -1]]) {
          const tail = [];
          for (let k = 0; k <= 14; k++) {
            const u = k / 14;
            tail.push([x + dir * len * u, y0 + len * u * u * (0.5 + since), s.h * (0.6 * (1 - u) ** 2 + 0.4 * Math.sqrt(Math.max(0, 1 - u * u)))]);
          }
          pour(paths, dir > 0 ? tail : tail.reverse());
        }
        if (since < 0.6) {
          const size = Math.min(6, s.h * 0.4), y0 = s.dropY + 1100 * since * since, drop = [];
          for (let k = 0; k <= 10; k++) {
            const u = k / 10 * 2 - 1;
            drop.push([s.dropX + size * u, y0, size * 1.25 * Math.sqrt(Math.max(0, 1 - u * u))]);
          }
          pour(paths, drop);
        }
      }
    }
    paths.forEach((d, n) => el.choc.children[n].setAttribute('d', d));
  }

  let ready = false, started = 0, released = 0, heldPull = 0;
  document.body.classList.add('loading');
  window.addEventListener('franbella:ready', () => { ready = true; }, { once: true });

  function done() {
    document.body.classList.remove('loading');
    loader.remove();
  }

  function frame(now) {
    if (!started) started = now;
    const time = (now - started) / 1000;
    const drop = back(clamp(time / 0.45));
    let pull, part = 0;
    if (!released) {
      // Stretch, then breathe in and out for as long as the page needs
      const stretch = clamp((time - 0.45) / 0.4);
      pull = 17 * inOut(stretch) + (stretch === 1 ? 4 * Math.sin((time - 0.85) * 3) : 0);
      if ((ready && time > MIN_WAIT) || time > MAX_WAIT) {
        released = time;
        heldPull = pull;
        try { sessionStorage.setItem('franbella:skipLoader', '1'); } catch {}
      }
    } else {
      const since = time - released;
      pull = heldPull + (104 - heldPull) * inOut(clamp(since / 0.6));
      part = 2600 * clamp((since - 0.55) / 0.6) ** 3;
      if (since > 0.7) document.body.classList.remove('loading');
      if (since > 1.2) { done(); return; }
    }
    draw(time, drop, pull, part);
    window.requestAnimationFrame(frame);
  }
  draw(0, 0, 0, 0);
  window.requestAnimationFrame(frame);

  // Frames stop in a background tab, so make sure the page is never left locked
  window.setTimeout(() => { if (loader.isConnected) done(); }, (MAX_WAIT + 2) * 1000);
}());
