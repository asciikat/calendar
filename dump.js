/* Ezycal's brain dump: spill a jumble of words, get one card per thought, then put each in
   Today, Not today or Let it go. A card in Today is an ordinary event in the calendar.
   Everything else stays in this browser: it isn't synced and isn't in the backup file. */
(function (root) {
  'use strict';
  const C = root.EasyCore;
  const KEY = 'easycal.dump.v1';
  const LENGTH = 30; // minutes a card gets in the day until it's changed

  // ── words to cards ───────────────────────────────────────────────────────
  const PICTURES = [
    [/\b(doctor|dr|gp|dentist|hospital|appointment)\b/i, '🩺'], [/\b(meds?|tablets?|pills?|script|chemist|pharmacy|medication)\b/i, '💊'],
    [/\b(dog|dogs|puppy|vet)\b/i, '🐶'], [/\b(cat|cats|kitten)\b/i, '🐱'], [/\b(rent|landlord|house|mortgage)\b/i, '🏠'],
    [/\b(bills?|pay|money|bank|tax|centrelink)\b/i, '💵'], [/\b(washing|laundry|clothes)\b/i, '🧺'],
    [/\b(dishes|kitchen|clean|cleaning|tidy|vacuum|hoover|mess)\b/i, '🧽'], [/\b(shower|bath|teeth)\b/i, '🚿'],
    [/\b(eat|food|lunch|dinner|breakfast|cook|tea)\b/i, '🍽️'], [/\b(water|drink)\b/i, '💧'],
    [/\b(shops?|shopping|buy|groceries|milk)\b/i, '🛒'], [/\b(text|message|reply|email)\b/i, '💬'], [/\b(ring|call|phone)\b/i, '📞'],
    [/\b(car|drive|petrol|bus|train)\b/i, '🚗'], [/\b(gym|walk|run|exercise)\b/i, '👟'], [/\b(video|edit|film|youtube)\b/i, '🎬'],
    [/\b(sleep|bed|nap)\b/i, '🛏️'], [/\b(forms?|paperwork|letters?)\b/i, '📄'],
  ];
  const FEELING = /\b(feel|feeling|hate|scared|anxious|anxiety|tired|exhausted|overwhelm\w*|stress\w*|behind|useless|hopeless|sad|angry|lonely|panic\w*|failing|guilty|ashamed|worried|sick of|over it|struggling|stupid|too much|can'?t (think|cope|sleep|focus|breathe|go on|do (this|it)))\b/i;
  const HEAVY = /\b(kill(ing)? myself|suicid\w*|end it all|end(ing)? my life|want(ed)? to die|wanna die|hurt(ing)? myself|self.?harm\w*|don'?t (want to|wanna) (be here|live|be alive|wake up)|better off dead|can'?t go on)\b/i;
  const NEED = '(?:i\\s+)?(?:really\\s+)?(?:need\\s+to|have\\s+to|got\\s+to|gotta|must|should|remember\\s+to)';
  const plain = (s) => String(s || '').replace(/[’‘]/g, "'");
  const isFeeling = (t) => FEELING.test(plain(t)) || HEAVY.test(plain(t));
  const isHeavy = (t) => HEAVY.test(plain(t).replace(/\s+/g, ' '));
  const pictureFor = (t) => (PICTURES.find(([re]) => re.test(t)) || [0, '📌'])[1];

  // one thought per card: cut at punctuation, at joining words, and where a new "need to" or
  // "I'm so" starts. "buy milk and bread" is one trip, so it stays whole
  function splitThoughts(text) {
    return plain(text)
      .replace(new RegExp(`\\s+(?=(?:${NEED}|i'?m\\s+so|i\\s+can'?t|i\\s+feel|i\\s+hate)\\b)`, 'gi'), '\n')
      .replace(/\b((?:buy|get|grab|pick up)\s[^\n,;.!?]*?)\s+and\s+(?=\w+\s*(?:$|[\n,;.!?]|and\b))/gi, '$1\u0001')
      .split(/[\n;!?]+|,(?!\d)|\.(?=\s|$)|\s+(?:and|also|then|plus|but|oh)\s+/i)
      .map((s) => s.replace(/\u0001/g, ' and ').trim().replace(/^(?:(?:and|also|then|plus|but|oh|um+|so|[-*•])\s+)+/i, ''))
      .map((s) => (isFeeling(s) ? s : s.replace(new RegExp(`^${NEED}\\s+`, 'i'), '')).trim().slice(0, 200))
      .filter((s) => /[\p{L}\p{N}]/u.test(s) && !/^(i|need|and|the|so|um+)$/i.test(s))
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1));
  }

  // ── what's kept ──────────────────────────────────────────────────────────
  // cards: { id, t, bin } with bin pile, feel, later or gone.
  // planned: today's cards that became events. `time` is the time this gave it (null = all day);
  // once it's been given another time by hand, or was typed with one (`own`), it's left alone
  const blank = () => ({ cards: [], planned: [], raw: '', draft: '', first: null, heavy: false });
  function clean(d) {
    const s = blank();
    if (!d || typeof d !== 'object') return s;
    if (Array.isArray(d.cards)) s.cards = d.cards.filter((c) => c && c.id && typeof c.t === 'string' && ['pile', 'feel', 'later', 'gone'].includes(c.bin));
    if (Array.isArray(d.planned)) s.planned = d.planned.filter((p) => p && p.id && typeof p.t === 'string');
    ['raw', 'draft'].forEach((k) => { if (typeof d[k] === 'string') s[k] = d[k]; });
    if (typeof d.first === 'string') s.first = d.first;
    s.heavy = d.heavy === true;
    return s;
  }

  // The dump and its way into the calendar. Every change gives back a function that undoes it
  function createDump({ store, storage, now }) {
    const clock = now || (() => Date.now());
    let saved = !!storage;
    let state = load();
    function load() {
      if (!saved) return state || blank();
      try { return clean(JSON.parse(storage.getItem(KEY))); } catch (e) { return state || blank(); }
    }
    function save() {
      try { storage.setItem(KEY, JSON.stringify(state)); saved = true; } catch (e) { saved = false; /* kept until the page closes */ }
    }
    const today = () => C.toISO(new Date(clock()));
    const minute = () => C.minutesOfDay(new Date(clock()));
    const entry = (id) => state.planned.find((p) => p.id === id);
    const card = (id) => state.cards.find((c) => c.id === id);
    // today's cards that aren't ticked off, in order
    const mine = () => state.planned.map((p) => store.get(p.id))
      .filter((ev) => ev && ev.date === today() && ev.status !== 'done');
    const start = (ev) => (ev.time ? C.timeToMin(ev.time) : 1440);
    // the ones this may give another time: still to come, and the time is still the one it gave
    const loose = () => mine().filter((ev) => {
      const p = entry(ev.id);
      return !p.own && !ev.endDate && ev.time === p.time && start(ev) >= minute();
    }).sort((a, b) => start(a) - start(b));

    // changes run on what's saved now, so a second window's cards aren't lost
    function change(fn) {
      state = load();
      const before = JSON.stringify(state);
      const back = [];
      fn(back);
      save();
      return () => {
        back.reverse().forEach((f) => f());
        const { draft } = state;
        state = { ...clean(JSON.parse(before)), draft };
        save();
      };
    }
    function edit(back, id, patch) {
      const ev = store.get(id);
      const was = {};
      Object.keys(patch).forEach((k) => { was[k] = ev[k]; });
      if (!Object.keys(patch).some((k) => patch[k] !== was[k])) return;
      store.update(id, patch);
      back.push(() => store.update(id, was));
    }
    // give these events the next free times, one after the other, around what's already on
    function layOut(back, ids, from) {
      const rest = store.all().filter((ev) => !ids.includes(ev.id));
      let cursor = Math.max(from, minute());
      ids.forEach((id) => {
        const ev = store.get(id);
        const len = C.durationOf(ev);
        const at = C.findSlot(rest, today(), len, cursor, 1440);
        const time = at == null ? null : C.minToTime(at);
        edit(back, id, { time });
        entry(id).time = time;
        if (at != null) cursor = at + len;
        rest.push(store.get(id));
      });
    }
    // a card becomes an event, after the cards already in today
    function plan(back, c, len) {
      const p = C.parseQuick(c.t, clock(), { weekStart: 1 });
      const own = !!(p.title && p.time && p.date === today() && !p.endDate);
      const length = (own && p.durationMin) || len || LENGTH;
      const last = loose().filter((ev) => ev.time).pop();
      const items = store.all();
      let at = last ? C.findSlot(items, today(), length, Math.max(minute(), start(last) + C.durationOf(last)), 1440) : null;
      if (at == null) at = C.findSlot(items, today(), length, minute(), 1440);
      const time = own ? p.time : at == null ? null : C.minToTime(at);
      const ev = store.add({ title: own ? p.title : c.t, date: today(), time, durationMin: length, type: 'task' });
      back.push(() => store.remove(ev.id));
      state.cards = state.cards.filter((x) => x.id !== c.id);
      state.planned.push({ id: ev.id, t: c.t, title: ev.title, time, own });
      return ev;
    }
    // an event goes back to being a card
    function unplan(back, id) {
      const ev = store.get(id);
      const p = entry(id);
      if (!ev || !p) return null;
      store.remove(id);
      back.push(() => store.restore(id));
      state.planned = state.planned.filter((x) => x.id !== id);
      if (state.first === id) state.first = null;
      return { id: C.newId(), t: ev.title === p.title ? p.t : ev.title, bin: 'pile' };
    }

    return {
      state: () => state,
      reload() { state = load(); },
      setDraft(text) { state = { ...load(), draft: text }; save(); },
      // today's events: every one, with what the brain dump may do to it
      today() {
        const free = new Set(loose().map((ev) => ev.id));
        const own = new Set(mine().map((ev) => ev.id));
        return C.occurrences(store.all(), today(), today()).map((o) => o.item).filter((ev) => ev.status !== 'done')
          .map((ev) => ({ ev, mine: own.has(ev.id), loose: free.has(ev.id) }));
      },
      sort(text) {
        const thoughts = splitThoughts(text);
        if (!thoughts.length) return null;
        return change(() => {
          thoughts.forEach((t) => state.cards.push({ id: C.newId(), t, bin: isFeeling(t) ? 'feel' : 'pile' }));
          state.raw += (state.raw ? '\n\n' : '') + text.trim();
          if (isHeavy(text)) state.heavy = true;
          state.planned = state.planned.filter((p) => { const ev = store.get(p.id); return !ev || ev.date >= today(); });
          state.draft = '';
        });
      },
      rename(id, t) {
        const text = t.trim().slice(0, 200);
        if (!text || !card(id) || card(id).t === text) return;
        change(() => { if (card(id)) card(id).t = text; });
      },
      // to a bin, or to Today, where `before` is the event to go in front of
      move(id, bin, before) {
        if (!card(id) && !entry(id)) return null;
        return change((back) => {
          let c = card(id);
          const line = loose().map((ev) => ev.id);
          if (bin === 'today' && !c && line.includes(id)) {
            const from = Math.min(...loose().map(start));
            const order = line.filter((x) => x !== id);
            order.splice(before && order.includes(before) ? order.indexOf(before) : order.length, 0, id);
            layOut(back, order, from);
            return;
          }
          if (!c) c = unplan(back, id);
          if (!c) return;
          state.cards = state.cards.filter((x) => x.id !== c.id);
          if (bin !== 'today') { state.cards.push({ ...c, bin }); return; }
          const from = Math.min(1440, ...loose().map(start));
          const ev = plan(back, c);
          const order = loose().map((x) => x.id).filter((x) => x !== ev.id);
          if (before && order.includes(before) && !entry(ev.id).own) {
            order.splice(order.indexOf(before), 0, ev.id);
            layOut(back, order, from);
          }
        });
      },
      setLength(id, len) {
        if (!store.get(id) || !entry(id)) return null;
        return change((back) => {
          const line = loose();
          edit(back, id, { durationMin: len });
          if (line.some((ev) => ev.id === id)) layOut(back, line.map((ev) => ev.id), Math.min(...line.map(start)));
        });
      },
      // one small thing, first. The quickest kinds win, then whatever's nearest the top
      pick() {
        const QUICK = ['💧', '💊', '🍽️', '💬', '🚿', '🐶', '🐱', '📞'];
        const rank = (t) => { const n = QUICK.indexOf(pictureFor(t)); return n < 0 ? QUICK.length : n; };
        const all = [...loose().map((ev) => ({ id: ev.id, t: ev.title })), ...state.cards.filter((c) => c.bin === 'pile')];
        if (!all.length) return null;
        const best = all.reduce((a, b) => (rank(b.t) < rank(a.t) ? b : a));
        return change((back) => {
          const c = card(best.id);
          const id = c ? plan(back, c, 15).id : best.id;
          state.first = id;
          if (!entry(id).own) layOut(back, [id, ...loose().map((ev) => ev.id).filter((x) => x !== id)], minute());
        });
      },
      empty(bin) { return change(() => { state.cards = state.cards.filter((c) => c.bin !== bin); }); },
      forgetWords() { return change(() => { state.raw = ''; }); },
      hideHelp() { change(() => { state.heavy = false; }); },
    };
  }

  // ── the screen ───────────────────────────────────────────────────────────
  function attach({ store, storage, dialog, onSeeDay }) {
    const $ = (id) => document.getElementById(id);
    const esc = (v) => String(v).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
    const dump = createDump({ store, storage });
    const body = $('dump-body');
    const mess = $('dump-mess');
    let writing = true;
    let lit = null; // the card the three big buttons act on
    let drag = null;
    let busy = false;
    const openLists = {};

    const pic = (t, p) => `<span class="dump-pic" aria-hidden="true">${p || pictureFor(t)}</span>`;
    const grip = (t) => `<button class="dump-grip" type="button" data-grip tabindex="-1" aria-label="Drag ${esc(t)}">⠿</button>`;
    function draw() {
      const s = dump.state();
      const of = (bin) => s.cards.filter((c) => c.bin === bin);
      const pile = of('pile');
      const today = dump.today();
      const any = s.cards.length || s.raw || today.some((t) => t.mine);
      $('dump-write').hidden = !writing;
      $('dump-sort').hidden = writing;
      $('dump-dock').hidden = writing;
      $('dump-back').hidden = !any;
      if (writing) return;
      if (!pile.some((c) => c.id === lit) && !today.some((t) => t.mine && t.ev.id === lit)) lit = pile.length ? pile[0].id : null;
      const big = pile.find((c) => c.id === lit);

      $('dump-help').hidden = !s.heavy;
      $('dump-pile').innerHTML = `<h3>${pile.length ? `${pile.length} to sort` : 'All sorted'}</h3>${pile.length
        ? `<p class="dump-soft">Where does the <b>${big ? 'big' : 'yellow'} one</b> go? Tap a button below, or drag it.</p>${[...(big ? [big] : []), ...pile.filter((c) => c !== big)].map((c) => (c === big
          ? `<div class="dump-card is-lit is-big" data-card="${esc(c.id)}">${pic(c.t)}<input id="dump-edit" aria-label="Change the words" value="${esc(c.t)}" maxlength="200" autocomplete="off" enterkeyhint="done">${grip(c.t)}</div>`
          : `<div class="dump-card" data-card="${esc(c.id)}">${pic(c.t)}<button class="dump-name" type="button" data-light>${esc(c.t)}</button>${grip(c.t)}</div>`)).join('')}`
        : '<p class="dump-none">Nothing left to decide.</p>'}`;

      const feel = of('feel');
      $('dump-feel').hidden = !feel.length;
      $('dump-feel').innerHTML = `<h3>Just feelings</h3><p class="dump-soft">Nothing to do here. They’re allowed.</p>${feel.map((c) => `<div class="dump-card" data-card="${esc(c.id)}">${pic(c.t, '💭')}<span class="dump-name">${esc(c.t)}</span><button class="btn" type="button" data-to="pile" aria-label="It’s a job: ${esc(c.t)}">It’s a job</button><button class="btn" type="button" data-to="gone" aria-label="Let go: ${esc(c.t)}">Let go</button></div>`).join('')}`;

      $('dump-today').innerHTML = `<h3>Today</h3>${today.length ? today.map(({ ev, mine, loose }) => {
        const at = ev.time && !C.isMultiDay(ev) ? C.timeToMin(ev.time) : null;
        const len = C.durationOf(ev);
        const when = at == null ? 'Any time' : `${C.fmtTime(at)} to ${C.fmtTime((at + len) % 1440)}`;
        const cls = `dump-card is-block${mine ? '' : ' is-fixed'}${ev.id === lit ? ' is-lit' : ''}`;
        const name = `<small>${ev.id === s.first ? 'Just this one. ' : ''}${when}</small>${esc(ev.title)}`;
        return `<div class="${cls}" ${mine ? `data-card="${esc(ev.id)}"` : ''} ${loose ? 'data-loose' : ''} style="min-height:${56 + Math.min(180, at == null ? 0 : len) * 0.8}px">${pic(ev.title)}${mine
          ? `<button class="dump-name" type="button" data-light aria-pressed="${ev.id === lit}">${name}</button>${at == null ? '' : `<button class="btn" type="button" data-len="${len}" aria-label="${C.fmtDuration(len)} long. Tap to change">${C.fmtDuration(len)}</button>`}${grip(ev.title)}`
          : `<span class="dump-name">${name}</span>`}</div>`;
      }).join('') : '<p class="dump-none">Nothing yet. One thing is enough.</p>'}${today.filter((t) => t.mine).length > 3
        ? '<p class="dump-soft">That’s plenty for one day. Want to move one to Not today?</p>'
        : today.some((t) => t.mine) ? '<p class="dump-soft">Drag to change the order. Tap a card to move it somewhere else.</p>' : ''}`;

      $('dump-lists').innerHTML = [['later', '🌙 Not today'], ['gone', '🎈 Let go']].map(([bin, label]) => {
        const l = of(bin);
        return l.length ? `<details data-list="${bin}"${openLists[bin] ? ' open' : ''}><summary>${label} (${l.length})</summary>${l.map((c) => `<div class="dump-card" data-card="${esc(c.id)}">${pic(c.t)}<span class="dump-name">${esc(c.t)}</span><button class="btn" type="button" data-to="pile" aria-label="Bring back ${esc(c.t)}">Bring back</button></div>`).join('')}${bin === 'gone' ? '<button class="link" type="button" data-empty="gone">Clear these for good</button>' : ''}</details>` : '';
      }).join('') + (s.raw ? `<details data-list="raw"${openLists.raw ? ' open' : ''}><summary>My exact words</summary><p class="dump-raw">${esc(s.raw)}</p><button class="link" type="button" data-forget>Clear my words</button></details>` : '');

      $('dump-pick').disabled = !pile.length && !today.some((t) => t.loose);
      const ripe = today.find((t) => t.ev.id === lit);
      dialog.querySelectorAll('#dump-dock button').forEach((b) => { b.disabled = lit == null || (b.dataset.bin === 'today' && !!ripe && ripe.loose); });
    }

    // run a change without redrawing halfway, then offer to undo it
    function act(fn, message) {
      busy = true;
      const undo = fn();
      busy = false;
      if (undo) say(message, undo);
      draw();
    }
    let timer = 0;
    function say(message, undo) {
      const el = $('dump-say');
      el.innerHTML = `<span>${esc(message)}</span><button class="btn" type="button">Undo</button>`;
      el.querySelector('button').addEventListener('click', () => {
        busy = true;
        undo();
        busy = false;
        el.hidden = true;
        mess.value = dump.state().draft;
        draw();
      });
      el.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => { el.hidden = true; }, 7000);
    }
    const SAID = { today: 'In today.', later: 'Not today. It’ll wait.', gone: 'Let go.', pile: 'Back in the pile.' };
    const move = (id, bin, before) => act(() => dump.move(id, bin, before), SAID[bin]);
    // keep what's been typed on the big card
    function keepEdit() {
      const el = $('dump-edit');
      if (el) dump.rename(el.closest('[data-card]').dataset.card, el.value);
    }
    function show(write) {
      writing = write;
      $('dump-say').hidden = true;
      draw();
      body.scrollTop = 0;
    }

    mess.addEventListener('input', () => dump.setDraft(mess.value));
    $('dump-go').addEventListener('click', () => {
      if (!splitThoughts(mess.value).length) { mess.focus(); return; }
      dump.sort(mess.value);
      mess.value = '';
      lit = null;
      show(false);
    });
    $('dump-back').addEventListener('click', () => show(false));
    $('dump-more').addEventListener('click', () => { keepEdit(); show(true); mess.focus(); });
    $('dump-pick').addEventListener('click', () => {
      keepEdit();
      act(() => dump.pick(), 'Just this one. The rest can wait.');
      const el = dialog.querySelector(`[data-card="${CSS.escape(dump.state().first || '')}"]`);
      if (el) el.scrollIntoView({ block: 'center' });
    });
    $('dump-day').addEventListener('click', () => { dialog.close(); onSeeDay(); });
    $('dump-help-hide').addEventListener('click', () => { dump.hideHelp(); draw(); });
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { stop(); keepEdit(); });
    dialog.addEventListener('toggle', (e) => { if (e.target.dataset.list) openLists[e.target.dataset.list] = e.target.open; }, true);
    dialog.addEventListener('change', (e) => { if (e.target.id !== 'dump-edit') return; keepEdit(); if (pressing) stale = true; else draw(); });
    dialog.addEventListener('keydown', (e) => { if (e.target.id === 'dump-edit' && e.key === 'Enter') e.target.blur(); });
    // A tap elsewhere takes focus off the big card, which saves it. Redrawing right then would
    // pull the tapped button out from under the finger, so that waits until the tap is over
    let pressing = false;
    let stale = false;
    let pressTimer = 0;
    dialog.addEventListener('pointerdown', () => { clearTimeout(pressTimer); pressing = true; }, true);
    ['pointerup', 'pointercancel'].forEach((type) => document.addEventListener(type, () => {
      if (!pressing) return;
      pressTimer = setTimeout(() => {
        pressing = false;
        if (stale && dialog.open && !drag) draw();
        stale = false;
      }, 400);
    }));
    dialog.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const holder = b.closest('[data-card]');
      const id = holder && holder.dataset.card;
      if (b.dataset.bin && lit != null) { keepEdit(); move(lit, b.dataset.bin); }
      else if ('light' in b.dataset) { keepEdit(); lit = id; draw(); }
      else if (b.dataset.len) act(() => dump.setLength(id, { 15: 30, 30: 60, 60: 90, 90: 120 }[b.dataset.len] || 15), 'Changed how long.');
      else if (b.dataset.to) move(id, b.dataset.to);
      else if (b.dataset.empty) act(() => dump.empty(b.dataset.empty), 'Cleared.');
      else if ('forget' in b.dataset) act(() => dump.forgetWords(), 'Cleared.');
    });

    // ── dragging: by the dots with a finger, or anywhere on the card with a mouse ──
    function clearOver() { dialog.querySelectorAll('.is-over').forEach((el) => el.classList.remove('is-over')); }
    function under() {
      const el = document.elementFromPoint(drag.x, drag.y);
      const bin = el && el.closest('#dump [data-bin]');
      const before = el && el.closest('#dump-today [data-loose]');
      return { bin, before: before && before.dataset.card !== drag.id ? before : null };
    }
    function follow() {
      drag.ghost.style.left = `${Math.max(4, Math.min(innerWidth - 274, drag.x - 135))}px`;
      drag.ghost.style.top = `${drag.y - 76}px`;
      clearOver();
      const t = under();
      if (t.before || t.bin) (t.before || t.bin).classList.add('is-over');
    }
    function scroll() {
      if (!drag || !drag.ghost) return;
      const r = body.getBoundingClientRect();
      const v = drag.y < r.top + 50 ? -9 : drag.y > r.bottom - 50 && drag.y < r.bottom ? 9 : 0;
      if (v) { body.scrollTop += v; follow(); }
      requestAnimationFrame(scroll);
    }
    function stop() {
      if (drag && drag.ghost) drag.ghost.remove();
      drag = null;
      clearOver();
    }
    dialog.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('[data-card]');
      if (!el || drag || !e.isPrimary || e.button || !el.querySelector('[data-grip]')) return;
      const handle = e.target.closest('[data-grip]');
      if (!handle && (e.pointerType !== 'mouse' || e.target.closest('input, [data-len]'))) return;
      drag = { id: el.dataset.card, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, el, ghost: null };
    });
    document.addEventListener('pointermove', (e) => {
      if (!drag || !e.isPrimary) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (!drag.ghost) {
        if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 7) return;
        const input = drag.el.querySelector('input');
        const label = input ? input.value : drag.el.querySelector('.dump-name').lastChild.textContent;
        drag.ghost = document.createElement('div');
        drag.ghost.className = 'dump-card dump-ghost';
        drag.ghost.innerHTML = `${pic(label)}<span class="dump-name">${esc(label)}</span>`;
        dialog.appendChild(drag.ghost);
        requestAnimationFrame(scroll);
      }
      follow();
    });
    document.addEventListener('pointerup', (e) => {
      if (!drag || !e.isPrimary) return;
      const d = drag;
      const t = d.ghost ? under() : null;
      stop();
      if (!t) return;
      // the release also clicks whatever it lands on
      const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      document.addEventListener('click', swallow, true);
      setTimeout(() => document.removeEventListener('click', swallow, true), 0);
      const from = d.el.closest('[data-bin]');
      if (t.bin && (t.bin !== from || t.bin.dataset.bin === 'today')) move(d.id, t.bin.dataset.bin, t.before ? t.before.dataset.card : undefined);
      else draw();
    });
    document.addEventListener('pointercancel', stop);

    // something changed elsewhere: another window, another device, or a tick in a to-do app
    function heard() {
      if (busy || drag || !dialog.open || document.activeElement === $('dump-edit')) return;
      draw();
    }
    store.subscribe(heard);
    root.addEventListener('storage', (e) => {
      if (e.key !== KEY) return;
      dump.reload();
      if (document.activeElement !== mess) mess.value = dump.state().draft;
      heard();
    });

    return {
      open() {
        dump.reload();
        const s = dump.state();
        mess.value = s.draft;
        // carry on where it was left: half-typed words first, then cards waiting for a home
        writing = !!s.draft || !s.cards.some((c) => c.bin === 'pile');
        lit = null;
        $('dump-say').hidden = true;
        draw();
        dialog.showModal();
        body.scrollTop = 0;
        if (writing) mess.focus();
        else $('dump-title').focus();
      },
    };
  }

  root.EasyDump = { splitThoughts, isFeeling, isHeavy, pictureFor, createDump, attach };
})(window);
