/* Ezycal's brain dump: spill a jumble of words, get one card per thought, then give each a day
   and time (plan.js suggests one), or put it in Today, Not today or Let it go. A card with a day
   is an ordinary event in the calendar.
   Everything else stays in this browser: it isn't synced and isn't in the backup file. */
(function (root) {
  'use strict';
  const C = root.EasyCore;
  const Plan = root.EasyPlan;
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
  // cards: { id, t, bin } with bin pile, feel, later or gone, and what's known about it so far:
  // when (see plan.js), len in minutes, day (picked by hand), not (times turned down).
  // level: how overloaded, 1 to 4, asked afresh each day (levelDay).
  // planned: cards that became events. `time` is the time this gave it (null = all day);
  // once it's been given another time by hand, or was typed with one (`own`), it's left alone
  const blank = () => ({ cards: [], planned: [], raw: '', draft: '', first: null, heavy: false, level: null, levelDay: null });
  function clean(d) {
    const s = blank();
    if (!d || typeof d !== 'object') return s;
    if (Array.isArray(d.cards)) s.cards = d.cards.filter((c) => c && c.id && typeof c.t === 'string' && ['pile', 'feel', 'later', 'gone'].includes(c.bin)).map((c) => {
      const w = c.when;
      const ok = w && C.isISO(w.from) && (w.to === null || C.isISO(w.to)) && typeof w.label === 'string';
      return { ...c, when: ok ? w : null, len: c.len > 0 && c.len <= 1440 ? c.len : null, day: C.isISO(c.day) ? c.day : null, not: Array.isArray(c.not) ? c.not.filter((n) => typeof n === 'string') : [] };
    });
    if (Array.isArray(d.planned)) s.planned = d.planned.filter((p) => p && p.id && typeof p.t === 'string');
    ['raw', 'draft'].forEach((k) => { if (typeof d[k] === 'string') s[k] = d[k]; });
    if (typeof d.first === 'string') s.first = d.first;
    s.heavy = d.heavy === true;
    if ([1, 2, 3, 4].includes(d.level) && C.isISO(d.levelDay)) { s.level = d.level; s.levelDay = d.levelDay; }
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
      const w = c.when;
      const p = w ? { title: c.t, time: w.before ? null : w.time, date: w.from, durationMin: c.len }
        : C.parseQuick(c.t, clock(), { weekStart: 1 });
      const own = !!(p.title && p.time && p.date === today() && !p.endDate);
      const length = (own && p.durationMin) || len || c.len || LENGTH;
      const last = loose().filter((ev) => ev.time).pop();
      const items = store.all();
      let at = last ? C.findSlot(items, today(), length, Math.max(minute(), start(last) + C.durationOf(last)), 1440) : null;
      if (at == null) at = C.findSlot(items, today(), length, minute(), 1440);
      const time = own ? p.time : at == null ? null : C.minToTime(at);
      const ev = store.add({ title: own ? p.title : c.t, date: today(), time, durationMin: length, type: 'task' });
      back.push(() => store.remove(ev.id));
      state.cards = state.cards.filter((x) => x.id !== c.id);
      state.planned.push({ id: ev.id, t: c.t, title: ev.title, time, own, when: w, len: c.len });
      return ev;
    }
    const level = () => (state.levelDay === today() ? state.level : null);
    // where a card could go. A day picked by hand beats the "when", and may be past it
    function offerFor(c) {
      const w = c.when || Plan.whenFor('any', clock());
      const when = c.day && c.day >= today() ? { ...w, from: c.day, to: c.day, time: w.time && (!w.before || w.to === c.day) ? w.time : null } : w;
      return { ...Plan.suggest(store.all(), { title: c.t, when, len: c.len || LENGTH }, { level: level(), now: clock(), not: c.not }), late: !!(c.day && w.to && c.day > w.to) };
    }
    // a card becomes an event at a time that's been agreed to, so nothing here shifts it later
    function settle(back, c, at) {
      const ev = store.add({ title: c.t, date: at.date, time: at.time, durationMin: c.len || LENGTH, type: 'task' });
      back.push(() => store.remove(ev.id));
      state.cards = state.cards.filter((x) => x.id !== c.id);
      state.planned.push({ id: ev.id, t: c.t, title: ev.title, time: at.time, own: true, when: c.when, len: c.len });
    }
    const patch = (id, fn) => (card(id) ? change(() => { if (card(id)) fn(card(id)); }) : null);
    // an event goes back to being a card
    function unplan(back, id) {
      const ev = store.get(id);
      const p = entry(id);
      if (!ev || !p) return null;
      store.remove(id);
      back.push(() => store.restore(id));
      state.planned = state.planned.filter((x) => x.id !== id);
      if (state.first === id) state.first = null;
      return { id: C.newId(), t: ev.title === p.title ? p.t : ev.title, bin: 'pile', when: p.when || null, len: p.len || null, day: null, not: [] };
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
          // "clean the car, before NYE" is one job, and "before NYE: clean, pack" or "all before
          // NYE" is about every job here
          let lead = null;
          const mine = [];
          thoughts.forEach((t) => {
            if (isFeeling(t)) { state.cards.push({ id: C.newId(), t, bin: 'feel' }); return; }
            const r = Plan.readWhen(t, clock());
            const all = /^(?:it'?s\s+)?(?:all|everything|all\s+(?:of\s+)?(?:it|this|that|them))$/i.test(r.title);
            if (r.when && (!r.title || all)) {
              if (!mine.length) lead = r.when;
              (all ? mine : mine.slice(-1)).forEach((c) => { c.when = c.when || r.when; });
              return;
            }
            const c = { id: C.newId(), t: r.title, bin: 'pile', when: r.when || lead, len: r.len, day: null, not: [] };
            mine.push(c);
            state.cards.push(c);
          });
          state.raw += (state.raw ? '\n\n' : '') + text.trim();
          if (isHeavy(text)) state.heavy = true;
          state.planned = state.planned.filter((p) => { const ev = store.get(p.id); return !ev || ev.date >= today(); });
          state.draft = '';
        });
      },
      rename(id, t) {
        const text = t.trim().slice(0, 200);
        if (!text || !card(id) || card(id).t === text) return;
        change(() => {
          const c = card(id);
          if (!c) return;
          const r = Plan.readWhen(text, clock());
          c.t = r.when && r.title ? r.title : text;
          if (r.when && r.title) Object.assign(c, { when: r.when, day: null, not: [] });
          if (r.len) c.len = r.len;
        });
      },
      level,
      setLevel(n) { change(() => { state.level = n; state.levelDay = n ? today() : null; }); },
      setWhen(id, answer) { patch(id, (c) => Object.assign(c, { when: answer ? Plan.whenFor(answer, clock()) : null, day: null, not: [] })); },
      setLen(id, len) { patch(id, (c) => Object.assign(c, { len, not: [] })); },
      setDay(id, day) { patch(id, (c) => Object.assign(c, { day, not: [] })); },
      offer(id) { return card(id) ? offerFor(card(id)) : null; },
      // turn that time down, and look for the next
      another(id, at) { patch(id, (c) => { c.not = [...c.not, `${at.date} ${at.time}`].slice(-12); }); },
      place(id, at) { return card(id) ? change((back) => { if (card(id)) settle(back, card(id), at); }) : null; },
      // everything still in the pile, the soonest due first
      placeAll() {
        const due = (c) => (c.when && c.when.to) || '9999';
        const list = state.cards.filter((c) => c.bin === 'pile').sort((a, b) => (due(a) < due(b) ? -1 : due(a) > due(b) ? 1 : 0));
        return list.length ? change((back) => { list.forEach((c) => { if (card(c.id)) settle(back, card(c.id), offerFor(card(c.id))); }); }) : null;
      },
      // cards given a day after today
      coming() {
        return state.planned.map((p) => store.get(p.id)).filter((ev) => ev && ev.status !== 'done' && ev.date > today())
          .sort((a, b) => (`${a.date} ${a.time || ''}` < `${b.date} ${b.time || ''}` ? -1 : 1));
      },
      // seven days around one, and how many things are on each
      week(day) {
        const from = C.daysBetween(today(), day) < 7 ? today() : C.addDays(day, -3);
        return Array.from({ length: 7 }, (x, i) => {
          const iso = C.addDays(from, i);
          return { iso, n: C.occurrences(store.all(), iso, iso).filter((o) => o.item.status !== 'done').length };
        });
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
    const COLOURS = ['#ffd166', '#2ee6c8', '#ff9b3d', '#ff8fc0', '#7cf29a', '#6fd3ff', '#b18cff'];
    const colour = (id) => COLOURS[[...id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 9973, 7) % COLOURS.length];
    const paint = (id) => `style="--bright:${colour(id)}"`;
    const chip = (attrs, label) => `<button class="dump-chip" type="button" ${attrs}>${label}</button>`;
    let offer = null; // the time on show for the big card
    // one question at a time: when, then how long, then a day and time that suits
    function ask(c) {
      if (!dump.level()) return '';
      const said = `${c.when ? chip('data-ask="when" aria-label="Change when: ' + esc(c.when.label) + '"', `📅 ${esc(c.when.label)}`) : ''}${c.when && c.len ? chip('data-ask="len" aria-label="Change how long"', `⏱️ ${C.fmtDuration(c.len)}`) : ''}`;
      const row = said ? `<div class="dump-said">${said}</div>` : '';
      if (!c.when) {
        return `<div class="dump-ask"><h4>When does it need doing?</h4><div class="dump-chips">${[['today', 'Today'], ['days', 'Next few days'], ['week', 'Within a week'], ['any', 'No rush']].map(([k, l]) => chip(`data-when="${k}"`, l)).join('')}</div><label class="dump-date">Or by a date <input type="date" id="dump-date" min="${C.toISO(new Date())}"></label></div>`;
      }
      if (!c.len) {
        return `<div class="dump-ask">${row}<h4>How long might it take?</h4><div class="dump-chips">${[[15, '15 min'], [30, '30 min'], [60, '1 hour'], [120, '2 hours'], [30, 'No idea']].map(([k, l]) => chip(`data-mins="${k}"`, l)).join('')}</div></div>`;
      }
      const lv = Plan.levelOf(dump.level());
      const today = C.toISO(new Date());
      offer = { id: c.id, ...dump.offer(c.id) };
      const week = dump.week(offer.date);
      const on = (week.find((d) => d.iso === offer.date) || { n: 0 }).n;
      const name = Plan.dayName(offer.date, today);
      const why = [offer.late ? `That’s later than you said (${esc(c.when.label)}).` : '',
        offer.fixed ? (offer.tight ? 'Something else is on then.' : 'That’s the time you said.')
          : offer.tight && !offer.late ? 'It’s a squeeze. This is the best gap left.'
            : `${on ? `${on} other ${on === 1 ? 'thing' : 'things'} on that day.` : 'Nothing else on that day.'}${lv.rest && offer.time && !offer.tight ? ' Room to rest around it.' : ''}`].filter(Boolean).join(' ');
      return `<div class="dump-ask">${row}<h4>How about</h4>
        <p class="dump-offer">${esc(name.charAt(0).toUpperCase() + name.slice(1))}<b>${offer.time ? C.fmtTime(C.timeToMin(offer.time)) : 'any time'}</b></p><p>${why}</p>
        <div class="dump-week" role="group" aria-label="Or pick a day">${week.map((d) => `<button type="button" data-day="${d.iso}" aria-pressed="${d.iso === offer.date}" aria-label="${C.fmtDateLong(d.iso)}, ${d.n} on"><small>${C.fmtDateLong(d.iso).slice(0, 3)}</small>${Number(d.iso.slice(8))}<i aria-hidden="true">${'●'.repeat(Math.min(4, d.n)) || '&nbsp;'}</i></button>`).join('')}</div>
        ${c.len > lv.minutes && c.len > 15 && !offer.fixed ? `<p>That’s a lot in one go today. ${chip('data-mins="15"', 'Just start it: 15 min')}</p>` : ''}
        <div class="dump-yes"><button type="button" data-place>Yes, put it there</button>${offer.fixed ? '' : chip('data-another', 'Another time')}</div></div>`;
    }
    function drawLevel() {
      const n = dump.level();
      const lv = n && Plan.levelOf(n);
      $('dump-level').className = lv ? 'is-set' : '';
      $('dump-level').innerHTML = lv
        ? `<span class="dump-face" aria-hidden="true">${lv.face}</span><span><b>${lv.name}</b> ${lv.jobs === 1 ? '1 job' : `Up to ${lv.jobs} jobs`} a day${lv.rest ? ', with rest around them' : ''}.</span><button class="btn" type="button" data-level="0">Change</button>`
        : `<h3>How’s your head?</h3><p>I’ll only plan as much as you can carry today.</p><div class="dump-levels">${Plan.LEVELS.map((l) => `<button type="button" data-level="${l.n}"><span aria-hidden="true">${l.face}</span>${l.name}</button>`).join('')}</div>`;
    }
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
      drawLevel();
      offer = null;
      $('dump-pile').innerHTML = `<h3>${pile.length ? `${pile.length} to sort` : 'All sorted'}</h3>${pile.length
        ? `${pile.length > 1 && dump.level() ? '<button class="btn dump-all" type="button" data-all>Plan them all for me</button>' : ''}${[...(big ? [big] : []), ...pile.filter((c) => c !== big)].map((c) => (c === big
          ? `<div class="dump-card is-lit is-big" data-card="${esc(c.id)}" ${paint(c.id)}><div class="dump-top">${pic(c.t)}<textarea id="dump-edit" rows="1" aria-label="Change the words" maxlength="200" autocomplete="off" enterkeyhint="done">${esc(c.t)}</textarea>${grip(c.t)}</div>${ask(c)}</div>`
          : `<div class="dump-card" data-card="${esc(c.id)}" ${paint(c.id)}>${pic(c.t)}<button class="dump-name" type="button" data-light>${c.when ? `<small>${esc(c.when.label)}</small>` : ''}${esc(c.t)}</button>${grip(c.t)}</div>`)).join('')}`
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
        return `<div class="${cls}" ${mine ? `data-card="${esc(ev.id)}"` : ''} ${loose ? 'data-loose' : ''} style="--bright:${mine ? colour(ev.id) : 'var(--dusk-ink)'};min-height:${56 + Math.min(180, at == null ? 0 : len) * 0.8}px">${pic(ev.title)}${mine
          ? `<button class="dump-name" type="button" data-light aria-pressed="${ev.id === lit}">${name}</button>${at == null ? '' : `<button class="btn" type="button" data-len="${len}" aria-label="${C.fmtDuration(len)} long. Tap to change">${C.fmtDuration(len)}</button>`}${grip(ev.title)}`
          : `<span class="dump-name">${name}</span>`}</div>`;
      }).join('') : '<p class="dump-none">Nothing yet. One thing is enough.</p>'}${today.filter((t) => t.mine).length > (dump.level() ? Plan.levelOf(dump.level()).jobs : 3)
        ? '<p class="dump-soft">That’s plenty for one day. Want to move one to Not today?</p>'
        : today.some((t) => t.mine) ? `<p class="dump-soft">${today.filter((t) => t.loose).length > 1 ? 'Drag to change the order. ' : ''}Tap a card to move it somewhere else.</p>` : ''}`;

      const coming = dump.coming();
      const iso = C.toISO(new Date());
      $('dump-coming').innerHTML = coming.length ? `<h3>Coming up</h3>${coming.map((ev) => `<div class="dump-card" data-card="${esc(ev.id)}" ${paint(ev.id)}>${pic(ev.title)}<span class="dump-name"><small>${esc(Plan.dayName(ev.date, iso).replace(/^t/, 'T'))}${ev.time ? `, ${C.fmtTime(C.timeToMin(ev.time))}` : ''}</small>${esc(ev.title)}</span><button class="btn" type="button" data-to="pile" aria-label="Change ${esc(ev.title)}">Change</button></div>`).join('')}` : '';
      const edit = $('dump-edit');
      if (edit) edit.style.height = `${edit.scrollHeight}px`;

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
      const was = lit;
      busy = true;
      const undo = fn();
      busy = false;
      if (undo) say(message, () => { undo(); lit = was; });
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
    dialog.addEventListener('change', (e) => {
      if (e.target.id === 'dump-date') {
        const day = e.target.value;
        const now = C.toISO(new Date());
        if (!C.isISO(day) || day < now || C.daysBetween(now, day) > 1100) return; // still typing it
        const { card } = e.target.closest('[data-card]').dataset;
        keepEdit();
        dump.setWhen(card, day);
        draw();
        return;
      }
      if (e.target.id !== 'dump-edit') return; keepEdit(); if (pressing) stale = true; else draw(); });
    dialog.addEventListener('keydown', (e) => { if (e.target.id === 'dump-edit' && e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
    dialog.addEventListener('input', (e) => { if (e.target.id === 'dump-edit') { e.target.style.height = 'auto'; e.target.style.height = `${e.target.scrollHeight}px`; } });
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
      // the next question, for anyone using a keyboard
      const next = () => { draw(); if (!e.detail) { const n = dialog.querySelector('.dump-ask button'); if (n) n.focus(); } };
      const answer = (fn) => { keepEdit(); fn(); next(); };
      if (b.dataset.level) { answer(() => dump.setLevel(Number(b.dataset.level) || null)); return; }
      if (b.dataset.when) { answer(() => dump.setWhen(id, b.dataset.when)); return; }
      if (b.dataset.mins) { answer(() => dump.setLen(id, Number(b.dataset.mins))); return; }
      if (b.dataset.day) { answer(() => dump.setDay(id, b.dataset.day)); return; }
      if (b.dataset.ask) { answer(() => (b.dataset.ask === 'when' ? dump.setWhen(id, null) : dump.setLen(id, null))); return; }
      if ('another' in b.dataset && offer) { answer(() => dump.another(id, offer)); return; }
      if ('place' in b.dataset && offer) {
        const at = offer;
        keepEdit();
        act(() => dump.place(id, at), `In for ${Plan.dayName(at.date, C.toISO(new Date()))}${at.time ? `, ${C.fmtTime(C.timeToMin(at.time))}` : ''}.`);
        if (body.scrollTop > $('dump-pile').offsetTop) $('dump-pile').scrollIntoView();
        return;
      }
      if ('all' in b.dataset) { keepEdit(); act(() => dump.placeAll(), 'All planned. Change any you like.'); body.scrollTop = 0; return; }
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
      if (!handle && (e.pointerType !== 'mouse' || e.target.closest('textarea, .dump-ask, [data-len]'))) return;
      drag = { id: el.dataset.card, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, el, ghost: null };
    });
    document.addEventListener('pointermove', (e) => {
      if (!drag || !e.isPrimary) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (!drag.ghost) {
        if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 7) return;
        const input = drag.el.querySelector('#dump-edit');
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
      if (busy || drag || !dialog.open || ['dump-edit', 'dump-date'].includes((document.activeElement || {}).id)) return;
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
