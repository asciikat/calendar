/* Ezycal's bad brain day: the day shrinks to one thing at a time, in tiny steps if that's still
   too big, with the basics to tick, what's booked, and one person to reach. What's ticked,
   and that person, stay in this browser: they aren't synced and aren't in the backup file. */
(function (root) {
  'use strict';
  const C = root.EasyCore;
  const KEY = 'easycal.rough.v1';
  const SOON = 60; // minutes ahead that something booked can become the one thing
  const BASICS = [['water', '💧', 'Water'], ['food', '🍽️', 'Food'], ['meds', '💊', 'Meds'], ['wash', '🚿', 'Wash'], ['hi', '👋', 'Say hi']];

  // tiny first steps, by the picture the words get in the brain dump
  const STEPS = {
    '🩺': ['Find the number or the address.', 'Write one line you want to say.', 'Go, or press call. Read your line.'],
    '📞': ['Find the number. Don’t ring yet.', 'Write one line you want to say.', 'Press call. Read your line.'],
    '💬': ['Open the message.', 'Type “rough day, talk soon”.', 'Press send.'],
    '🧺': ['Pick up one thing.', 'Put what’s near you in a pile.', 'Carry one lot to the machine.'],
    '🧽': ['Pick up one thing.', 'Clear one small spot.', 'Do two more minutes.'],
    '🛒': ['Write down the one thing you need most.', 'Put your shoes by the door.', 'Just go for that one thing.'],
    '🐶': ['Check what they need right now.', 'Get that one thing ready.', 'Do just that.'],
    '🐱': ['Check what they need right now.', 'Get that one thing ready.', 'Do just that.'],
    '🏠': ['Find the letter or message about it.', 'Read just the amount and the date.', 'Pay it, or message to ask for more time.'],
    '💵': ['Find the letter or message about it.', 'Read just the amount and the date.', 'Pay it, or message to ask for more time.'],
    '📄': ['Put it in front of you.', 'Fill in just your name.', 'Do one more line.'],
    '🚿': ['Put a towel out.', 'Turn the water on.', 'Just rinse. That’s enough.'],
    '🍽️': ['Pick the easiest food you’ve got.', 'Put it in front of you.', 'Have a few bites.'],
    '💊': ['Find the packet.', 'Check if you’ve already had it today.', 'If it’s due, take it as the label says.'],
    '👟': ['Put your shoes on.', 'Step outside.', 'Go to the corner and back.'],
    '🎬': ['Open it up.', 'Do one tiny bit.', 'Save it.'],
  };
  const ANY = ['Just get it out, or open it.', 'Do two minutes.', 'Do two more, or stop.'];
  const picture = (t) => (root.EasyDump ? root.EasyDump.pictureFor(t) : '📌');
  const stepsFor = (t) => STEPS[picture(t)] || ANY;

  function countdown(minutes) {
    if (minutes <= 0) return 'Now';
    if (minutes < 60) return `In ${minutes} min`;
    const half = Math.round(minutes / 30) / 2;
    const whole = Math.floor(half);
    return `In ${whole}${half % 1 ? '½' : ''} hour${half === 1 ? '' : 's'}`;
  }

  function createRough({ store, storage, now }) {
    const clock = now || (() => Date.now());
    const today = () => C.toISO(new Date(clock()));
    const minute = () => Math.floor(C.minutesOfDay(new Date(clock())));
    const fresh = (old) => ({ day: today(), on: false, rest: false, skipped: [], step: null, basics: {}, who: (old && old.who) || '', num: (old && old.num) || '' });
    let saved = !!storage;
    let state = fresh();
    load();
    function load() {
      let d = state;
      if (saved) { try { d = JSON.parse(storage.getItem(KEY)) || state; } catch (e) { /* keep what's here */ } }
      const s = fresh({ who: typeof d.who === 'string' ? d.who : '', num: typeof d.num === 'string' ? d.num : '' });
      // each day starts clean, apart from who to call
      if (d.day === s.day) {
        s.on = d.on === true;
        s.rest = d.rest === true;
        if (Array.isArray(d.skipped)) s.skipped = d.skipped.filter((x) => typeof x === 'string');
        if (d.step && typeof d.step.id === 'string' && d.step.n >= 0) s.step = { id: d.step.id, n: Math.floor(d.step.n) };
        BASICS.forEach(([k]) => { if (d.basics && C.isTime(d.basics[k])) s.basics[k] = d.basics[k]; });
      }
      state = s;
    }
    function change(fn) {
      load();
      const before = JSON.stringify(state);
      const back = [];
      fn(back);
      const save = () => { try { storage.setItem(KEY, JSON.stringify(state)); saved = true; } catch (e) { saved = false; } };
      save();
      return () => { back.reverse().forEach((f) => f()); state = JSON.parse(before); save(); };
    }
    function edit(back, id, patch) {
      const ev = store.get(id);
      if (!ev) return;
      const was = {};
      Object.keys(patch).forEach((k) => { was[k] = ev[k]; });
      store.update(id, patch);
      back.push(() => store.update(id, was));
    }

    // today, sorted into the one thing, what's booked, and the jobs that can wait
    function view() {
      load();
      const all = C.occurrences(store.all(), today(), today()).filter((o) => o.dayCount === 1 && o.item.status !== 'done').map(({ item: ev }) => {
        const start = ev.time ? C.timeToMin(ev.time) - minute() : null;
        const over = start != null && start + C.durationOf(ev) <= 0;
        return { ev, start, over, job: ev.type === 'task' };
      });
      // soonest first; then the jobs with no time, and the ones whose time has gone
      const when = (x) => (x.start == null || x.over ? 5000 : x.start);
      const skip = (x) => state.skipped.indexOf(x.ev.id);
      const order = (a, b) => skip(a) - skip(b) || when(a) - when(b);
      const booked = all.filter((x) => !x.job && !x.over).sort((a, b) => when(a) - when(b));
      let can = all.filter((x) => x.job || (x.start != null && x.start <= SOON)).sort(order);
      if (!can.length) can = booked.filter((x) => x.start != null).sort(order);
      const held = state.step && all.find((x) => x.ev.id === state.step.id);
      const one = held || can[0] || null;
      const shown = state.rest ? null : one;
      return {
        state, one, more: can.length > 1,
        booked: booked.filter((x) => x !== shown),
        waiting: all.filter((x) => x.job && x !== shown),
      };
    }
    // the same time tomorrow, or the next free time after it if that's taken
    function toTomorrow(back, id) {
      const ev = store.get(id);
      if (!ev || ev.date !== today()) return;
      const next = C.addDays(today(), 1);
      const patch = C.dropPatch(ev, ev.date, next);
      if (ev.time) {
        const at = C.findSlot(store.all(), next, C.durationOf(ev), C.timeToMin(ev.time), 1440);
        const free = C.freeGaps(store.all(), next, C.timeToMin(ev.time), 1440)[0];
        const fits = free && free[0] === C.timeToMin(ev.time) && free[1] - free[0] >= C.durationOf(ev);
        if (!fits && at != null) patch.time = C.minToTime(at);
      }
      edit(back, id, patch);
    }

    return {
      view,
      on(yes) { change(() => { state.on = yes; if (yes) { state.rest = false; state.step = null; } }); },
      done: (id) => change((back) => { edit(back, id, { status: 'done' }); state.step = null; state.rest = true; }),
      skip: (id) => change(() => { state.skipped = [...state.skipped.filter((x) => x !== id), id]; state.step = null; }),
      step: (id, n) => change(() => { state.step = { id, n }; }),
      rest: (yes) => change(() => { state.rest = yes; state.step = null; }),
      tomorrow: (ids) => change((back) => { ids.forEach((id) => toTomorrow(back, id)); }),
      basic: (k) => change(() => { if (state.basics[k]) delete state.basics[k]; else state.basics[k] = C.minToTime(minute()); }),
      person: (who, num) => change(() => { state.who = who.trim().slice(0, 60); state.num = num.trim().slice(0, 30); }),
    };
  }

  // ── the screen ───────────────────────────────────────────────────────────
  function attach({ store, storage, dialog }) {
    const $ = (id) => document.getElementById(id);
    const esc = (v) => String(v).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
    const rough = createRough({ store, storage });
    const HELLO = 'Rough day. Can you check on me?';
    let editing = false;
    let showAll = false; // everything booked, or only the next two
    let busy = false;
    let now = null; // what's on screen

    const put = (id, html) => { if ($(id).dataset.html !== html) { $(id).innerHTML = html; $(id).dataset.html = html; } };
    const near = (x) => `--near:${C.closeness(x.over ? null : x.start).toFixed(2)}`;
    const timeOf = (x) => (x.start == null ? 'Any time today' : x.over ? 'Any time now' : `<b>${countdown(x.start)}</b> ${C.fmtTime(C.timeToMin(x.ev.time))}`);
    function draw() {
      // the parts are redrawn, so put keyboard focus back on the same button
      const at = document.activeElement;
      const key = at && dialog.contains(at) && at.dataset.do ? `[data-do="${at.dataset.do}"]${at.dataset.id ? `[data-id="${CSS.escape(at.dataset.id)}"]` : ''}` : '';
      now = rough.view();
      const { state: s, one, more, booked, waiting } = now;
      const pic = (t) => `<div class="rough-pic" aria-hidden="true">${t}</div>`;
      const id = one ? `data-id="${esc(one.ev.id)}"` : '';
      let html;
      if (s.rest || !one) {
        html = `<div class="rough-card is-rest">${pic('🛋️')}<h3>${s.rest ? 'That’s enough for today' : 'Nothing you have to do'}</h3><p>Resting is allowed. Nothing here is chasing you.</p>${one ? '<button class="rough-btn" type="button" data-do="more">Show me one more thing</button>' : ''}</div>`;
      } else if (s.step) {
        const steps = stepsFor(one.ev.title);
        html = `<div class="rough-card" data-type="${one.ev.type}" style="${near(one)}">${pic(picture(one.ev.title))}<p>${esc(one.ev.title)}. Just this bit:</p><h3>${steps[Math.min(s.step.n, steps.length - 1)]}</h3><button class="rough-btn is-main" type="button" data-do="next" ${id}>Did that</button><button class="rough-btn" type="button" data-do="stop">Stop here. That counts.</button></div>`;
      } else {
        html = `<div class="rough-card" data-type="${one.ev.type}" style="${near(one)}">${pic(picture(one.ev.title))}<h3>${esc(one.ev.title)}</h3><p class="rough-when">${timeOf(one)}</p><button class="rough-btn is-main" type="button" data-do="done" ${id}>Done</button><div class="rough-two"><button class="rough-btn" type="button" data-do="big" ${id}>Too big</button>${more ? `<button class="rough-btn" type="button" data-do="skip" ${id}>Not this one</button>` : ''}</div><button class="rough-btn" type="button" data-do="rest">I can’t today</button></div>`;
      }
      put('rough-one', html);
      $('rough-booked').hidden = !booked.length;
      put('rough-booked', `<h3>Booked today</h3>${(showAll ? booked : booked.slice(0, 2)).map((x) => `<div class="rough-booked" data-type="${x.ev.type}" style="${near(x)}"><div><p class="rough-when">${timeOf(x)}</p><strong>${esc(x.ev.title)}</strong></div><button class="rough-btn" type="button" data-do="later" data-id="${esc(x.ev.id)}" aria-label="Move ${esc(x.ev.title)} to tomorrow">Tomorrow</button></div>`).join('')}${booked.length > 2 ? `<button class="btn" type="button" data-do="all" aria-expanded="${showAll}">${showAll ? 'Just the next two' : `${booked.length - 2} more later`}</button>` : ''}`);
      $('rough-wait').hidden = !waiting.length;
      put('rough-wait', `<p>${waiting.length} ${s.rest || !one ? '' : 'other '}job${waiting.length === 1 ? ' is' : 's are'} waiting quietly.</p><button class="btn" type="button" data-do="tomorrow">Move to tomorrow</button>`);
      put('rough-basics', BASICS.map(([k, p, n]) => `<button type="button" data-do="basic" data-id="${k}" aria-pressed="${!!s.basics[k]}"><span aria-hidden="true">${p}</span>${n}${s.basics[k] ? `<small>${C.fmtTime(C.timeToMin(s.basics[k]))}</small>` : ''}</button>`).join(''));
      const call = s.num.replace(/[^\d+*#]/g, '');
      put('rough-person', editing
        ? `<form id="rough-form"><label>Name<input id="rough-who" value="${esc(s.who)}" maxlength="60" autocomplete="off"></label><label>Phone number<input id="rough-num" type="tel" value="${esc(s.num)}" maxlength="30" autocomplete="off"></label><button class="btn btn--primary" type="submit">Save</button></form>`
        : !s.who && !call ? '<p class="dump-soft">Someone safe to call or text on a day like this.</p><button class="btn" type="button" data-do="person">Add your person</button>'
          : `<div class="rough-who"><strong>${esc(s.who || 'Your person')}</strong>${call ? `<span>${esc(s.num)}</span>` : ''}</div><div class="dump-row">${call ? `<a class="btn" href="tel:${esc(call)}">Call</a><a class="btn" href="sms:${esc(call)}?&body=${encodeURIComponent(HELLO)}">Text “Rough day”</a>` : ''}<button class="btn" type="button" data-do="copy">Copy a message</button><button class="btn" type="button" data-do="person">Change</button></div>`);
      if (key && !dialog.contains(document.activeElement)) { const el = dialog.querySelector(key); if (el) el.focus({ preventScroll: true }); }
    }
    let timer = 0;
    function say(message, undo) {
      const el = $('rough-say');
      el.innerHTML = `<span>${esc(message)}</span>${undo ? '<button class="btn" type="button">Undo</button>' : ''}`;
      if (undo) el.querySelector('button').addEventListener('click', () => { busy = true; undo(); busy = false; el.hidden = true; draw(); });
      el.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => { el.hidden = true; }, 7000);
    }
    function act(fn, message) {
      busy = true;
      const undo = fn();
      busy = false;
      $('rough-say').hidden = true;
      if (message) say(message, undo);
      draw();
    }
    const DO = {
      done: (id) => act(() => rough.done(id), 'Done. That’s a real thing you did.'),
      big: (id) => act(() => rough.step(id, 0)),
      skip: (id) => act(() => rough.skip(id), 'OK, not that one.'),
      next(id) {
        const ev = store.get(id);
        const n = now.state.step ? now.state.step.n + 1 : 0;
        if (ev && n < stepsFor(ev.title).length) act(() => rough.step(id, n));
        else DO.done(id);
      },
      stop: () => act(() => rough.rest(true), 'That counts.'),
      rest: () => act(() => rough.rest(true)),
      more: () => act(() => rough.rest(false)),
      later: (id) => act(() => rough.tomorrow([id]), 'Moved to tomorrow. They won’t know unless you tell them.'),
      tomorrow: () => act(() => rough.tomorrow(now.waiting.map((x) => x.ev.id)), 'Moved to tomorrow.'),
      basic: (k) => act(() => rough.basic(k), now.state.basics[k] ? 'Unticked.' : ''),
      person() { editing = true; draw(); $('rough-who').focus(); },
      all() { showAll = !showAll; draw(); },
      copy() {
        const no = () => say(`Couldn’t copy. You could type: ${HELLO}`);
        if (!navigator.clipboard) no();
        else navigator.clipboard.writeText(HELLO).then(() => say('Copied. Paste it in a message.'), no);
      },
    };
    dialog.addEventListener('click', (e) => {
      const b = e.target.closest('[data-do]');
      if (b) DO[b.dataset.do](b.dataset.id);
    });
    dialog.addEventListener('submit', (e) => {
      e.preventDefault();
      rough.person($('rough-who').value, $('rough-num').value);
      editing = false;
      draw();
    });
    $('rough-help-btn').addEventListener('click', () => {
      const open = $('rough-help').hidden;
      $('rough-help').hidden = !open;
      $('rough-help-btn').setAttribute('aria-expanded', String(open));
      if (open) $('rough-help').scrollIntoView({ block: 'nearest' });
    });
    $('rough-off').addEventListener('click', () => { rough.on(false); dialog.close(); });
    // closing it any way (the button, Esc, a phone's Back) means the day is back
    dialog.addEventListener('close', () => { editing = false; rough.on(false); });
    const heard = () => { if (!busy && dialog.open) draw(); };
    store.subscribe(heard);
    // the words grow as the time gets nearer
    setInterval(heard, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) heard(); });
    root.addEventListener('storage', (e) => { if (e.key === KEY) heard(); });

    function open() {
      rough.on(true);
      showAll = false;
      $('rough-say').hidden = true;
      $('rough-help').hidden = true;
      $('rough-help-btn').setAttribute('aria-expanded', 'false');
      draw();
      dialog.showModal();
      $('rough-body').scrollTop = 0;
      $('rough-title').focus();
    }
    // still on from earlier today: come back to it, where it was left
    if (rough.view().state.on) {
      draw();
      dialog.showModal();
      $('rough-title').focus();
    }
    return { open };
  }

  root.EasyRough = { stepsFor, countdown, createRough, attach };
})(window);
