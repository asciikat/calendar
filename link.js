/* The way into Ezycal for a to-do app (Mission Possible Pro). It loads core.js, sync.js
   and this from ../calendar/, so there's one copy of it all. A to-do put in the day
   planner is an ordinary event; the to-do only remembers the event's id. "Done" is read from
   and written to that event, which is what keeps both apps saying the same thing. */
(function () {
  'use strict';
  const C = window.EasyCore;
  const STORE_KEY = 'easycal.simple.v1'; // the events index.html shows
  const LENGTH = 30; // minutes a to-do gets in the planner unless it asks for more or less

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

    // Where a to-do would go. o.day is a date (today if left out or gone by), o.time is "14:00",
    // null for no set time, or left out for the next free time: from now today, from 7am any other
    // day. o.length is in minutes. `clash` names what's already on then
    function place(id, o) {
      const { day, time, length = LENGTH } = o || {};
      const now = today();
      const date = C.isISO(day) && day > now ? day : now;
      if (time === null) return { date, time: null, durationMin: null, clash: [] };
      const others = store.all().filter((it) => it.id !== id);
      let start = C.timeToMin(time);
      let durationMin = length;
      if (start == null) {
        const from = date === now ? Math.max(C.DAY_START, C.minutesOfDay(new Date(clock()))) : C.DAY_START;
        start = C.findSlot(others, date, length, from, 1440);
        if (start == null) { // no gap that long left: take a shorter one
          start = C.nextStart(others, date, null, from);
          durationMin = Math.min(length, C.defaultLength(others, date, start));
        }
      }
      durationMin = Math.min(durationMin, 1440 - start);
      const clash = others.filter((it) => C.isTimed(it) && it.date === date
        && C.timeToMin(it.time) < start + durationMin && C.timeToMin(it.time) + C.durationOf(it) > start);
      return { date, time: C.minToTime(start), durationMin, clash: clash.map((it) => it.title) };
    }

    // what the event is called now, if that's not what this to-do says
    function newName(id, title) {
      const it = get(id);
      return it && it.title !== C.normalizeItem({ title }).title ? it.title : null;
    }

    return {
      get,
      newName,
      // What's on today and not ticked off yet, for a to-do list to show. Things that run over
      // several days (a holiday) aren't something to tick off, so they stay in the calendar.
      dueToday() {
        const iso = today();
        return store.all().filter((it) => it.date === iso && C.isVisible(it) && !C.isMultiDay(it) && !isDone(it)).sort(C.compareItems);
      },
      // Deleted in Ezycal? False for an event this device simply hasn't heard about yet.
      isRemoved(id) {
        const it = id ? store.exportData().items.find((x) => x.id === id) : null;
        return !!it && !C.isVisible(it);
      },
      place(id, o) { store.refresh(); return place(id, o); },
      // "2:15pm", "Tomorrow 7am", "Fri 2 Oct 9am". Null when it isn't planned, it's done, or
      // its day has gone by without it: then it can be planned again
      when(id) {
        const it = get(id);
        if (!it || !it.date || isDone(it) || C.itemEndDate(it) < today()) return null;
        const time = it.time ? C.fmtTime(C.timeToMin(it.time)) : '';
        return it.date === today() && time ? time : [C.fmtDay(it.date, today()), time].filter(Boolean).join(' ');
      },
      // put a to-do in the day planner, where place() says. One that was planned before moves
      // there instead of being added twice. Returns the event's id and how to undo it
      plan(title, id, o) {
        store.refresh();
        const old = get(id);
        const { date, time, durationMin } = place(id, o);
        const fields = { date, endDate: null, time, durationMin, status: 'open' };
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
      // the to-do's words changed, so the event's do too
      rename(id, title) {
        store.refresh();
        if (newName(id, title)) store.update(id, { title });
      },
      // take it out of the planner, unless it's done: that stays, crossed out
      remove(id) {
        store.refresh();
        const it = get(id);
        return !!it && !isDone(it) && store.remove(id);
      },
      restore(id) { return store.restore(id); },
      // the signed-in person's calendar document, so it reaches their other devices without
      // Ezycal being open here. Null when they sign out. setStatus(text, wrong) hears how it's going
      connect(docRef, setStatus) {
        if (disconnect) disconnect();
        disconnect = docRef && window.EasySync ? window.EasySync.connect({ store, docRef, setStatus }) : null;
      },
    };
  }

  // (an older core.js still in the browser's cache: the to-do apps carry on without the planner)
  if (C && C.createStore && C.createStore().refresh) window.EzycalLink = { open };
})();
