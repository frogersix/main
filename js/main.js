/* ==========================================================
   Mountain Streams Resort & Casino — main.js
   Classic script loaded with defer (not a module: file:// has a null origin).
   No scroll listeners (IntersectionObserver only), no network requests,
   no form.submit(). Dynamic values go through CSSOM (setProperty), never style=.
   Class contract with CSS: see brief §3.4.
   ========================================================== */

(function () {
  'use strict';

  /* ---- 01. Helpers ---- */

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasIO = 'IntersectionObserver' in window;

  function el(tag, attrs = {}, text = '') {
    const node = document.createElement(tag);
    Object.keys(attrs).forEach((k) => node.setAttribute(k, attrs[k]));
    if (text) node.textContent = text;
    return node;
  }

  // Watch a media query; call fn now and on every change
  function onMedia(query, fn) {
    const mq = window.matchMedia(query);
    fn(mq.matches);
    mq.addEventListener('change', (e) => fn(e.matches));
  }

  // localStorage may be blocked; never let that break the page
  const store = {
    get(key) {
      try { return JSON.parse(window.localStorage.getItem(key)); } catch (e) { return null; }
    },
    set(key, value) {
      try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    }
  };

  // Page-level lock for overlays: no scroll, everything else inert
  function lockPage(...keep) {
    root.classList.add('is-scroll-locked');
    const locked = $$('body > *').filter((n) => n.tagName !== 'SCRIPT' && !keep.some((k) => n === k || n.contains(k)));
    locked.forEach((n) => { n.inert = true; });
    return function unlock() {
      root.classList.remove('is-scroll-locked');
      locked.forEach((n) => { n.inert = false; });
    };
  }

  /* ---- 02. Data: riddle of the day — seven original riddles, one per weekday ----
     (Europe/Oslo), Monday first. The hero card and Kvasir's Hall share them. */

  const RIDDLES = [
    {
      q: 'I wear white in May and red in October, yet I never leave the spot where I was planted. What am I?',
      a: 'An apple tree: blossom in spring, fruit in autumn.'
    },
    {
      q: 'I am made of snow older than any house in the valley. I move more slowly than anything you know, yet I carved the fjord below. What am I?',
      a: 'A glacier, like Folgefonna above the Hardangerfjord.'
    },
    {
      q: 'The fjord holds me every calm morning, but reach out to take me and I break into a thousand pieces. What am I?',
      a: 'A reflection on the water.'
    },
    {
      q: 'I have a core but no heart, a skin but no bones, and I keep through the winter in a cool, dark cellar. What am I?',
      a: 'An apple.'
    },
    {
      q: 'The more of me there is, the less of the fjord you see. I rise from the water at dawn and I am gone by noon. What am I?',
      a: 'Morning mist.'
    },
    {
      q: 'I fall without breaking, I cover without a blanket, and in January I make the whole orchard quiet. What am I?',
      a: 'Snow.'
    },
    {
      q: 'Every winter I am cut back, and every autumn I give more for it. What am I?',
      a: 'A fruit-tree branch: winter pruning helps it bear better fruit.'
    }
  ];

  // Weekday (0 = Monday) and month (1–12) in Norway
  function osloDate() {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Oslo', weekday: 'short', month: 'numeric'
    }).formatToParts(new Date());
    const get = (type) => (parts.find((p) => p.type === type) || {}).value;
    const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday'));
    return { weekday: Math.max(0, weekday), month: Number(get('month')) };
  }

  /* ---- 03. Header: .is-scrolled after 80px (sentinel + IntersectionObserver) ---- */

  function initHeader() {
    const header = $('.site-header');
    if (!header || !hasIO) return;
    const sentinel = el('div', { class: 'sentinel sentinel--header', 'aria-hidden': 'true' });
    document.body.prepend(sentinel);
    new IntersectionObserver(([entry]) => {
      header.classList.toggle('is-scrolled', !entry.isIntersecting);
    }).observe(sentinel);
  }

  /* ---- 04. NavOverlay: full-screen menu < 1200px — Esc, inert, focus return ---- */

  function initNavOverlay() {
    const toggle = $('.nav-toggle');
    const overlay = $('#nav-overlay');
    const header = $('.site-header');
    if (!toggle || !overlay || !header) return;
    const label = $('.visually-hidden', toggle);
    let unlock = null;

    overlay.inert = true;

    function open() {
      overlay.classList.add('is-open');
      overlay.inert = false;
      toggle.setAttribute('aria-expanded', 'true');
      if (label) label.textContent = 'Close menu';
      unlock = lockPage(header, overlay);   // header keeps the close button reachable
      const first = $('a', overlay);
      if (first) first.focus();
    }

    function close(returnFocus = true) {
      if (!overlay.classList.contains('is-open')) return;
      overlay.classList.remove('is-open');
      overlay.inert = true;
      toggle.setAttribute('aria-expanded', 'false');
      if (label) label.textContent = 'Menu';
      if (unlock) unlock();
      unlock = null;
      if (returnFocus) toggle.focus();
    }

    toggle.addEventListener('click', () => {
      if (overlay.classList.contains('is-open')) close();
      else open();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });

    // A link click closes the menu
    $$('a', overlay).forEach((a) => a.addEventListener('click', () => close(false)));

    onMedia('(min-width: 1200px)', (wide) => { if (wide) close(false); });
  }

  /* ---- 05. ScrollSpy: .site-nav__link.is-active for the section in view ---- */

  function initScrollSpy() {
    const links = $$('.site-nav__link[href^="#"]');
    if (!links.length || !hasIO) return;
    const map = new Map();
    links.forEach((a) => {
      const section = document.getElementById(a.getAttribute('href').slice(1));
      if (section) map.set(section, a);
    });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const link = map.get(entry.target);
        if (entry.isIntersecting) {
          links.forEach((l) => l.classList.toggle('is-active', l === link));
        } else {
          link.classList.remove('is-active');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    map.forEach((link, section) => io.observe(section));
  }

  /* ---- 06. HeroFade: crossfade every 7s, dots, pause button (WCAG 2.2.2) ----
     Pauses on focus, hidden tab, off screen. Reduced motion: no autoplay, no pause. */

  function initHeroFade() {
    const hero = $('.hero');
    const slides = $$('.hero__slide', hero || document);
    if (!hero || slides.length < 2) return;

    let current = 0;
    let timer = null;
    const paused = { user: false, focus: false, hidden: false, offscreen: false };

    const controls = el('div', { class: 'hero__controls container' });
    const dots = el('div', { class: 'hero__dots', role: 'group', 'aria-label': 'Choose an image' });
    const dotButtons = slides.map((slide, i) => {
      const b = el('button', { class: 'dot', type: 'button', 'aria-label': `Show image ${i + 1} of ${slides.length}` });
      b.addEventListener('click', () => { show(i); restart(); });
      dots.append(b);
      return b;
    });
    controls.append(dots);

    let pauseBtn = null;
    if (!reducedMotion) {
      pauseBtn = el('button', { class: 'hero__pause', type: 'button', 'aria-pressed': 'false', 'aria-label': 'Pause slideshow' });
      pauseBtn.append(el('span', { class: 'hero__pause-icon', 'aria-hidden': 'true' }));
      pauseBtn.addEventListener('click', () => {
        paused.user = !paused.user;
        pauseBtn.setAttribute('aria-pressed', String(paused.user));
        restart();
      });
      controls.append(pauseBtn);
    }
    hero.append(controls);

    function show(i) {
      current = (i + slides.length) % slides.length;
      slides.forEach((s, n) => {
        const active = n === current;
        s.classList.toggle('is-active', active);
        s.setAttribute('aria-hidden', String(!active));
      });
      dotButtons.forEach((b, n) => {
        if (n === current) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      });
    }

    function restart() {
      window.clearTimeout(timer);
      if (reducedMotion || Object.values(paused).some(Boolean)) return;
      timer = window.setTimeout(() => { show(current + 1); restart(); }, 7000);
    }

    hero.addEventListener('focusin', () => { paused.focus = true; restart(); });
    hero.addEventListener('focusout', (e) => {
      if (!hero.contains(e.relatedTarget)) { paused.focus = false; restart(); }
    });
    document.addEventListener('visibilitychange', () => { paused.hidden = document.hidden; restart(); });
    if (hasIO) {
      new IntersectionObserver(([entry]) => { paused.offscreen = !entry.isIntersecting; restart(); })
        .observe(hero);
    }

    show(0);
    restart();
  }

  /* ---- 07. Riddle of the day: two widgets, one data set ----
     Swaps the no-JS <details> for .riddle__reveal + .riddle__answer. */

  function initRiddles() {
    const widgets = $$('[data-riddle]');
    if (!widgets.length) return;
    const today = osloDate().weekday;

    widgets.forEach((widget, w) => {
      const question = $('.riddle__question', widget);
      const details = $('.riddle__nojs', widget);
      const large = widget.hasAttribute('data-riddle-more');
      let index = today;

      const answer = el('p', { class: 'riddle__answer', id: `riddle-answer-${w}`, hidden: '' });
      const actions = el('div', { class: 'riddle__actions' });
      const reveal = el('button', {
        class: `btn riddle__reveal${large ? '' : ' btn--small'}`,
        type: 'button',
        'aria-expanded': 'false',
        'aria-controls': answer.id
      }, large ? 'Reveal the answer' : 'Reveal');
      actions.append(reveal);

      reveal.addEventListener('click', () => {
        const open = reveal.getAttribute('aria-expanded') !== 'true';
        reveal.setAttribute('aria-expanded', String(open));
        answer.hidden = !open;
      });

      if (large) {
        const more = el('button', { class: 'btn riddle__more', type: 'button' }, 'Another riddle');
        more.addEventListener('click', () => {
          index = (index + 1) % RIDDLES.length;
          render();
          question.focus();
        });
        actions.append(more);
        question.setAttribute('tabindex', '-1');
        question.setAttribute('aria-live', 'polite');
      }

      function render() {
        question.textContent = RIDDLES[index].q;
        answer.textContent = RIDDLES[index].a;
        answer.hidden = true;
        reveal.setAttribute('aria-expanded', 'false');
      }

      if (details) details.replaceWith(actions, answer);
      render();
    });
  }

  /* ---- 08. RoomsAccordion: horizontal ≥ 1024px, vertical below (matchMedia). ----
     One open panel; ←/→ and ↑/↓ move between toggles, Home/End jump. */

  function initRooms() {
    const wrap = $('[data-rooms]');
    if (!wrap) return;
    const panels = $$('.rooms__panel', wrap);
    const toggles = panels.map((p) => $('.rooms__panel-toggle', p));
    let horizontal = false;

    function open(i) {
      panels.forEach((p, n) => {
        const on = n === i;
        p.classList.toggle('is-open', on);
        toggles[n].setAttribute('aria-expanded', String(on));
      });
    }

    toggles.forEach((t, i) => {
      t.addEventListener('click', () => {
        const isOpen = panels[i].classList.contains('is-open');
        if (isOpen && horizontal) return;   // a row always keeps one panel open
        open(isOpen ? -1 : i);
      });

      t.addEventListener('keydown', (e) => {
        const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
        let next = null;
        if (e.key in keys) next = (i + keys[e.key] + toggles.length) % toggles.length;
        if (e.key === 'Home') next = 0;
        if (e.key === 'End') next = toggles.length - 1;
        if (next === null) return;
        e.preventDefault();
        toggles[next].focus();
        if (horizontal) open(next);
      });
    });

    onMedia('(min-width: 1024px)', (wide) => {
      horizontal = wide;
      if (wide && !panels.some((p) => p.classList.contains('is-open'))) open(0);
    });
  }

  /* ---- 09. FlipCards: aria-pressed + .is-flipped, hidden face aria-hidden. ----
     Reduced motion: both faces stay visible, so the button does nothing. */

  function initFlipCards() {
    $$('.flip-card').forEach((card) => {
      const btn = $('.flip-card__btn', card);
      const front = $('.flip-card__front', card);
      const back = $('.flip-card__back', card);
      if (!btn || !front || !back) return;

      if (reducedMotion) {
        btn.removeAttribute('aria-pressed');
        btn.setAttribute('tabindex', '-1');
        return;
      }

      function set(flipped) {
        card.classList.toggle('is-flipped', flipped);
        btn.setAttribute('aria-pressed', String(flipped));
        front.setAttribute('aria-hidden', String(flipped));
        back.setAttribute('aria-hidden', String(!flipped));
      }

      btn.addEventListener('click', () => set(!card.classList.contains('is-flipped')));
      set(false);
    });
  }

  /* ---- 10. OrchardTimeline: ARIA tabs; starts on today's season in Norway ---- */

  function initTimeline() {
    const wrap = $('[data-timeline]');
    if (!wrap) return;
    const tabs = $$('[role="tab"]', wrap);
    const panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));

    function select(i, focus) {
      tabs.forEach((t, n) => {
        const on = n === i;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        panels[n].hidden = !on;
      });
      if (focus) tabs[i].focus();
    }

    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(i, false));
      t.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
        if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
        if (e.key === 'Home') next = 0;
        if (e.key === 'End') next = tabs.length - 1;
        if (next === null) return;
        e.preventDefault();
        select(next, true);
      });
    });

    // May → blossom · Jun–Aug → summer · Sep–Oct → harvest · Nov–Mar → winter · Apr → blossom ahead
    const m = osloDate().month;
    let start = 3;
    if (m === 4 || m === 5) start = 0;
    else if (m >= 6 && m <= 8) start = 1;
    else if (m === 9 || m === 10) start = 2;
    select(start, false);
  }

  /* ---- 11. Polaroids: deterministic tilt (−3…+3°) by index, via --tilt ---- */

  function initPolaroids() {
    const tilts = [-2.5, 1.5, -1, 2.5, -2, 1, -1.5, 3];
    $$('.polaroid').forEach((p, i) => {
      p.style.setProperty('--tilt', `${tilts[i % tilts.length]}deg`);
    });
  }

  /* ---- 12. Strip: ‹ › scroll by one card; disabled at the ends (IntersectionObserver) ---- */

  function initStrips() {
    $$('[data-strip]').forEach((strip) => {
      const track = $('.strip__track', strip);
      const controls = $('.strip__controls', strip);
      const prev = $('.strip__prev', strip);
      const next = $('.strip__next', strip);
      const items = $$('.strip__item', strip);
      if (!track || !controls || !items.length) return;

      controls.hidden = false;

      function step(dir) {
        const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
        track.scrollBy({ left: dir * (items[0].getBoundingClientRect().width + gap), behavior: reducedMotion ? 'auto' : 'smooth' });
      }
      prev.addEventListener('click', () => step(-1));
      next.addEventListener('click', () => step(1));

      if (!hasIO) return;
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          const atEdge = entry.intersectionRatio > 0.9;
          if (entry.target === items[0]) prev.disabled = atEdge;
          if (entry.target === items[items.length - 1]) next.disabled = atEdge;
        });
      }, { root: track, threshold: [0, 0.9, 1] });
      io.observe(items[0]);
      io.observe(items[items.length - 1]);
    });
  }

  /* ---- 13. Accordion: FAQ and the footer on phones ----
     Footer state goes to localStorage only after the visitor uses it. */

  function bindToggle(btn, panel, onChange) {
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      panel.hidden = !open;
      if (onChange) onChange(open);
    });
  }

  function initFaq() {
    $$('.faq__btn').forEach((btn) => {
      const panel = document.getElementById(btn.getAttribute('aria-controls'));
      if (!panel) return;
      btn.setAttribute('aria-expanded', 'false');
      panel.hidden = true;
      bindToggle(btn, panel);
    });
  }

  function initFooterAccordion() {
    const KEY = 'mtstreams-footer-accordion';
    const cols = $$('.site-footer [data-accordion]');
    if (!cols.length) return;

    const parts = cols.map((col) => {
      const title = $('.footer__title', col);
      const panel = $('.footer__panel', col);
      const btn = el('button', { class: 'footer__toggle', type: 'button', 'aria-controls': panel.id });
      return { key: col.getAttribute('data-accordion'), title, panel, btn, text: title.textContent };
    });

    parts.forEach((p) => {
      bindToggle(p.btn, p.panel, () => {
        const state = {};
        parts.forEach((q) => { state[q.key] = q.btn.getAttribute('aria-expanded') === 'true'; });
        store.set(KEY, state);
      });
    });

    onMedia('(max-width: 767.98px)', (phone) => {
      const saved = store.get(KEY) || {};
      parts.forEach((p) => {
        if (phone) {
          const open = saved[p.key] === true;
          p.btn.textContent = p.text;
          p.title.textContent = '';
          p.title.append(p.btn);
          p.btn.setAttribute('aria-expanded', String(open));
          p.panel.hidden = !open;
        } else {
          p.title.textContent = p.text;
          p.panel.hidden = false;
        }
      });
    });
  }

  /* ---- 14. Lightbox: room thumbnails and polaroids ([data-lightbox] groups). ----
     Arrows, Esc, swipe, counter. Focus stays inside: the rest of the page is inert. */

  function initLightbox() {
    const links = $$('a[data-lightbox]');
    if (!links.length) return;

    const box = el('div', { class: 'lightbox', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Image viewer', hidden: '' });
    const counter = el('p', { class: 'lightbox__counter', 'aria-live': 'polite' });
    const figure = el('figure', { class: 'lightbox__figure' });
    const img = el('img', { class: 'lightbox__img', alt: '' });
    const caption = el('figcaption', { class: 'lightbox__caption' });
    const btnClose = el('button', { class: 'lightbox__btn lightbox__close', type: 'button', 'aria-label': 'Close' });
    const btnPrev = el('button', { class: 'lightbox__btn lightbox__prev', type: 'button', 'aria-label': 'Previous image' });
    const btnNext = el('button', { class: 'lightbox__btn lightbox__next', type: 'button', 'aria-label': 'Next image' });
    btnClose.append(el('span', { 'aria-hidden': 'true' }, '×'));
    btnPrev.append(el('span', { 'aria-hidden': 'true' }, '‹'));
    btnNext.append(el('span', { 'aria-hidden': 'true' }, '›'));
    figure.append(img, caption);
    box.append(counter, figure, btnPrev, btnNext, btnClose);
    document.body.append(box);

    let group = [];
    let index = 0;
    let opener = null;
    let unlock = null;

    function describe(link) {
      const thumb = $('img', link);
      const fig = link.closest('figure');
      const figcap = fig && $('figcaption', fig);
      return {
        src: link.getAttribute('href'),
        alt: thumb ? thumb.alt : '',
        caption: figcap ? figcap.textContent.trim() : (thumb ? thumb.alt.replace(/^Artist's impression of /, '') : '')
      };
    }

    function render() {
      const item = describe(group[index]);
      img.src = item.src;
      img.alt = item.alt;
      caption.textContent = item.caption;
      counter.textContent = `${index + 1} / ${group.length}`;
      const single = group.length < 2;
      btnPrev.hidden = single;
      btnNext.hidden = single;
    }

    function go(dir) {
      index = (index + dir + group.length) % group.length;
      render();
    }

    function open(link) {
      const name = link.getAttribute('data-lightbox');
      group = links.filter((l) => l.getAttribute('data-lightbox') === name);
      index = group.indexOf(link);
      opener = link;
      render();
      box.hidden = false;
      unlock = lockPage(box);
      btnClose.focus();
    }

    function close() {
      if (box.hidden) return;
      box.hidden = true;
      if (unlock) unlock();
      if (opener) opener.focus();
    }

    links.forEach((link) => link.addEventListener('click', (e) => {
      e.preventDefault();
      open(link);
    }));
    btnClose.addEventListener('click', close);
    btnPrev.addEventListener('click', () => go(-1));
    btnNext.addEventListener('click', () => go(1));
    box.addEventListener('click', (e) => { if (e.target === box) close(); });

    box.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft' && group.length > 1) go(-1);
      if (e.key === 'ArrowRight' && group.length > 1) go(1);
    });

    // Swipe left / right
    let startX = null;
    box.addEventListener('pointerdown', (e) => { startX = e.clientX; });
    box.addEventListener('pointerup', (e) => {
      if (startX === null || group.length < 2) return;
      const dx = e.clientX - startX;
      startX = null;
      if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
    });
  }

  /* ---- 15. Reveal: fade-in on scroll; not the first screen, not with reduced motion ---- */

  function initReveal() {
    if (reducedMotion || !hasIO) return;
    const targets = $$([
      '.section__head', '.idea__detail', '.idea__wide', '.figures', '.hall__media', '.hall__cards > li',
      '.timeline', '.orchards__pair > .card', '.flips > li', '.split', '.casino__media', '.casino__rules',
      '.steps', '.events__media', '.events__cards > li', '.capacity', '.region__cards > li', '.map',
      '.polaroids > li', '.faq__list', '.cta-band__inner', '.contact__grid > *'
    ].join(','));
    const fold = window.innerHeight;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });

    targets.forEach((t) => {
      if (t.getBoundingClientRect().top < fold) return;   // already on screen: leave as is
      t.classList.add('js-reveal');
      io.observe(t);
    });
  }

  /* ---- 16. Counters: project figures count up once when they come into view ---- */

  function initCounters() {
    const nums = $$('[data-count]');
    if (!nums.length || reducedMotion || !hasIO) return;
    const group = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        const node = entry.target;
        const final = node.textContent;
        const target = Number(node.getAttribute('data-count'));
        const suffix = final.replace(/^[\d  ]*\d/, '');
        const t0 = performance.now();
        const tick = (t) => {
          const p = Math.min(1, (t - t0) / 1200);
          const eased = 1 - Math.pow(1 - p, 3);
          node.textContent = p < 1 ? group(Math.round(target * eased)) + suffix : final;
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.6 });
    nums.forEach((n) => io.observe(n));
  }

  /* ---- 17. MapLabels: positions from data-x / data-y (percent) via CSS variables ---- */

  function initMapLabels() {
    $$('[data-map]').forEach((map) => {
      $$('.map__label', map).forEach((label) => {
        label.style.setProperty('--x', `${Number(label.dataset.x) || 0}%`);
        label.style.setProperty('--y', `${Number(label.dataset.y) || 0}%`);
      });
      map.classList.add('map--placed');
    });
  }

  /* ---- 18. MailtoForm: validate, build a mailto: to info@ and open it with ----
     location.href. The form has no action; submit events are cancelled. */

  function initMailtoForm() {
    const form = $('#interest-form');
    if (!form) return;
    const to = form.getAttribute('data-mailto');
    const name = $('#f-name', form);
    const email = $('#f-email', form);
    const interest = $('#f-interest', form);
    const consent = $('#f-consent', form);
    const status = $('.form-status', form);
    const button = $('.interest-form__submit', form);

    // ?interest=<slug> preselects the list
    const wanted = new URLSearchParams(window.location.search).get('interest');
    if (wanted && $$('option', interest).some((o) => o.value === wanted)) interest.value = wanted;

    function setError(input, message) {
      const field = input.closest('.field');
      const id = `${input.id}-error`;
      let msg = document.getElementById(id);
      if (message) {
        if (!msg) {
          msg = el('p', { class: 'field__error', id });
          field.append(msg);
        }
        msg.textContent = message;
        field.classList.add('field--error');
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', id);
      } else {
        if (msg) msg.remove();
        field.classList.remove('field--error');
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
      }
    }

    function validate() {
      const errors = [];
      const n = name.value.trim();
      const e = email.value.trim();
      setError(name, n ? '' : 'Please enter your name.');
      if (!n) errors.push(name);
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
      setError(email, emailOk ? '' : 'Please enter a valid email address.');
      if (!emailOk) errors.push(email);
      setError(consent, consent.checked ? '' : 'Please tick the box to agree to the Privacy Policy.');
      if (!consent.checked) errors.push(consent);
      return errors;
    }

    function send() {
      const errors = validate();
      status.classList.remove('is-error', 'is-ok');
      if (errors.length) {
        status.textContent = 'Please check the highlighted fields.';
        status.classList.add('is-error');
        errors[0].focus();
        return;
      }
      const choice = interest.options[interest.selectedIndex].text;
      const subject = `Interest list: ${choice}`;
      const body = [
        'Please add me to the Mountain Streams interest list.',
        '',
        `Name: ${name.value.trim()}`,
        `Email: ${email.value.trim()}`,
        `Interested in: ${choice}`,
        '',
        'I agree that Mountain Streams may keep my name and email to send news about the project, as described in the Privacy Policy.'
      ].join('\r\n');
      status.textContent = `Your email app should open with the message ready. If not, write to ${to}.`;
      status.classList.add('is-ok');
      window.location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    }

    button.addEventListener('click', send);
    form.addEventListener('submit', (e) => { e.preventDefault(); send(); });
    [name, email, consent].forEach((input) => input.addEventListener('change', () => {
      if (input.closest('.field--error')) validate();
    }));
  }

  /* ---- 19. BackToTop: appears once the first screen has scrolled away ---- */

  function initBackToTop() {
    if (!hasIO) return;
    const sentinel = el('div', { class: 'sentinel sentinel--fold', 'aria-hidden': 'true' });
    document.body.prepend(sentinel);
    const btn = el('button', { class: 'back-to-top', type: 'button', 'aria-label': 'Back to top' });
    btn.append(el('span', { 'aria-hidden': 'true' }, '↑'));
    document.body.append(btn);

    new IntersectionObserver(([entry]) => {
      btn.classList.toggle('is-visible', !entry.isIntersecting);
    }).observe(sentinel);

    btn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
      const logo = $('.site-header .logo');
      if (logo) logo.focus({ preventScroll: true });
    });
  }

  /* ---- 20. Copyright year ---- */

  function initYear() {
    $$('.js-year').forEach((node) => {
      node.textContent = String(new Date().getFullYear());
    });
  }

  /* ---- 21. Init ---- */

  function init() {
    // CSS for JS-only controls keys off html.js
    root.classList.add('js');
    initYear();
    initHeader();
    initNavOverlay();
    initScrollSpy();
    initHeroFade();
    initRiddles();
    initRooms();
    initFlipCards();
    initTimeline();
    initPolaroids();
    initStrips();
    initFaq();
    initFooterAccordion();
    initLightbox();
    initMapLabels();
    initMailtoForm();
    initCounters();
    initReveal();
    initBackToTop();
  }

  init();
})();
