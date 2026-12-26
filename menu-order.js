/* ================================================================
   Menu + Order Page — menu-order.js
   Loads config.json + menu.json, renders products + cart
   ================================================================ */

(function () {
  'use strict';

  const menuToggle = document.querySelector('.menu-toggle');
  const mainNav = document.querySelector('.main-nav');
  if (menuToggle && mainNav) {
    menuToggle.addEventListener('click', () => {
      const open = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', String(!open));
      mainNav.classList.toggle('open', !open);
      document.body.classList.toggle('menu-open', !open);
      const label = menuToggle.querySelector('.sr-only');
      if (label) label.textContent = open ? 'Open menu' : 'Close menu';
    });
  }

  // ----------------------------------------------------------------
  // Config & Menu (loaded from JSON files)
  // ----------------------------------------------------------------
  let CONFIG = null;
  let MENU_DATA = null;
  let deliveryCharge = 50;

  async function loadData() {
    try {
      const [cfgRes, menuRes] = await Promise.all([
        fetch('config.json', { cache: 'no-cache' }),
        fetch('menu.json', { cache: 'no-cache' })   // always ask for the newest prices
      ]);
      CONFIG = await cfgRes.json();
      MENU_DATA = await menuRes.json();
    } catch (e) {
      console.error('Failed to load config/menu JSON', e);
      CONFIG = {};
      MENU_DATA = window.FRANBELLA_MENU_DATA || { products: [], deliveryCharge: 50, whatsappNumber: '918826105137' };
    }
    const configuredDeliveryCharge = Number(MENU_DATA.deliveryCharge);
    deliveryCharge = Number.isFinite(configuredDeliveryCharge) && configuredDeliveryCharge >= 0
      ? configuredDeliveryCharge
      : 50;
    applyFestival();
    renderPage();
    initCart();
    window.dispatchEvent(new Event('franbella:ready'));
  }

  // ----------------------------------------------------------------
  // Festival (from config)
  // ----------------------------------------------------------------
  function applyFestival() {
    if (!CONFIG || !CONFIG.festival) return;
    const flag = CONFIG.festival.enabled || 'normal';
    document.querySelectorAll('.festival').forEach(section => {
      section.style.display = 'none';
    });
    if (flag !== 'normal') {
      const fest = document.getElementById('festival-' + flag);
      if (fest) fest.style.display = 'block';
    }
    document.body.classList.add('festive-' + flag);
  }

  // ----------------------------------------------------------------
  // Helpers
  // ----------------------------------------------------------------
  function esc(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function fmtMoney(n) {
    return 'Rs ' + n.toLocaleString('en-IN', { minimumFractionDigits: 2 });
  }

  // ----------------------------------------------------------------
  // Render product grid
  // ----------------------------------------------------------------
  function renderPage() {
    const grid = document.getElementById('product-grid');
    const tabs = document.getElementById('menu-tabs');
    if (!MENU_DATA?.products || !grid || !tabs) return;

    const catById = new Map((MENU_DATA.categories || []).map(c => [c.id, c]));
    grid.innerHTML = MENU_DATA.products.map((p, index) => {
      const group = productGroup(p);
      const catFilter = catById.get(p.category)?.filter || group;
      const cardFilters = group === 'assorted' && p.name.toLowerCase().includes('brownie')
        ? `${catFilter} brownies`
        : catFilter;
      const name = esc(group === 'assorted' ? p.name : p.name.replace(/\s+(Cookie|Brownie)$/i, ''));
      const unavailable = p.availability === 'unavailable';
      const kindLabel = group === 'brownies' ? 'Brownie' : group === 'assorted' ? 'Assorted Box' : 'Cookie';
      const altText = group === 'assorted' ? `Eggless ${name}` : `Eggless ${name} ${group === 'brownies' ? 'brownie' : 'cookie'}`;
      return `
        <article class="product" data-id="${esc(p.id)}" data-group="${group}" data-filters="${esc(cardFilters)}" data-order="${index}">
          ${p.bestseller ? '<span class="badge">Bestseller</span>' : ''}
          <div class="product-photo"><img src="${esc(p.image)}" alt="${altText}" width="640" height="640" ${index > 3 ? 'loading="lazy"' : ''}></div>
          <p class="kind">${kindLabel}</p>
          <h3>${name}</h3>
          <p class="price">${fmtMoney(p.pricePerPiece || 0)}</p>
          <p class="about">${esc(p.description)}</p>
          <div class="product-actions">
            ${unavailable ? '<button class="button" type="button" disabled>Unavailable</button>' : window.FranbellaBoxes.actions(name)}
          </div>
        </article>`;
    }).join('');

    const filters = new Map((MENU_DATA.categories || []).map(category => [category.filter, category.label]));
    tabs.innerHTML = [['all', 'All'], ...filters].map(([filter, label]) =>
      `<button type="button" data-category="${esc(filter)}" aria-pressed="${filter === 'all'}">${esc(label)}</button>`).join('');
  }

  // ----------------------------------------------------------------
  // Cart
  // ----------------------------------------------------------------
  // Browsers can block storage; ordering should still work for the current visit
  function storeGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function storeSet(key, value) {
    try { localStorage.setItem(key, value); } catch { /* not saved */ }
  }

  function readStored(key, fallback) {
    try {
      const value = storeGet(key);
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  }

  let cart = readStored('bakery_cart', []);
  if (!Array.isArray(cart)) cart = [];
  let orderMode = storeGet('bakery_order_mode') || 'pickup';
  let selectedBoxSize = Number(storeGet('bakery_box_size')) || 4;

  const productGroup = product => {
    if (product?.category === 'assorted-boxes') return 'assorted';
    return product?.category?.startsWith('brownie') ? 'brownies' : 'cookies';
  };
  const groupLabel = group => group === 'brownies' ? 'brownies' : group === 'assorted' ? 'assorted box' : 'cookies';
  const currentBoxGroup = () => cart[0] ? productGroup(cart[0]) : null;
  let boxes = readStored('bakery_boxes', null);
  boxes = Array.isArray(boxes) ? boxes.filter(box => box?.id && Array.isArray(box.items)) : [];
  if (!boxes.length) {
    boxes = [{ id: 'box-1', size: selectedBoxSize, group: currentBoxGroup(), items: cart }];
  }
  let activeBoxId = storeGet('bakery_active_box') || boxes[0].id;
  if (!boxes.some(box => box.id === activeBoxId)) activeBoxId = boxes[0].id;
  selectedBoxSize = fitBoxSize(boxCount(cart), currentBoxGroup());

  const CART_KEY = 'bakery_cart';
  const MODE_KEY = 'bakery_order_mode';

  function maxBoxSize() {
    return 6;
  }

  // The smallest box that holds this many bakes
  function fitBoxSize(count, group) {
    if (group === 'assorted') return Math.max(1, count);
    return [4, 6].find(size => size >= count) || maxBoxSize();
  }

  const els = {
    cartItems: document.getElementById('cart-items'),
    cartModeSelect: document.getElementById('cart-mode'),
    checkoutForm: document.getElementById('checkout-details'),
    orderName: document.getElementById('order-name'),
    orderPhone: document.getElementById('order-phone'),
    orderPhoneHint: document.getElementById('order-phone-hint'),
    orderAddress: document.getElementById('order-address'),
    orderAddressField: document.querySelector('.delivery-address-field'),
    deliveryRadiusNote: document.getElementById('delivery-radius-note'),
    orderDate: document.getElementById('order-date'),
    orderTime: document.getElementById('order-time'),
    orderNotes: document.getElementById('order-notes'),
    stickyBarTotal: document.getElementById('cart-bar-total'),
    cartDrawer: document.getElementById('cart-drawer'),
    cartTitle: document.getElementById('cart-title'),
    stickyCheckout: document.getElementById('cart-checkout-btn'),
    boxTray: document.getElementById('box-tray'),
  };

  function activeBox() {
    return boxes.find(box => box.id === activeBoxId) || boxes[0];
  }

  function boxCount(items) {
    return (items || []).reduce((sum, item) => sum + Number(item.qty || 0), 0);
  }

  function saveCustomerDetails() {
    const details = {
      name: els.orderName?.value || '',
      phone: els.orderPhone?.value || '',
      address: els.orderAddress?.value || '',
      date: els.orderDate?.value || '',
      time: els.orderTime?.value || '',
      notes: els.orderNotes?.value || ''
    };
    storeSet('bakery_customer_details', JSON.stringify(details));
  }

  function restoreCustomerDetails() {
    const details = readStored('bakery_customer_details', {});
    if (!details || typeof details !== 'object') return;
    if (els.orderName) els.orderName.value = details.name || '';
    if (els.orderPhone) els.orderPhone.value = details.phone || '';
    if (els.orderAddress) els.orderAddress.value = details.address || '';
    if (els.orderDate) els.orderDate.value = details.date || '';
    if (els.orderTime) els.orderTime.value = details.time || '';
    if (els.orderNotes) els.orderNotes.value = details.notes || '';
  }

  function persistBoxes() {
    const box = activeBox();
    if (box) {
      box.items = cart;
      box.size = selectedBoxSize;
      box.group = currentBoxGroup();
    }
    storeSet(CART_KEY, JSON.stringify(cart));
    storeSet('bakery_boxes', JSON.stringify(boxes));
    storeSet('bakery_active_box', activeBoxId);
    storeSet('bakery_box_size', String(selectedBoxSize));
  }

  function boxTitle(box) {
    if (box?.group === 'assorted') return 'Assorted Box';
    const customBoxes = boxes.filter(b => b.group !== 'assorted');
    return `Box ${Math.max(1, customBoxes.indexOf(box) + 1)}`;
  }

  function renderBoxTray() {
    if (!els.boxTray || !MENU_DATA?.products) return;
    window.FranbellaBoxes.sync(document.querySelectorAll('.product'), boxes);
    window.FranbellaBoxes.patch(els.boxTray, boxes.map(box => {
      const items = box.items || [];
      // Up to three pictures: different flavours first, then repeats if there are more pieces
      const flavours = items.map(item => MENU_DATA.products.find(product => product.id === item.id)).filter(Boolean);
      const pictures = Math.min(3, Math.max(flavours.length, boxCount(items)));
      const bakes = flavours.length ? Array.from({ length: pictures }, (_, n) => flavours[n % flavours.length]) : [];
      const thumbs = bakes.map(product => `<img src="${esc(product.image)}" alt="" width="34" height="34">`).join('');
      return `<button type="button" class="box-chip" data-action="select-box" data-box-id="${esc(box.id)}"${box.id === activeBoxId ? ' aria-current="true"' : ''}>
        <span class="box-thumbs">${thumbs || '+'}</span>
        <span><strong>${boxTitle(box)}</strong>${boxSummary(box)}</span>
      </button>`;
    }).join('') + '<button type="button" class="box-add" data-action="add-box">+ Add Another Box</button>');
    const current = els.boxTray.querySelector('[aria-current]');
    if (current) els.boxTray.scrollLeft = current.offsetLeft - els.boxTray.offsetLeft - 16;
  }

  function boxSummary(box) {
    if (box.group === 'assorted') {
      const qty = boxCount(box.items);
      return `${qty} ${qty === 1 ? 'box' : 'boxes'}`;
    }
    const label = box.group === 'brownies' ? 'Brownies' : box.group === 'cookies' ? 'Cookies' : 'Choose bakes';
    return `${label} · ${boxCount(box.items)}/${box.size}`;
  }

  function saveCart() {
    selectedBoxSize = fitBoxSize(boxCount(cart), currentBoxGroup());
    persistBoxes();
    renderCart();
    updateStickyBar();
    renderBoxTray();
  }

  function openBox(box) {
    persistBoxes();
    if (!box) {
      box = { id: `box-${Date.now()}`, size: 4, group: null, items: [] };
      boxes.push(box);
    }
    activeBoxId = box.id;
    cart = box.items;
  }

  async function addToCart(product) {
    persistBoxes();
    const box = await window.FranbellaBoxes.choose(boxes, activeBox(), productGroup(product));
    if (!box) return false;
    openBox(box === 'new' ? null : box);
    const price = product.pricePerPiece || 0;
    const existing = cart.find(item => item.id === product.id);
    if (existing) {
      existing.qty += 1;
      existing.lineTotal = existing.qty * price;
    } else {
      cart.push({ id: product.id, name: product.name, category: product.category, price, boxSize: 'piece', qty: 1, lineTotal: price });
    }
    saveCart();
    return true;
  }

  function removeFromCart(cartKey) {
    cart = cart.filter(i => i.id !== cartKey);
    saveCart();
  }

  function updateQty(cartKey, delta) {
    const item = cart.find(i => i.id === cartKey);
    if (!item) return;
    const group = currentBoxGroup();
    const max = maxBoxSize(group);
    if (delta > 0 && group !== 'assorted') {
      if (cart.reduce((sum, entry) => sum + entry.qty, 0) + 1 > max) {
        showToast(`Your Box of ${max} is full. Start another box to add more.`);
        return;
      }
    }
    item.qty += delta;
    if (item.qty <= 0) {
      removeFromCart(cartKey);
      return;
    }
    item.lineTotal = item.qty * item.price;
    saveCart();
  }

  function earliestOrderDateStr() {
    const now = new Date();
    if (now.getHours() >= 6) now.setDate(now.getDate() + 1);
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Orders placed before 6:00 AM are processed same day; from 6:00 AM onwards, next day
  function validateNotice() {
    if (!els.orderDate) return;
    const minDate = earliestOrderDateStr();
    els.orderDate.min = minDate;
    if (els.orderDate.value && els.orderDate.value < minDate) {
      els.orderDate.setCustomValidity('Orders placed from 6:00 AM onwards are available from tomorrow.');
    } else {
      els.orderDate.setCustomValidity('');
    }
    if (els.orderTime) els.orderTime.setCustomValidity('');
  }

  function validatePhoneNumber() {
    const phone = els.orderPhone;
    const hint = els.orderPhoneHint;
    if (!phone || !hint) return true;

    const value = phone.value.trim();
    const digits = value.replace(/\D/g, '');
    const isValid = /^(?:[6-9]\d{9}|91[6-9]\d{9}|0[6-9]\d{9})$/.test(digits);

    if (!value) {
      phone.setCustomValidity('');
      phone.setAttribute('aria-invalid', 'false');
      hint.textContent = 'Enter a 10-digit Indian mobile number.';
      hint.classList.remove('is-error', 'is-valid');
      return false;
    }

    if (!isValid) {
      const message = 'Enter a valid 10-digit Indian mobile number.';
      phone.setCustomValidity(message);
      phone.setAttribute('aria-invalid', 'true');
      hint.textContent = message;
      hint.classList.add('is-error');
      hint.classList.remove('is-valid');
      return false;
    }

    phone.setCustomValidity('');
    phone.setAttribute('aria-invalid', 'false');
    hint.textContent = 'Mobile number looks good.';
    hint.classList.remove('is-error');
    hint.classList.add('is-valid');
    return true;
  }

  function boxItems(box) {
    return box && box.id === activeBoxId ? cart : (box ? box.items || [] : []);
  }

  function boxSubtotal(box) {
    return boxItems(box).reduce((sum, item) => sum + Number(item.lineTotal || 0), 0);
  }

  function cartSubtotalVal() {
    return boxes.reduce((sum, box) => sum + boxSubtotal(box), 0);
  }

  function cartTotalVal() {
    const subtotal = cartSubtotalVal();
    const hasItems = boxes.some(box => boxCount(boxItems(box)) > 0);
    if (orderMode === 'delivery' && hasItems) {
      return subtotal + deliveryCharge;
    }
    return subtotal;
  }

  // What a box still needs, in words
  function boxHint(box) {
    const filled = boxCount(boxItems(box));
    if (box.group === 'assorted') {
      return filled ? 'Your assorted box is ready to order!' : 'This box is empty. Let\'s fill it with favourites!';
    }
    const missing = box.size - filled;
    if (!filled) return 'This box is empty. Let\'s fill it with favourites!';
    if (!missing) return 'Your box is complete!';
    const smaller = { 6: 4 }[box.size];
    return smaller ? `Add ${missing} more for a box of ${box.size}, or remove ${filled - smaller} for a box of ${smaller}.` : `Add ${missing} more to complete this box.`;
  }

  function renderCart() {
    if (!els.cartItems) return;
    const open = activeBox(), openTitle = boxTitle(open), filled = boxCount(cart);
    const isOpenDone = open.group === 'assorted' ? filled >= 1 : filled === open.size;
    const tabs = boxes.map(box => {
      const count = boxCount(boxItems(box)), done = box.group === 'assorted' ? count >= 1 : (count > 0 && count === box.size);
      return `<button type="button" class="box-tab${done ? ' is-done' : ''}" data-key="${esc(box.id)}" data-action="select-box" data-box-id="${esc(box.id)}"${box === open ? ' aria-current="true"' : ''}><strong>${boxTitle(box)}</strong>${boxSummary(box)}</button>`;
    }).join('');
    const items = cart.map(item => {
      const product = MENU_DATA.products.find(candidate => candidate.id === item.id);
      const key = esc(item.id);
      const name = esc(productGroup(item) === 'assorted' ? item.name : item.name.replace(/\s+(Cookie|Brownie)$/i, ''));
      return `<div class="cart-item" data-key="${key}">
        <img src="${esc(product?.image || '')}" alt="" width="72" height="72">
        <div>
          <p class="cart-item-name">${name}</p>
          <p class="cart-item-price">${fmtMoney(item.price)}</p>
          <div class="stepper" role="group" aria-label="${name} quantity">
            <button type="button" data-action="update-qty" data-cartkey="${key}" data-delta="-1" aria-label="Remove one ${name}">−</button><output>${item.qty}</output><button type="button" data-action="update-qty" data-cartkey="${key}" data-delta="1" aria-label="Add one ${name}">+</button>
          </div>
        </div>
        <div class="cart-item-end">
          <button type="button" class="cart-item-remove" data-action="remove-item" data-cartkey="${key}" aria-label="Remove ${name}">Remove</button>
          <p>${fmtMoney(item.lineTotal)}</p>
        </div>
      </div>`;
    }).join('');

    const progressPct = open.group === 'assorted' ? (filled ? 100 : 0) : (filled / open.size * 100);
    const progressLabel = open.group === 'assorted' ? `${filled} assorted ${filled === 1 ? 'box' : 'boxes'}` : `${filled} of ${open.size} filled`;
    window.FranbellaBoxes.patch(els.cartItems, `<div class="box-tabs">${tabs}<button type="button" class="box-add" data-action="add-box">+ Add Box</button></div>
      <div class="box-progress" role="img" aria-label="${progressLabel}"><span style="width: ${progressPct}%"></span></div>
      <p class="box-row-hint${!filled ? ' is-empty' : isOpenDone ? ' is-done' : ''}" aria-live="polite">${boxHint(open)}</p>
      ${!filled ? '<button type="button" class="button empty-browse" data-action="close-cart">Browse Menu</button>' : ''}
      <div class="cart-list">${items}</div>
      <div class="box-foot"${filled || boxes.length > 1 ? '' : ' hidden'}>
        <p class="sum-line"><span>Subtotal (${openTitle})</span><span>${fmtMoney(boxSubtotal(open))}</span></p>
        <button type="button" class="remove-box" data-action="remove-box" data-box-id="${esc(open.id)}"${boxes.length > 1 ? '' : ' hidden'}>Remove ${openTitle}</button>
      </div>`);
    const strip = els.cartItems.querySelector('.box-tabs'), tab = strip.querySelector('[aria-current]');
    if (tab.offsetLeft < strip.scrollLeft || tab.offsetLeft + tab.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = tab.offsetLeft - 32;

    const total = cartTotalVal(), delivery = total - cartSubtotalVal();
    const lines = [];
    if (boxes.filter(box => boxCount(boxItems(box))).length > 1) boxes.forEach(box => {
      const count = boxCount(boxItems(box));
      if (count) {
        const unit = box.group === 'assorted' ? (count === 1 ? 'box' : 'boxes') : (count === 1 ? box.group.slice(0, -1) : box.group);
        lines.push([`${boxTitle(box)} · ${count} ${unit}`, boxSubtotal(box)]);
      }
    });
    if (delivery > 0) lines.push(['Delivery (up to 5 km)', delivery]);
    if (total > 0) lines.push([boxes.length > 1 ? 'Total (all boxes)' : 'Total', total]);
    document.getElementById('cart-totals').innerHTML = lines.map(([label, amount]) => `<p class="sum-line"><span>${label}</span><span>${fmtMoney(amount)}</span></p>`).join('');
  }

  function updateStickyBar() {
    const total = cartTotalVal();
    if (els.stickyBarTotal) els.stickyBarTotal.textContent = 'Rs ' + total.toLocaleString('en-IN');
    const status = document.getElementById('cart-bar-status');
    if (status) status.textContent = window.FranbellaBoxes.summary(boxes).status;
  }

  function setOrderMode(mode) {
    orderMode = mode;
    storeSet(MODE_KEY, mode);
    if (els.cartModeSelect) els.cartModeSelect.value = mode;
    if (els.orderAddressField) els.orderAddressField.hidden = mode !== 'delivery';
    if (els.orderAddress) els.orderAddress.required = mode === 'delivery';
    if (els.deliveryRadiusNote) els.deliveryRadiusNote.hidden = mode !== 'delivery';
    renderCart();
    updateStickyBar();
  }

  let checkoutInProgress = false;

  function checkoutWhatsApp() {
    persistBoxes();
    const filledBoxes = boxes
      .map((box, boxIndex) => ({ box, boxIndex }))
      .filter(({ box }) => boxCount(boxItems(box)) > 0);
    if (!filledBoxes.length) {
      if (!window.matchMedia('(min-width: 1000px)').matches) dismissPanel();
      showToast('Add some bakes before placing your order.');
      return;
    }
    const incompleteEntry = filledBoxes.find(({ box }) => box.group !== 'assorted' && boxCount(boxItems(box)) !== Number(box.size || 4));
    if (incompleteEntry) {
      const incomplete = incompleteEntry.box;
      activeBoxId = incomplete.id;
      cart = incomplete.items;
      selectedBoxSize = Number(incomplete.size) || 4;
      persistBoxes();
      renderCart();
      renderBoxTray();
      els.cartDrawer?.scrollTo({ top: 0, behavior: 'smooth' });
      const missing = selectedBoxSize - boxCount(cart);
      showToast(`Box ${incompleteEntry.boxIndex + 1} needs ${missing} more ${groupLabel(currentBoxGroup())} before you can order.`);
      return;
    }
    [els.orderName, els.orderAddress].forEach(field => { if (field) field.value = field.value.trim(); });
    validatePhoneNumber();
    validateNotice();
    if (els.checkoutForm && !els.checkoutForm.reportValidity()) {
      return;
    }

    const name = els.orderName ? els.orderName.value.trim() : '';
    const phone = els.orderPhone ? els.orderPhone.value.trim() : '';
    const address = els.orderAddress ? els.orderAddress.value.trim() : '';
    const preferredDate = els.orderDate ? els.orderDate.value : '';
    const preferredTime = els.orderTime ? els.orderTime.options[els.orderTime.selectedIndex].text : '';
    const dateLabel = preferredDate
      ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(`${preferredDate}T00:00:00`))
      : '';
    const notes = els.orderNotes ? els.orderNotes.value.trim() : '';
    const items = filledBoxes.map(({ box }) => {
      const itemsInBox = boxItems(box);
      const group = box.group || (itemsInBox[0] ? productGroup(itemsInBox[0]) : null);
      const heading = group === 'assorted'
        ? '*Assorted Box*'
        : `*${boxTitle(box)} — ${group === 'brownies' ? 'Brownies' : 'Cookies'} · Box of ${box.size}*`;
      return [
        heading,
        ...itemsInBox.map(i => `• ${i.name} × ${i.qty} — ${fmtMoney(i.lineTotal)}`),
        `Box subtotal: ${fmtMoney(boxSubtotal(box))}`
      ].join('\n');
    }).join('\n\n');
    const subtotal = cartSubtotalVal();
    const total = cartTotalVal();
    const delivery = total - subtotal;
    const modeLabel = orderMode === 'delivery'
      ? 'Delivery (Rs ' + deliveryCharge + ' up to 5 km)'
      : 'Self Pickup';

    const orderSection = [
      '*ORDER DETAILS*',
      `Fulfilment: ${modeLabel}`,
      items
    ];
    const totalSection = [
      '*BILL SUMMARY*',
      `Subtotal: ${fmtMoney(subtotal)}`,
      delivery > 0 ? `Delivery: ${fmtMoney(delivery)}` : '',
      `*Total: ${fmtMoney(total)}*`,
      orderMode === 'delivery'
        ? '_Beyond 5 km, the delivery charge depends on the distance from our bakery. We’ll confirm it before you pay._'
        : ''
    ].filter(Boolean);
    const customerSection = [
      '*CUSTOMER DETAILS*',
      `Name: ${name}`,
      `Phone: ${phone}`,
      orderMode === 'delivery' ? `Address: ${address}` : '',
      `Preferred date: ${dateLabel}`,
      `Preferred time: ${preferredTime}`,
      `Notes: ${notes || 'None'}`
    ].filter(Boolean);
    const message = [
      `*NEW ORDER — ${CONFIG.site?.name || 'Franbella Bakehouse'}*`,
      orderSection.join('\n'),
      totalSection.join('\n'),
      customerSection.join('\n'),
      '_Please confirm availability for my preferred date and time._'
    ].join('\n\n');

    if (checkoutInProgress) return;
    checkoutInProgress = true;
    const whatsappNumber = CONFIG.contact && CONFIG.contact.whatsapp
      ? CONFIG.contact.whatsapp
      : MENU_DATA.whatsappNumber || '918826105137';
    const url = 'https://wa.me/' + whatsappNumber + '?text=' + encodeURIComponent(message);
    const whatsappWindow = window.open(url, '_blank');
    if (whatsappWindow) {
      whatsappWindow.opener = null;
      window.location.assign('order-sent.html');
    } else {
      checkoutInProgress = false;
      showToast('WhatsApp could not open. Please allow pop-ups and try again.');
    }
  }

  let toastTimer;
  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2500);
  }

  // Once a customer closes the panel, adding bakes no longer opens it for the rest of the visit
  let dismissed = false;
  function panelDismissed() {
    try { return dismissed || sessionStorage.getItem('franbella:panelClosed') === '1'; } catch { return dismissed; }
  }
  function dismissPanel() {
    dismissed = true;
    try { sessionStorage.setItem('franbella:panelClosed', '1'); } catch { /* remembered until the page reloads */ }
    toggleCartDrawer(false);
  }

  function toggleCartDrawer(show) {
    if (!els.cartDrawer) return;
    const wasOpen = els.cartDrawer.classList.contains('open');
    els.cartDrawer.classList.toggle('open', show);
    els.cartDrawer.setAttribute('aria-hidden', String(!show));
    document.documentElement.classList.toggle('cart-open', show);
    if (show && !wasOpen) els.cartTitle?.focus({ preventScroll: true });
    if (!show && wasOpen) els.stickyCheckout?.focus({ preventScroll: true });
  }

  // ----------------------------------------------------------------
  // Tabs, search and sort
  // ----------------------------------------------------------------
  function initMenuTools() {
    const grid = document.getElementById('product-grid');
    const tabs = document.getElementById('menu-tabs');
    const search = document.querySelector('.menu-search'), searchTool = document.querySelector('.search-tool');
    const input = document.getElementById('menu-search-input');
    const sortTool = document.querySelector('.sort-tool'), sortOptions = document.getElementById('sort-options');
    const productOf = card => MENU_DATA.products.find(product => product.id === card.dataset.id);
    let category = 'all';

    const applyView = () => {
      const query = input.value.trim().toLowerCase();
      let shown = 0;
      grid.querySelectorAll('.product').forEach(card => {
        const product = productOf(card);
        const text = `${product.name} ${product.description} ${card.dataset.group}`.toLowerCase();
        const filters = (card.dataset.filters || card.dataset.group || '').split(' ');
        card.hidden = (category !== 'all' && !filters.includes(category)) || !text.includes(query);
        if (!card.hidden) shown += 1;
      });
      document.getElementById('menu-empty').hidden = shown > 0;
    };
    const press = (buttons, active) => buttons.forEach(button => button.setAttribute('aria-pressed', String(button === active)));

    tabs.addEventListener('click', event => {
      const tab = event.target.closest('button');
      if (!tab) return;
      category = tab.dataset.category;
      press([...tabs.children], tab);
      applyView();
    });

    const setSearch = open => {
      search.classList.toggle('open', open);
      searchTool.setAttribute('aria-expanded', String(open));
      input.tabIndex = open ? 0 : -1;
      if (open) input.focus();
      else { input.value = ''; applyView(); }
    };
    searchTool.addEventListener('click', () => setSearch(!search.classList.contains('open')));
    input.addEventListener('input', applyView);
    input.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); setSearch(false); searchTool.focus(); } });

    const SORTS = {
      best: (a, b) => Number(b.bestseller) - Number(a.bestseller),
      az: (a, b) => a.name.localeCompare(b.name),
      za: (a, b) => b.name.localeCompare(a.name),
      low: (a, b) => a.pricePerPiece - b.pricePerPiece,
      high: (a, b) => b.pricePerPiece - a.pricePerPiece
    };
    const setSort = open => {
      sortOptions.hidden = !open;
      sortTool.setAttribute('aria-expanded', String(open));
    };
    sortTool.addEventListener('click', () => setSort(sortOptions.hidden));
    sortOptions.addEventListener('click', event => {
      const option = event.target.closest('button');
      if (!option) return;
      const cards = [...grid.children].sort((a, b) =>
        SORTS[option.dataset.sort](productOf(a), productOf(b)) || a.dataset.order - b.dataset.order);
      grid.append(...cards);
      press([...sortOptions.children], option);
      setSort(false);
      sortTool.focus();
    });
    document.addEventListener('click', event => { if (!event.target.closest('.menu-sort')) setSort(false); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') setSort(false); });
  }

  // ----------------------------------------------------------------
  // Init
  // ----------------------------------------------------------------
  function initCart() {
    // The strip above the header scrolls away, so the panel starts wherever the header currently ends
    const header = document.querySelector('.site-header');
    const placePanel = () => els.cartDrawer?.style.setProperty('--header-bottom', `${header.getBoundingClientRect().bottom}px`);
    placePanel();
    window.addEventListener('scroll', placePanel, { passive: true });
    window.addEventListener('resize', placePanel);

    restoreCustomerDetails();
    [els.orderName, els.orderPhone, els.orderAddress, els.orderDate, els.orderTime, els.orderNotes]
      .filter(Boolean)
      .forEach(field => {
        field.addEventListener('input', saveCustomerDetails);
        field.addEventListener('change', saveCustomerDetails);
      });

    if (els.orderPhone) {
      els.orderPhone.addEventListener('input', validatePhoneNumber);
      els.orderPhone.addEventListener('blur', validatePhoneNumber);
    }

    [els.orderDate, els.orderTime].forEach(field => field?.addEventListener('change', validateNotice));
    if (els.orderDate) {
      els.orderDate.min = earliestOrderDateStr();
    }

    // Saved boxes may hold old prices or bakes no longer on the menu
    const refresh = items => items.map(item => {
      const product = MENU_DATA.products.find(candidate => candidate.id === item?.id);
      if (!product || product.availability === 'unavailable') return null;
      const qty = Math.max(1, parseInt(item.qty, 10) || 1), price = product.pricePerPiece || 0;
      return { id: product.id, name: product.name, category: product.category, price, boxSize: 'piece', qty, lineTotal: qty * price };
    }).filter((item, index, list) => item && productGroup(item) === productGroup(list.find(Boolean)));
    boxes.forEach(box => {
      box.items = refresh(boxItems(box));
      box.group = box.items[0] ? productGroup(box.items[0]) : null;
      box.size = fitBoxSize(boxCount(box.items), box.group);
    });
    const filled = boxes.filter(box => box.items.length);
    boxes = filled.length ? filled : boxes.slice(0, 1);   // drop leftover empty boxes
    if (!boxes.some(box => box.id === activeBoxId)) activeBoxId = boxes[boxes.length - 1].id;
    cart = activeBox().items;
    selectedBoxSize = activeBox().size;
    persistBoxes();
    setOrderMode(orderMode);
    renderBoxTray();
    initMenuTools();

    document.body.addEventListener('click', (e) => {
      const card = e.target.closest('.product');
      if (card) {
        const change = window.FranbellaBoxes.change(e, card);
        const product = MENU_DATA.products.find(p => p.id === card.dataset.id);
        if (change < 0) {
          const has = box => box.items.some(item => item.id === product.id);
          const box = has(activeBox()) ? activeBox() : boxes.findLast(has);
          if (box) { openBox(box); updateQty(product.id, -1); }
        }
        if (change > 0) {
          const first = Boolean(e.target.closest('.btn-add')), before = activeBoxId;
          addToCart(product).then(added => {
            if (!added || (!first && activeBoxId === before)) return;
            showToast(`${product.name} added to Box ${boxes.indexOf(activeBox()) + 1}`);
            // Beside the menu on wide screens; on phones the panel would cover it
            if (first && !panelDismissed() && window.matchMedia('(min-width: 1000px)').matches) toggleCartDrawer(true);
          });
        }
        return;
      }

      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;
      const action = actionBtn.dataset.action;

      if (action === 'update-qty') {
        const cartKey = actionBtn.dataset.cartkey;
        const delta = parseInt(actionBtn.dataset.delta, 10);
        updateQty(cartKey, delta);
      } else if (action === 'remove-item') {
        const cartKey = actionBtn.dataset.cartkey;
        removeFromCart(cartKey);
      } else if (action === 'open-cart') {
        toggleCartDrawer(true);
      } else if (action === 'close-cart') {
        dismissPanel();
      } else if (action === 'checkout') {
        checkoutWhatsApp();
      } else if (action === 'add-box') {
        const empty = boxes.find(box => !boxCount(boxItems(box)));
        if (empty) {
          openBox(empty);
          saveCart();
          showToast(`Box ${boxes.indexOf(empty) + 1} is empty and ready to fill.`);
          return;
        }
        const nextNumber = boxes.length + 1;
        const newBox = { id: `box-${Date.now()}`, size: 4, group: null, items: [] };
        boxes.push(newBox);
        activeBoxId = newBox.id;
        cart = [];
        selectedBoxSize = 4;
        persistBoxes();
        renderCart();
        updateStickyBar();
        renderBoxTray();
        showToast(`Box ${nextNumber} started. Choose cookies or brownies.`);
      } else if (action === 'select-box') {
        const target = boxes.find(box => box.id === actionBtn.dataset.boxId);
        if (!target) return;
        if (target.id === activeBoxId) {
          toggleCartDrawer(true);
          return;
        }
        persistBoxes();
        activeBoxId = target.id;
        cart = Array.isArray(target.items) ? target.items : [];
        selectedBoxSize = Number(target.size) || 4;
        renderCart();
        updateStickyBar();
        renderBoxTray();
        toggleCartDrawer(true);
      } else if (action === 'remove-box') {
        if (boxes.length === 1) {
          showToast('Keep at least one box in your order.');
          return;
        }
        const removeId = actionBtn.dataset.boxId;
        const removeIndex = boxes.findIndex(box => box.id === removeId);
        if (removeIndex < 0) return;
        boxes.splice(removeIndex, 1);
        if (activeBoxId === removeId) {
          const replacement = boxes[Math.max(0, removeIndex - 1)] || boxes[0];
          activeBoxId = replacement.id;
          cart = replacement.items || [];
          selectedBoxSize = Number(replacement.size) || 4;
        }
        persistBoxes();
        renderCart();
        updateStickyBar();
        renderBoxTray();
        showToast('Box removed from your order.');
      } else if (action === 'clear-boxes') {
        boxes = [{ id: 'box-1', size: 4, group: null, items: [] }];
        activeBoxId = 'box-1';
        cart = [];
        selectedBoxSize = 4;
        persistBoxes();
        renderCart();
        updateStickyBar();
        renderBoxTray();
        showToast('All boxes cleared.');
      }
    });

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !event.target.closest?.('select') && !document.querySelector('dialog[open]') && els.cartDrawer?.classList.contains('open')) dismissPanel();
    });

    if (els.cartModeSelect) {
      els.cartModeSelect.addEventListener('change', (e) => setOrderMode(e.target.value));
    }

    if (els.stickyCheckout) {
      els.stickyCheckout.addEventListener('click', (e) => {
        e.preventDefault();
        toggleCartDrawer(true);
      });
    }

    if (window.location.hash === '#make-your-box') {
      window.setTimeout(() => toggleCartDrawer(true), 0);
    }
  }

  // ----------------------------------------------------------------
  // Start
  // ----------------------------------------------------------------
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadData);
  } else {
    loadData();
  }

})();
