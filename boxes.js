/* Decides which box a bake goes into. Shared by the homepage and the menu page. */
window.FranbellaBoxes = (function () {
  'use strict';

  const MAX = { cookies: 6, brownies: 6, assorted: Infinity };
  const count = box => (box.items || []).reduce((sum, item) => sum + Number(item.qty || 0), 0);
  const isDone = box => box.group === 'assorted' ? count(box) >= 1 : count(box) === box.size;
  function ask(title, text, choices) {
    return new Promise(resolve => {
      const dialog = document.createElement('dialog');
      dialog.className = 'box-dialog';
      dialog.setAttribute('aria-labelledby', 'box-dialog-title');
      dialog.innerHTML = '<img class="dialog-flower" src="assets/cutouts/flower.webp" alt="" width="480" height="472"><h2 id="box-dialog-title"></h2><p></p><div></div>';
      dialog.querySelector('h2').textContent = title;
      dialog.querySelector('p').textContent = text;
      choices.forEach(([label, value], i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = i ? 'button button-quiet' : 'button';
        button.textContent = label;
        button.addEventListener('click', () => dialog.close(value));
        dialog.querySelector('div').append(button);
      });
      dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(''); });
      dialog.addEventListener('close', () => { dialog.remove(); resolve(dialog.returnValue); });
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  // Picks the box for one more bake. Resolves to a box, 'new' for a fresh one, or null if the customer backs out.
  async function choose(boxes, current, group) {
    if (group === 'assorted') {
      const existing = boxes.find(box => box.group === 'assorted');
      if (existing) return existing;
      const empty = [current, ...boxes].find(box => !count(box));
      return empty || 'new';
    }
    const usable = [current, ...boxes].filter(box => !count(box) || box.group === group);
    const open = usable.find(box => count(box) < MAX[group]);
    if (open) return open;
    // Cookies and brownies never share, so the first box of a kind needs no question
    if (!usable.length) return 'new';
    const next = `Box ${boxes.length + 1}`;
    const answer = await ask(`Box ${boxes.indexOf(usable[0]) + 1} is full`,
      `Start ${next}? Every box needs at least 4 ${group}.`, [[`Start ${next}`, 'new'], ['Not now', '']]);
    return answer || null;
  }

  // Product cards show "Add to Box" until the bake is in the order, then a live counter
  const actions = name => `<button class="button btn-add" type="button">Add to Box</button>
    <div class="stepper" role="group" aria-label="${name} in your order" hidden>
      <button type="button" data-step="-1" aria-label="Remove one">−</button><output></output><button type="button" data-step="1" aria-label="Add one more">+</button>
    </div>`;

  function sync(cards, boxes) {
    cards.forEach(card => {
      const add = card.querySelector('.btn-add'), stepper = card.querySelector('.stepper');
      if (!add) return;
      const total = boxes.flatMap(box => box.items || []).filter(item => item.id === card.dataset.id).reduce((sum, item) => sum + Number(item.qty || 0), 0);
      const changed = stepper.hidden !== !total, focused = card.contains(document.activeElement);
      card.querySelector('output').textContent = total;
      add.hidden = total > 0;
      stepper.hidden = !total;
      if (!changed) return;
      card.dataset.changed = Date.now();
      if (focused) (total ? stepper.querySelector('[data-step="1"]') : add).focus({ preventScroll: true });
    });
  }

  // What a click on a card asks for: 1, -1 or 0. The second half of a double click on "Add to Box" is ignored.
  function change(event, card) {
    if (event.target.closest('.btn-add')) return 1;
    const step = event.target.closest('[data-step]');
    return step && Date.now() - (card.dataset.changed || 0) > 350 ? Number(step.dataset.step) : 0;
  }

  // Updates only what changed, so pictures, keyboard focus and scroll positions stay put.
  // Rows with a data-key are matched by it, so removing one does not disturb the others.
  function patch(target, html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    morph(target, template.content);
  }

  function morph(from, to) {
    const wanted = [...to.childNodes];
    wanted.forEach((next, i) => {
      let now = from.childNodes[i];
      const key = next.dataset?.key;
      const match = key && [...from.children].find(child => child.dataset.key === key);
      if (match && match !== now) { from.insertBefore(match, now); now = match; }
      if (!now || now.dataset?.key !== key) { from.insertBefore(next, now || null); return; }
      if (now.nodeName !== next.nodeName) { now.replaceWith(next); return; }
      if (next.nodeType !== 1) { if (now.data !== next.data) now.data = next.data; return; }
      [...now.attributes].forEach(({ name }) => { if (!next.hasAttribute(name)) now.removeAttribute(name); });
      [...next.attributes].forEach(({ name, value }) => { if (now.getAttribute(name) !== value) now.setAttribute(name, value); });
      morph(now, next);
    });
    while (from.childNodes.length > wanted.length) from.lastChild.remove();
  }

  // One line about the whole order, for the bars at the bottom of both pages
  function summary(boxes) {
    const filled = boxes.filter(count), unfinished = filled.filter(box => !isDone(box));
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : word === 'box' ? 'es' : 's'}`;
    const customCount = filled.filter(box => box.group !== 'assorted').reduce((sum, box) => sum + count(box), 0);
    const assortedCount = filled.filter(box => box.group === 'assorted').reduce((sum, box) => sum + count(box), 0);
    const contents = customCount && assortedCount
      ? `${plural(filled.length, 'box')}, ${plural(customCount, 'bake')} + ${plural(assortedCount, 'assorted box')}`
      : assortedCount
        ? plural(assortedCount, 'assorted box')
        : `${plural(filled.length, 'box')}, ${plural(customCount, 'bake')}`;
    const status = !filled.length ? 'Your box is empty'
      : !unfinished.length ? 'Ready to order'
        : unfinished.length > 1 ? `${unfinished.length} boxes to finish`
          : `Box ${boxes.indexOf(unfinished[0]) + 1} needs ${unfinished[0].size - count(unfinished[0])} more`;
    return { contents, status, unfinished };
  }

  return { choose, actions, sync, change, patch, summary };
}());
