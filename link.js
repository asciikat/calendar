/* The way into Ezycal for the to-do apps (Mission Possible Pro and Plus). They load core.js,
   sync.js and this from ../calendar/, so there's one copy of it all. A to-do put in the day
   planner is an ordinary event; the to-do only remembers the event's id. "Done" is read from
   and written to that event, which is what keeps both apps saying the same thing. */
(function () {
  'use strict';
  const C = window.EasyCore;
  const STORE_KEY = 'easycal.simple.v1'; // the events index.html shows
  const LENGTH = 30; // minutes a to-do gets in the planner, less only if the day has no gap that long

  // opts.onChange runs when events changed anywhere but here: in Ezycal, or on another device
  function open(opts) {
    const o = opts || {};
    const clock = o.now || (() => Date.now());
    let store = null;
    try { store = C.createStore({ storage: o.storage || window.localStorage, key: STORE_KEY, now: clock }); } catch (e) { return null; }
    let disconnect = null;
    const today = () => C.toISO(new Date(clock()));
    const isDone = (it) => it.status === 'done';

    store.subscribe((change) => {
      if (o.onChange && (change.type === 'reload' || change.type === 'import')) o.onChange();
    });
    window.addEventListener('storage', (e) => { if (e.key === STORE_KEY) store.refresh(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) store.refresh(); });

    // the event behind a to-do, or null once it's been deleted
    function get(id) {
      const it = id ? store.get(id) : null;
      return it && C.isVisible(it) ? it : null;
    }

    return {
      get,
      // "2:15pm", "Tomorrow 7am", "Fri 2 Oct 9am". Null when it isn't planned, it's done, or
      // its day has gone by without it: then it can be planned again
      when(id) {
        const it = get(id);
        if (!it || !it.date || isDone(it) || C.itemEndDate(it) < today()) return null;
        const time = it.time ? C.fmtTime(C.timeToMin(it.time)) : '';
        return it.date === today() && time ? time : [C.fmtDay(it.date, today()), time].filter(Boolean).join(' ');
      },
      // put a to-do in the day planner at the next free half hour: from now today, from 7am any other
      // day. One that was planned before moves there instead of being added twice. Returns the
      // event's id and how to undo it
      plan(title, id, day) {
        store.refresh();
        const now = new Date(clock());
        const date = day && day > today() ? day : today();
        const old = get(id);
        const others = store.all().filter((it) => !old || it.id !== old.id);
        const from = date === today() ? Math.max(C.DAY_START, C.minutesOfDay(now)) : C.DAY_START;
        const slot = C.findSlot(others, date, LENGTH, from, 1440);
        const start = slot != null ? slot : C.nextStart(others, date, null, from); // the day's nearly full
        const fields = {
          date, endDate: null, time: C.minToTime(start), status: 'open',
          durationMin: Math.min(LENGTH, C.defaultLength(others, date, start)),
        };
        if (old) {
          store.update(old.id, fields);
          const back = Object.fromEntries(Object.keys(fields).map((k) => [k, old[k]]));
          return { id: old.id, undo: () => store.update(old.id, back) };
        }
        const added = store.add({ title, type: 'task', ...fields });
        return { id: added.id, undo: () => store.remove(added.id) };
      },
      isDone(id) {
        const it = get(id);
        return !!it && isDone(it);
      },
      setDone(id, done) {
        store.refresh();
        const it = get(id);
        if (it && isDone(it) !== done) store.update(id, { status: done ? 'done' : 'open' });
      },
      // take it out of the planner, unless it's done: that stays, crossed out
      remove(id) {
        store.refresh();
        const it = get(id);
        return !!it && !isDone(it) && store.remove(id);
      },
      restore(id) { return store.restore(id); },
      // the signed-in person's calendar document, so it reaches their other devices without
      // Ezycal being open here. Null when they sign out
      connect(docRef) {
        if (disconnect) disconnect();
        disconnect = docRef && window.EasySync ? window.EasySync.connect({ store, docRef }) : null;
      },
    };
  }

  // (an older core.js still in the browser's cache: the to-do apps carry on without the planner)
  if (C && C.createStore && C.createStore().refresh) window.EzycalLink = { open };
})();
