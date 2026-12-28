/* Ezycal's planner for the brain dump: reads when something needs doing ("before NYE", "by
   Friday", "this weekend"), and picks a day and time for it that suits how overloaded
   someone is. It only suggests; dump.js does the asking and puts things in the calendar. */
(function (root) {
  'use strict';
  const C = root.EasyCore;

  // How much goes in a day. jobs and minutes: the most to-dos in one day. rest: free minutes
  // either side of each. from/to: the hours used. wait: leave today alone if there's time
  const LEVELS = [
    { n: 1, face: '😌', name: 'I’m OK', jobs: 5, minutes: 240, rest: 0, from: 540, to: 1140, wait: false },
    { n: 2, face: '😬', name: 'Pretty full', jobs: 3, minutes: 150, rest: 15, from: 540, to: 1080, wait: false },
    { n: 3, face: '😵', name: 'Overloaded', jobs: 2, minutes: 90, rest: 30, from: 600, to: 1020, wait: true },
    { n: 4, face: '🤯', name: 'Fried', jobs: 1, minutes: 60, rest: 60, from: 660, to: 960, wait: true },
  ];
  const levelOf = (n) => LEVELS.find((l) => l.n === n) || LEVELS[1];
  const PARTS = { morning: [480, 720], afternoon: [720, 1020], evening: [1020, 1260] };

  // ── reading when ─────────────────────────────────────────────────────────
  const DAYS = [
    [/\b(?:nye|new\s+year'?s?'?\s+eve)\b/i, 12, 31], [/\b(?:nyd|new\s+year'?s?'?\s+day|(?:the\s+)?new\s+years?'?s?)\b/i, 1, 1],
    [/\b(?:christmas|xmas)\s+eve\b/i, 12, 24], [/\bboxing\s+day\b/i, 12, 26], [/\b(?:christmas|xmas)(?:\s+day)?\b/i, 12, 25],
    [/\bvalentine'?s?(?:\s+day)?\b/i, 2, 14], [/\bhalloween\b/i, 10, 31],
  ];
  const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec';
  const WEEKDAYS = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|weds?|thu(?:rs?)?|fri|sat|sun';
  const DATEISH = `(?=(?:the\\s+)?(?:next\\b|this\\b|today\\b|tonight\\b|tomorrow\\b|tmrw\\b|tmr\\b|tomoz\\b|day after\\b|weekend\\b|end of\\b|noon\\b|midday\\b|\\d|(?:${WEEKDAYS}|${MONTHS})\\b))`;
  const KEYWORD = new RegExp(`\\b(before|by|due(?:\\s+(?:by|on|before))?|until|till|no\\s+later\\s+than)\\s+${DATEISH}`, 'i');
  const plain = (s) => String(s || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // The words without the "when", and the when: { from, to, time, before, part, label }.
  // `to` is the last day it can be done (null: no rush). `time` is an exact start, or with
  // `before` the time to be finished by. `when` is null if nothing was said
  function readWhen(text, nowMs) {
    const now = new Date(nowMs);
    const today = C.toISO(now);
    const original = plain(text);
    const sunday = C.addDays(C.startOfWeek(today, 1), 6);
    let s = original.replace(/\b(?:(?:it\s+|it'?ll\s+|will\s+)?takes?(?:\s+about)?|about|around|roughly)\s+(?=(?:\d+(?:\.\d+)?\s*(?:h|hrs?|hours?|m|mins?|minutes?)|an?\s+hour|half\s+an\s+hour)\b)/i, 'for ');
    let from = null;
    let to = null;
    let said = false; // a "when" was found by the rules here, before the ordinary date reader
    let part = null;
    let loose = '';
    const cut = (re, fn) => {
      const m = re.exec(s);
      if (!m) return false;
      s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`;
      fn(m);
      return true;
    };
    // "before NYE", "party on boxing day", "ring mum xmas day", but not "write xmas cards"
    let named = '';
    DAYS.some(([re, month, day]) => {
      const m = new RegExp(`(\\b(?:before|by|on|for|until|till|this|due)\\s+(?:the\\s+)?)?${re.source}(\\s*[.!?]?$)?`, 'i').exec(s);
      if (!m || (!m[1] && m[2] == null)) return false;
      const y = Number(today.slice(0, 4));
      const iso = `${y}-${C.pad2(month)}-${C.pad2(day)}`;
      named = re.exec(m[0])[0];
      s = s.replace(re, `${day}/${month}/${iso < today ? y + 1 : y}`);
      return true;
    });
    // "by the 5th": the next one there is
    s = s.replace(/\b(before|by|on|until|till|due)\s+the\s+(\d{1,2})(?:st|nd|rd|th)\b(?!\s+(?:of|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/i, (m, w, n) => {
      for (let d = today, i = 0; i < 62; i += 1, d = C.addDays(d, 1)) {
        if (Number(d.slice(8)) === Number(n)) return `${w} ${Number(n)}/${Number(d.slice(5, 7))}/${d.slice(0, 4)}`;
      }
      return m;
    });
    // "friday week": the one after this one
    let week = false;
    s = s.replace(new RegExp(`\\b(${WEEKDAYS})\\s+week\\b`, 'i'), (m, d) => { week = true; return d; });
    // "tomorrow arvo", "in the morning", "friday night"
    s = s.replace(new RegExp(`\\b(in\\s+the|this|tomorrow|tmrw|tmr|tomoz|today|${WEEKDAYS})\\s+(morning|arvo|afternoon|evening|night)\\b`, 'i'), (m, day, p) => {
      part = /morn/i.test(p) ? 'morning' : /arvo|after/i.test(p) ? 'afternoon' : 'evening';
      if (/^in/i.test(day)) { said = true; loose = m; return ''; }
      return /^this$/i.test(day) ? 'today' : day;
    });
    if (/\btonight\b/i.test(s)) { part = 'evening'; s = s.replace(/\btonight\b/i, 'today'); }

    const month = C.endOfMonth(today);
    const vague = [
      [/\b(?:asap|a\.s\.a\.p\.?|urgent(?:ly)?|(?:right|straight)\s+away)\b/i, () => { to = today; }],
      [/\b(?:no\s+rush|whenever|some\s?day|eventually|at\s+some\s+point)\b/i, () => { to = null; }],
      [/\b(?:in\s+(?:a|the\s+next)|within\s+a|over\s+the\s+next|the\s+next)\s+(?:few|couple(?:\s+of)?)\s+days\b|\b(?:really\s+|pretty\s+)?soon\b/i, () => { to = C.addDays(today, 3); }],
      [/\b(?:in\s+(?:a|the\s+next)|over\s+the\s+next|the\s+next)\s+(?:few|couple(?:\s+of)?)\s+weeks\b/i, () => { to = C.addDays(today, 21); }],
      [/\b(?:(?:by|before)\s+)?(?:the\s+)?end\s+of\s+(?:the|this)\s+week\b|\b(?:later\s+|some\s?time\s+)?this\s+week\b/i, () => { to = sunday; }],
      [/\b(?:(?:by|before)\s+)?(?:the\s+)?end\s+of\s+(?:the|this)\s+month\b|\b(?:later\s+|some\s?time\s+)?this\s+month\b/i, () => { to = month; }],
      [/\bbefore\s+next\s+month\b/i, () => { to = month; }],
      [/\bnext\s+month\b/i, () => { from = C.addDays(month, 1); to = C.endOfMonth(from); }],
      [/\b(before|by)\s+(?:the\s+|this\s+)?weekend\b/i, () => { to = C.addDays(sunday, -2); }],
      [/\b(before|by)\s+next\s+week\b/i, () => { to = sunday; }],
      [/\b(?:some\s?time\s+)?next\s+week\b(?<!(?:day|mon|tue|wed|thu|fri|sat|sun)\s+next\s+week)/i, () => { from = C.addDays(sunday, 1); to = C.addDays(sunday, 7); }],
      [/\b(?:(?:on|at|over)\s+)?(?:the\s+|this\s+)?(?<!next\s)weekend\b/i, () => { from = C.addDays(sunday, -1); to = sunday; }],
    ];
    vague.some(([re, fn]) => cut(re, (m) => { said = true; loose = loose || m[0].trim(); fn(); }));

    let word = '';
    let time = null;
    let before = false;
    const bare = s.replace(KEYWORD, (m, w) => { word = w.toLowerCase(); return ''; });
    const p = C.parseQuick(bare, nowMs, { weekStart: 1 });
    let label = loose;
    if (p.date && !said) {
      said = true;
      from = p.date;
      to = p.endDate || p.date;
      time = p.time;
      // "monday 9am" said on Monday afternoon is next Monday's
      const gone = time && from === today && C.timeToMin(time) <= C.minutesOfDay(now) && new RegExp(`\\b(${WEEKDAYS})\\b`, 'i').test(bare);
      if (week || gone) { from = C.addDays(from, 7); to = C.addDays(to, 7); }
      const strict = /before/.test(word);
      if (word) {
        from = null;
        before = !!time;
        if (strict && !time) to = C.addDays(to, -1);
      }
      label = '';
    } else if (p.time && said) {
      time = p.time;
      before = !!word;
    }
    if (!said) return { title: p.durationMin ? p.title || original : original, when: null, len: p.durationMin || null };

    from = !from || from < today ? today : from;
    if (to && to < from) to = from;
    // tidy what the "when" leaves behind: "rent is", "clean the car by"
    const title = plain(p.title).replace(/(?:^|\s+)(?:is|are|it's|its|due|before|by|on|in|at|the|needs? doing)$/i, '').trim();
    return {
      title: cap(title),
      when: { from, to, time, before, part, label: label ? cap(label) : describe({ from, to, time, before, word, named, part, today }) },
      len: p.durationMin || null,
    };
  }
  // "today", "Friday", "Fri 15 Jan"
  function dayName(iso, today) {
    const days = C.daysBetween(today, iso);
    if (days === 0) return 'today';
    if (days === 1) return 'tomorrow';
    return days > 0 && days < 7 ? C.fmtDateLong(iso).split(' ')[0] : C.fmtDay(iso, today).replace(days < 300 ? / \d{4}$/ : /$^/, '');
  }
  // the person's own name for the day if it had one, else the date in words
  function describe({ from, to, time, before, word, named, part, today }) {
    const lead = /before/.test(word) ? 'Before' : word ? 'By' : '';
    const day = named || dayName(/before/.test(word) && !time ? C.addDays(to, 1) : to, today);
    const at = time ? `${before ? ' ' : ', '}${C.fmtTime(C.timeToMin(time))}` : '';
    if (!lead && from !== to) return cap(`${dayName(from, today)} to ${dayName(to, today)}`);
    if (part === 'evening' && to === today) return 'Tonight';
    return cap(`${lead ? `${lead} ` : ''}${day}${part && !time ? ` ${part}` : ''}${at}`);
  }
  // the answers to "when does it need doing?"
  function whenFor(answer, nowMs) {
    const today = C.toISO(new Date(nowMs));
    const w = (to, label) => ({ from: today, to, time: null, before: false, part: null, label });
    if (answer === 'today') return w(today, 'Today');
    if (answer === 'days') return w(C.addDays(today, 3), 'Next few days');
    if (answer === 'week') return w(C.addDays(today, 7), 'Within a week');
    if (C.isISO(answer)) return w(answer < today ? today : answer, `By ${dayName(answer < today ? today : answer, today)}`);
    return w(null, 'No rush');
  }

  // ── picking a time ───────────────────────────────────────────────────────
  // places that only answer in office hours; ringing family isn't one
  const OFFICE = /\b(doctors?|dr|gp|dentist|bank|centrelink|council|insurance|landlord|chemist|pharmacy|post office|real estate|school|clinic|vet|rang|ring|call|phone)\b/i;
  const PEOPLE = /\b(mum|mom|mam|dad|nan|nana|gran|grandma|pop|sister|brother|friend|mate|son|daughter)\b/i;
  const OFFICE_ONLY = /\b(doctors?|dr|gp|dentist|bank|centrelink|council|insurance|landlord|clinic)\b/i;
  const inOffice = (t) => OFFICE.test(t) && (OFFICE_ONLY.test(t) || !PEOPLE.test(t));
  const openDay = (iso) => ![0, 6].includes(C.fromISO(iso).getDay()) && !/-(12-25|12-26|01-01)$/.test(iso);

  // where a job could go: { date, time, tight }. tight means there was no room for it at this
  // level before it's due, so it's gone in the best gap there is. time null: no gap at all.
  // `not` lists times already turned down, as "2026-12-29 10:00"
  function suggest(events, job, { level, now, not = [] }) {
    const lv = levelOf(level);
    const today = C.toISO(new Date(now));
    const minute = Math.floor(C.minutesOfDay(new Date(now)));
    const len = Math.max(5, job.len || 30);
    const w = job.when || {};
    const from = w.from && w.from > today ? w.from : today;
    const to = w.to ? (w.to < from ? from : w.to) : C.addDays(from, 20);
    const live = events.filter((ev) => ev.status !== 'done');
    if (w.time && !w.before) {
      const at = C.timeToMin(w.time);
      const clash = C.busyBlocks(live, from).some(([a, b]) => a < at + len && b > at);
      return { date: from, time: w.time, tight: clash, fixed: true };
    }
    const days = [];
    for (let d = from; d <= to && days.length < 42; d = C.addDays(d, 1)) days.push(d);
    const office = inOffice(job.title) && days.some((d) => openDay(d) && (d !== today || minute + len < 1020));
    const load = new Map(days.map((d) => {
      const on = live.filter((ev) => ev.date === d && !ev.endDate);
      const jobs = on.filter((ev) => ev.type === 'task');
      const mins = (l) => l.filter((ev) => ev.time).reduce((n, ev) => n + C.durationOf(ev), 0);
      return [d, { jobs: jobs.length, minutes: jobs.reduce((n, ev) => n + (ev.time ? C.durationOf(ev) : 30), 0), booked: mins(on) - mins(jobs) }];
    }));
    // a day with a lot booked already has room for one job fewer
    const room = (d) => {
      const l = load.get(d);
      const most = lv.jobs - (l.booked >= 300 ? 1 : 0);
      return l.jobs < most && (l.jobs === 0 || l.minutes + len <= lv.minutes);
    };
    const refused = not.map((n) => n.split(' '));
    const slot = (d, [a, b], rest, sameDay) => {
      const turned = refused.filter(([day]) => day === d).map(([, t]) => C.timeToMin(t));
      if (turned.length && !sameDay) return null;
      let start = a;
      let end = b;
      if (d === today) start = Math.max(start, minute + 10);
      if (w.before && w.time && d === to) end = Math.min(end, C.timeToMin(w.time));
      if (start >= end) return null;
      for (const [s, e] of C.freeGaps(live, d, start, end)) {
        const last = (e < end ? e - rest : e) - len;
        for (let at = Math.ceil((s > start ? s + rest : s) / 15) * 15; at <= last; at += 15) {
          if (turned.every((t) => Math.abs(t - at) >= 90)) return C.minToTime(at);
        }
      }
      return null;
    };
    const look = (list, hours, rest, tight) => {
      for (const sameDay of refused.length ? [false, true] : [false]) {
        for (const d of list) {
          const time = slot(d, hours, rest, sameDay);
          if (time) return { date: d, time, tight };
        }
      }
      return null;
    };
    const fit = (h) => (office ? [Math.max(540, h[0]), Math.min(1020, h[1])] : h);
    const usual = fit(PARTS[w.part] || [lv.from, lv.to]);
    const wide = fit(PARTS[w.part] || [480, 1260]);
    const good = days.filter((d) => !office || openDay(d));
    const later = lv.wait && to > today ? good.filter((d) => d !== today) : good;
    const quiet = [...good].sort((x, y) => load.get(x).jobs - load.get(y).jobs || (x < y ? -1 : 1));
    return look(later.filter(room), usual, lv.rest, false)
      || look(good.filter(room), wide, lv.rest, false)
      || look(quiet, wide, 0, true)
      || look(days, [480, 1320], 0, true)
      || { date: w.to ? to : from, time: null, tight: true };
  }

  root.EasyPlan = { LEVELS, levelOf, dayName, readWhen, whenFor, suggest };
})(typeof window === 'undefined' ? globalThis : window);
