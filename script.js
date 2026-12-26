/* Franbella homepage */
(function () {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Header ----------
  const header = $('.site-header');
  const setHeader = () => header.classList.toggle('scrolled', window.scrollY > 60);
  setHeader();
  window.addEventListener('scroll', setHeader, { passive: true });

  const toggle = $('.menu-toggle'), nav = $('.main-nav');
  const setMenu = open => {
    toggle.setAttribute('aria-expanded', String(open));
    $('.sr-only', toggle).textContent = open ? 'Close menu' : 'Open menu';
    nav.classList.toggle('open', open);
    document.body.classList.toggle('menu-open', open);
  };
  toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') setMenu(false); });

  $('#footer-year').textContent = new Date().getFullYear();

  // ---------- Boxes (same localStorage keys as menu-order.js) ----------
  const SIZES = { cookies: [4, 6], brownies: [4, 6] };
  const groupOf = item => item.category === 'assorted-boxes' ? 'assorted' : item.category?.startsWith('brownie') ? 'brownies' : 'cookies';
  const count = items => items.reduce((sum, item) => sum + Number(item.qty || 0), 0);
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  };

  function loadBoxes() {
    const cart = read('bakery_cart', []);
    let boxes = read('bakery_boxes', null);
    boxes = Array.isArray(boxes) ? boxes.filter(box => box?.id && Array.isArray(box.items)) : [];
    if (!boxes.length) boxes = [{ id: 'box-1', size: 4, items: [] }];
    let activeId = null;
    try { activeId = localStorage.getItem('bakery_active_box'); } catch {}
    const active = boxes.find(box => box.id === activeId) || boxes[0];
    if (Array.isArray(cart)) active.items = cart;   // the menu page treats bakery_cart as the open box
    boxes.forEach(box => { box.group = box.items[0] ? groupOf(box.items[0]) : null; });
    return { boxes, active };
  }

  function saveBoxes(boxes, active) {
    localStorage.setItem('bakery_boxes', JSON.stringify(boxes));
    localStorage.setItem('bakery_active_box', active.id);
    localStorage.setItem('bakery_cart', JSON.stringify(active.items));
    localStorage.setItem('bakery_box_size', String(active.size));
  }

  async function addToBox(product) {
    const { boxes, active } = loadBoxes();
    const group = groupOf(product);
    let box = await window.FranbellaBoxes.choose(boxes, active, group);
    if (!box) return 0;
    if (box === 'new') {
      box = { id: `box-${Date.now()}`, size: 4, items: [] };
      boxes.push(box);
    }
    const existing = box.items.find(item => item.id === product.id);
    if (existing) existing.qty += 1;
    else box.items.push({ id: product.id, name: product.name, category: product.category, price: product.pricePerPiece, boxSize: 'piece', qty: 1 });
    settle(box, group);
    saveBoxes(boxes, box);
    return boxes.indexOf(box) + 1;
  }

  function removeFromBox(product) {
    const { boxes, active } = loadBoxes();
    const has = box => box.items.some(item => item.id === product.id);
    const box = has(active) ? active : boxes.findLast(has);
    if (!box) return;
    box.items.find(item => item.id === product.id).qty -= 1;
    box.items = box.items.filter(item => item.qty > 0);
    settle(box, groupOf(product));
    saveBoxes(boxes, box);
  }

  function settle(box, group) {
    box.items.forEach(item => { item.lineTotal = item.qty * item.price; });
    box.group = box.items.length ? group : null;
    box.size = group === 'assorted' ? Math.max(1, count(box.items)) : SIZES[group].find(size => size >= count(box.items));
  }

  let products = [];
  function renderBar() {
    const { boxes } = loadBoxes();
    window.FranbellaBoxes.sync($$('.product'), boxes);
    const filled = boxes.filter(box => box.items.length);
    let bar = $('.box-bar');
    if (!filled.length) { bar?.remove(); return; }
    if (!bar) {
      bar = document.createElement('aside');
      bar.className = 'box-bar';
      bar.setAttribute('aria-label', 'Your boxes');
      document.body.append(bar);
    }
    const items = filled.flatMap(box => box.items);
    const pictures = [...new Set(items.map(item => item.id))].map(id => products.find(p => p.id === id)).filter(Boolean).slice(0, 3);
    const { contents, status, unfinished } = window.FranbellaBoxes.summary(boxes);
    const total = items.reduce((sum, item) => sum + item.qty * item.price, 0);
    // Opens on the first box that still needs filling
    window.FranbellaBoxes.patch(bar, `<span class="bar-pictures">${pictures.map(p => `<img src="${escapeHtml(p.image)}" alt="" width="44" height="44">`).join('')}</span>
      <p><strong>${contents}</strong><span>${status}</span></p>
      <p class="bar-total">Rs ${total.toLocaleString('en-IN')}</p>
      <a class="button button-light" href="menu-order.html#make-your-box" data-box="${escapeHtml((unfinished[0] || filled[0]).id)}">${unfinished.length ? 'Complete your Order' : 'Checkout'}</a>`);
  }

  document.addEventListener('click', event => {
    const chip = event.target.closest('[data-box]');
    if (!chip) return;
    const { boxes } = loadBoxes();
    saveBoxes(boxes, boxes.find(box => box.id === chip.dataset.box));
  });

  let toastTimer;
  function toast(message) {
    let el = $('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.append(el);
    }
    el.textContent = message;
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // ---------- Best sellers ----------
  const row = $('#best-sellers');
  const STAR = 'cookie-molten-nutella-lava';   // shown large; the other best sellers sit beside it
  function renderProducts() {
    const best = products.filter(p => p.bestseller).sort((a, b) => (b.id === STAR) - (a.id === STAR));
    row.innerHTML = best.map((p, i) => {
      const group = groupOf(p);
      const name = escapeHtml(group === 'assorted' ? p.name : p.name.replace(/\s+(Cookie|Brownie)$/i, ''));
      const kindLabel = group === 'brownies' ? 'Brownie' : group === 'assorted' ? 'Assorted Box' : 'Cookie';
      const altText = group === 'assorted' ? `Eggless ${name}` : `Eggless ${name} ${group === 'brownies' ? 'brownie' : 'cookie'}`;
      return `<article class="product${i ? '' : ' product-star'}" data-id="${escapeHtml(p.id)}">
        <a class="product-photo" href="menu-order.html"><img src="${escapeHtml(i ? p.image : p.image.replace('.webp', '-large.webp'))}" alt="${altText}" loading="lazy" width="640" height="640"></a>
        <div class="product-body"><p class="kind">${kindLabel}</p>
        <h3>${name}</h3>
        <p class="price">Rs ${Number(p.pricePerPiece).toFixed(2)}</p>
        <p class="about">${escapeHtml(p.description)}</p>
        <div class="product-actions">
          ${window.FranbellaBoxes.actions(name)}
        </div></div></article>`;
    }).join('');
  }
  row.addEventListener('click', event => {
    const card = event.target.closest('.product');
    if (!card) return;
    const change = window.FranbellaBoxes.change(event, card);
    const product = products.find(p => p.id === card.dataset.id);
    const failed = () => toast('Your browser is blocking storage, so boxes cannot be saved.');
    if (change < 0) {
      try { removeFromBox(product); renderBar(); } catch { failed(); }
    }
    if (change > 0) {
      const first = Boolean(event.target.closest('.btn-add'));
      addToBox(product).then(number => {
        if (!number) return;
        renderBar();
        if (first) toast(`${product.name} added to ${groupOf(product) === 'assorted' ? 'Assorted Box' : 'Box ' + number}`);
      }).catch(failed);
    }
  });

  const menuReady = fetch('menu.json', { cache: 'no-cache' }).then(response => response.json())
    .catch(() => window.FRANBELLA_MENU_DATA || { products: [] })
    .then(data => { products = data.products || []; renderProducts(); renderBar(); });
  window.addEventListener('pageshow', event => { if (event.persisted) renderBar(); });

  // ---------- Side-scrolling rows ----------
  $$('.rail-nav').forEach(controls => {
    const buttons = $$('button', controls), rail = document.getElementById(buttons[0].dataset.rail);
    const update = () => {
      buttons[0].disabled = rail.scrollLeft < 8;
      buttons[1].disabled = rail.scrollLeft > rail.scrollWidth - rail.clientWidth - 8;
    };
    controls.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (button) rail.scrollBy({ left: Number(button.dataset.dir) * (rail.children[0].offsetWidth + 32), behavior: 'smooth' });
    });
    rail.addEventListener('scroll', update, { passive: true });
    new ResizeObserver(update).observe(rail);
  });

  // One question open at a time
  $$('.faq-list details').forEach((item, i, all) => item.addEventListener('toggle', () => {
    if (item.open) all.forEach(other => { if (other !== item) other.open = false; });
  }));

  // ---------- On scroll ----------
  const onSight = (elements, margin, action) => {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      observer.unobserve(entry.target);
      action(entry.target);
    }), { rootMargin: margin });
    elements.forEach(element => observer.observe(element));
  };
  onSight($$('[data-reveal]'), '100000px 0px -12% 0px',   // the huge top margin includes anything already scrolled past
    element => element.classList.add('is-visible'));

  // ---------- Hero: bakes drift with the cursor ----------
  // x and y run from -1 to 1 across the hero. depth: 1 = closest bake, 3 = furthest.
  // Returns pixels to shift. No turning: tilted brownies and labels look crooked.
  function bakeMotion(x, y, depth) {
    const reach = 26 / depth;
    return { shiftX: x * reach, shiftY: y * reach };
  }

  const hero = $('.hero');
  if (window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) {
    const bakes = [['.bake-molten', 1], ['.bake-biscoff', 2], ['.bake-pistachio', 3]].map(([name, depth]) => ({ el: $(name), depth }));
    const move = (x, y) => bakes.forEach(({ el, depth }) => {
      const { shiftX, shiftY } = bakeMotion(x, y, depth);
      el.style.translate = `${shiftX}px ${shiftY}px`;
    });
    hero.addEventListener('pointermove', event => {
      const box = hero.getBoundingClientRect();
      move((event.clientX - box.left) / box.width * 2 - 1, (event.clientY - box.top) / box.height * 2 - 1);
    });
    hero.addEventListener('pointerleave', () => move(0, 0));
  }

  // Tell the loader to open once the first screen can be drawn properly
  const heroImages = $$('.hero img').map(img => img.decode().catch(() => {}));
  Promise.all([menuReady, document.fonts.ready, ...heroImages]).finally(() => window.dispatchEvent(new Event('franbella:ready')));
})();
