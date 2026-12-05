// Card zoom. Works on any element with data-zoom="<card id>".
// - Computer (mouse): hover over a card and a big copy appears beside it.
// - Phone / tablet: press and hold about half a second and the card fills the
//   screen; let go to close it. A quick tap still does the card's normal action,
//   and a tap that turned into a zoom never plays or buys the card.

(function () {
  'use strict';
  const HOLD_MS = 450;
  const MOVE_LIMIT = 10; // pixels a finger may drift before it counts as a scroll
  const fullSrc = (id) => `img/cards/${id}.jpg`;

  const pop = document.getElementById('zoom-pop');
  const full = document.getElementById('zoom-full');

  // ---------- Hover (computer) ----------
  let hoverTimer = null;
  let hoverEl = null;

  function showPop(el) {
    const id = el.dataset.zoom;
    const img = pop.querySelector('img');
    img.src = fullSrc(id);
    img.alt = (window.TMNT_CARDS && TMNT_CARDS.CARDS[id] ? TMNT_CARDS.CARDS[id].name : '');
    const h = Math.min(560, window.innerHeight - 24);
    const w = Math.round(h * 822 / 1122);
    pop.style.width = w + 'px';
    pop.style.height = h + 'px';
    const r = el.getBoundingClientRect();
    let left = r.right + 12;
    if (left + w > window.innerWidth - 8) left = r.left - w - 12;
    if (left < 8) left = Math.max(8, (window.innerWidth - w) / 2);
    let top = r.top + r.height / 2 - h / 2;
    top = Math.max(12, Math.min(top, window.innerHeight - h - 12));
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    pop.classList.remove('hidden');
  }
  function hidePop() {
    clearTimeout(hoverTimer);
    hoverTimer = null;
    hoverEl = null;
    pop.classList.add('hidden');
  }

  // Works on any computer with a mouse or touchpad, even one that also has a
  // touch screen (those used to be skipped). Finger touches are ignored here.
  {
    document.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const el = e.target.closest('[data-zoom]');
      if (el === hoverEl) return;
      hidePop();
      if (!el) return;
      hoverEl = el;
      hoverTimer = setTimeout(() => { if (hoverEl === el && document.body.contains(el)) showPop(el); }, 250);
    });
    document.addEventListener('mouseleave', hidePop);
    document.addEventListener('mousedown', hidePop);
    window.addEventListener('scroll', hidePop, true);
  }

  // ---------- Press and hold (touch) ----------
  let holdTimer = null;
  let start = null;
  let zoomed = false;
  let swallowClickUntil = 0;

  function showFull(id) {
    // A long press can leave something selected; then the next long press shows
    // the phone's Copy menu instead of the zoom. Clear it every time.
    clearSelection();
    const img = full.querySelector('img');
    img.src = fullSrc(id);
    full.classList.remove('hidden');
    zoomed = true;
    if (navigator.vibrate) navigator.vibrate(15);
  }
  function clearSelection() {
    const sel = window.getSelection && window.getSelection();
    if (sel && sel.rangeCount) sel.removeAllRanges();
  }
  function hideFull() {
    clearSelection();
    full.classList.add('hidden');
    if (zoomed) swallowClickUntil = Date.now() + 500;
    zoomed = false;
  }
  function cancelHold() {
    clearTimeout(holdTimer);
    holdTimer = null;
    start = null;
  }

  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    const el = e.target.closest('[data-zoom]');
    if (!el) return;
    clearSelection();
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    holdTimer = setTimeout(() => { holdTimer = null; showFull(el.dataset.zoom); }, HOLD_MS);
  });
  document.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id || zoomed) return;
    if (Math.abs(e.clientX - start.x) > MOVE_LIMIT || Math.abs(e.clientY - start.y) > MOVE_LIMIT) cancelHold();
  });
  const release = () => { cancelHold(); if (zoomed) hideFull(); };
  document.addEventListener('pointerup', release);
  document.addEventListener('pointercancel', release);
  // If the browser takes over the touch (scrolling), drop the zoom too.
  full.addEventListener('click', hideFull);

  // While zoomed, the page must not scroll.
  document.addEventListener('touchmove', (e) => { if (zoomed) e.preventDefault(); }, { passive: false });
  // No phone image menu on a long press.
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-zoom]') || zoomed) e.preventDefault(); });
  // Never start selecting text or images from a card (that's what brings up Copy).
  document.addEventListener('selectstart', (e) => { if (e.target.closest && e.target.closest('[data-zoom], #zoom-full')) e.preventDefault(); });
  // A press that became a zoom must not also play or buy the card.
  document.addEventListener('click', (e) => {
    if (Date.now() < swallowClickUntil) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  window.TMNT_ZOOM = { hidePop, hideFull };
})();
