/* Tests for core.js. "Now" is pinned to Thursday 1 October 2026, 10:00 local. */
const C = window.EasyCore;
const NOW = new Date(2026, 9, 1, 10, 0).getTime();
const at = (h, m = 0, day = 1) => new Date(2026, 9, day, h, m).getTime();
const P = (text, nowMs = NOW) => C.parseQuick(text, nowMs, { weekStart: 1 });
const pick = (o, keys) => keys.reduce((acc, k) => { acc[k] = o[k]; return acc; }, {});
const PK = ['title', 'date', 'endDate', 'time', 'durationMin', 'travelMin', 'type'];
const item = (f) => C.normalizeItem({ id: f.id || f.title, createdAt: 1, updatedAt: 1, ...f });

function fakeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    _map: m,
  };
}

// ── dates ──
test('toISO / fromISO round trip', () => {
  eq(C.toISO(new Date(2026, 9, 1)), '2026-10-01');
  eq(C.toISO(C.fromISO('2024-02-29')), '2024-02-29');
});
test('isISO rejects impossible dates', () => {
  ok(C.isISO('2026-10-01'));
  ok(!C.isISO('2026-02-30'));
  ok(!C.isISO('2026-1-01'));
  ok(!C.isISO(null));
});
test('addDays crosses months, years and DST', () => {
  eq(C.addDays('2026-10-31', 1), '2026-11-01');
  eq(C.addDays('2026-12-31', 1), '2027-01-01');
  eq(C.addDays('2026-03-28', 2), '2026-03-30'); // UK clocks go forward 29 Mar 2026
  eq(C.addDays('2026-10-24', 3), '2026-10-27'); // and back 25 Oct 2026
  eq(C.addDays('2026-03-01', -1), '2026-02-28');
});
test('daysBetween is DST-safe', () => {
  eq(C.daysBetween('2026-03-28', '2026-03-30'), 2);
  eq(C.daysBetween('2026-10-01', '2026-09-30'), -1);
});
test('startOfWeek honours Monday or Sunday starts', () => {
  eq(C.startOfWeek('2026-10-01', 1), '2026-09-28');
  eq(C.startOfWeek('2026-10-01', 0), '2026-09-27');
  eq(C.startOfWeek('2026-09-28', 1), '2026-09-28');
  eq(C.startOfWeek('2026-10-04', 1), '2026-09-28'); // Sunday belongs to the Monday week
});
test('addMonths clamps to the end of short months', () => {
  eq(C.addMonths('2026-01-31', 1), '2026-02-28');
  eq(C.addMonths('2026-12-15', 1), '2027-01-15');
  eq(C.addMonths('2026-01-15', -1), '2025-12-15');
  eq(C.addMonths('2026-10-01', 12), '2027-10-01');
});
test('time helpers', () => {
  eq(C.timeToMin('15:30'), 930);
  eq(C.minToTime(930), '15:30');
  eq(C.minToTime(1440 + 15), '00:15');
  eq(C.minToTime(-15), '23:45');
});

// ── formatting ──
test('fmtTime 12h and 24h', () => {
  eq(C.fmtTime(900), '3pm');
  eq(C.fmtTime(930), '3:30pm');
  eq(C.fmtTime(0), '12am');
  eq(C.fmtTime(720), '12pm');
  eq(C.fmtTime(930, true), '15:30');
});
test('fmtDuration', () => {
  eq(C.fmtDuration(40), '40 min');
  eq(C.fmtDuration(60), '1 h');
  eq(C.fmtDuration(130), '2 h 10 min');
});
test('fmtDay relative labels', () => {
  eq(C.fmtDay('2026-10-01', '2026-10-01'), 'Today');
  eq(C.fmtDay('2026-10-02', '2026-10-01'), 'Tomorrow');
  eq(C.fmtDay('2026-09-30', '2026-10-01'), 'Yesterday');
  eq(C.fmtDay('2026-10-05', '2026-10-01'), 'Mon 5 Oct');
  eq(C.fmtDay('2027-01-05', '2026-10-01'), 'Tue 5 Jan 2027');
});

// ── parser ──
test('parse: dentist 3pm tomorrow', () => {
  eq(pick(P('dentist 3pm tomorrow'), PK), {
    title: 'Dentist', date: '2026-10-02', endDate: null, time: '15:00', durationMin: null, travelMin: null, type: 'health',
  });
});
test('parse: gym 6-7pm is today with a length', () => {
  eq(pick(P('gym 6-7pm'), PK), {
    title: 'Gym', date: '2026-10-01', endDate: null, time: '18:00', durationMin: 60, travelMin: null, type: 'personal',
  });
});
test('parse: no date means an open task', () => {
  eq(pick(P('call mum'), PK), {
    title: 'Call mum', date: null, endDate: null, time: null, durationMin: null, travelMin: null, type: 'task',
  });
});
test('parse: lunch with Sam at 1pm on friday', () => {
  const r = P('lunch with Sam at 1pm on friday');
  eq([r.title, r.date, r.time], ['Lunch with Sam', '2026-10-02', '13:00']);
});
test('parse: holiday 12-19 oct is multi-day adventure', () => {
  const r = P('holiday 12-19 oct');
  eq([r.title, r.date, r.endDate, r.type], ['Holiday', '2026-10-12', '2026-10-19', 'adventure']);
});
test('parse: range across months', () => {
  const r = P('trip 28 oct to 3 nov');
  eq([r.title, r.date, r.endDate], ['Trip', '2026-10-28', '2026-11-03']);
});
test('parse: a time that has passed today means tomorrow', () => {
  const r = P('meeting 9am');
  eq([r.date, r.time, r.assumedTomorrow, r.type], ['2026-10-02', '09:00', true, 'appointment']);
});
test('parse: a time still to come is today', () => {
  const r = P('meeting 11am');
  eq([r.date, r.assumedTomorrow], ['2026-10-01', false]);
});
test('parse: 24h time with a duration', () => {
  const r = P('standup 14:30 for 15m');
  eq([r.title, r.time, r.durationMin], ['Standup', '14:30', 15]);
});
test('parse: durations in words and hours', () => {
  eq(P('read for an hour').durationMin, 60);
  eq(P('read for half an hour').durationMin, 30);
  eq(P('read for 1.5 hours').durationMin, 90);
  eq(P('read for 1h 30').durationMin, 90);
  eq(P('read for an hour and a half').durationMin, 90);
  eq(P('read for 1.5 hours').title, 'Read');
});
test('parse: UK numeric date with time and travel', () => {
  const r = P('dentist 3/10 2:30pm travel 20');
  eq([r.title, r.date, r.time, r.travelMin], ['Dentist', '2026-10-03', '14:30', 20]);
});
test('parse: travel written the other way round', () => {
  eq(P('vet 4pm 15 min drive').travelMin, 15);
  eq(P('vet 4pm 15 min drive').title, 'Vet');
});
test('parse: sat at the end is Saturday, sun cream is not Sunday', () => {
  eq(P('party sat').date, '2026-10-03');
  const r = P('buy sun cream');
  eq([r.title, r.date], ['Buy sun cream', null]);
  eq(P('sat nav fix').date, null);
});
test('parse: a date that has passed this year rolls to next year', () => {
  eq(P('new year 1 jan').date, '2027-01-01');
  eq(P('bonfire 5th november').date, '2026-11-05');
  eq(P('payday oct 30').date, '2026-10-30');
});
test('parse: the 5th is this month, the 1st is today', () => {
  eq(P('rent the 5th').date, '2026-10-05');
  eq(P('rent the 1st').date, '2026-10-01');
});
test('parse: relative days and weeks', () => {
  eq(P('check in 2 weeks').date, '2026-10-15');
  eq(P('check in 3 days').date, '2026-10-04');
  eq(P('plan next week').date, '2026-10-05');
  eq(P('chill this weekend').date, '2026-10-03');
  eq(P('thing day after tomorrow').date, '2026-10-03');
});
test('parse: weekday today vs next', () => {
  eq(P('gym thursday').date, '2026-10-01');
  eq(P('gym next thursday').date, '2026-10-08');
  eq(P('gym monday').date, '2026-10-05');
  eq(P('gym on mon').date, '2026-10-05');
});
test('parse: 11-1pm starts in the morning', () => {
  const r = P('lunch thing 11-1pm');
  eq([r.time, r.durationMin], ['11:00', 120]);
});
test('parse: 24h ranges', () => {
  const r = P('focus block 15:00-16:30');
  eq([r.title, r.time, r.durationMin], ['Focus block', '15:00', 90]);
});
test('parse: #tags set the type and vanish from the title', () => {
  const r = P('#health yoga');
  eq([r.title, r.type], ['Yoga', 'health']);
  eq(P('stuff #work').title, 'Stuff #work'); // unknown tags stay
});
test('parse: bare "at 3" means 3pm, "at 9" means 9am', () => {
  eq(P('coffee at 3').time, '15:00');
  eq(P('coffee at 9 tomorrow').time, '09:00');
});
test('parse: 7.30pm and at 15.30 and 15.30', () => {
  eq(P('film 7.30pm').time, '19:30');
  eq(P('call at 15.30').time, '15:30');
  eq(P('call 15.30').time, '15:30');
  eq(P('call 15.30').title, 'Call');
});
test('parse: noon', () => {
  eq(P('lunch noon tomorrow').time, '12:00');
  eq(P('lunch noon tomorrow').title, 'Lunch');
});
test('parse: empty and date-only input give no title', () => {
  eq(P('').title, '');
  eq(P('   ').title, '');
  eq(P('tomorrow at 3pm').title, '');
});
test('parse: "at 3 oct" is a date, not a time', () => {
  const r = P('party on 3 oct');
  eq([r.title, r.date, r.time], ['Party', '2026-10-03', null]);
});

// regressions from the review
test('parse: H:MM without am/pm follows the same afternoon rule as "at 3"', () => {
  eq(P('call at 3:30').time, '15:30');
  eq(P('catch the 5:15 train').time, '17:15');
  eq(P('pick up prescription 4:30').time, '16:30');
  eq(P('meet at 2.30').time, '14:30');
  eq(P('dinner at 7:30').time, '19:30');
  const r = P('piano 4:00-5:00');
  eq([r.time, r.durationMin, r.date], ['16:00', 60, '2026-10-01']);
  eq(P('standup 07:30 tomorrow').time, '07:30'); // leading zero is literal
  eq(P('meeting 10:30 tomorrow').time, '10:30'); // 8-11 stay in the morning
});
test('parse: tonight makes an unmarked hour the evening', () => {
  eq(P('dinner at 8 tonight').time, '20:00');
  eq(P('tonight 7:30').time, '19:30');
  eq(P('tonight at 8').time, '20:00');
  eq(P('film this evening at 9').time, '21:00');
  eq(P('film tonight 9pm').time, '21:00');
  eq(P('dinner at 8 tonight').date, '2026-10-01');
});
test('parse: an explicit date beats a weekday next to it', () => {
  let r = P('Fri 9 Oct dentist');
  eq([r.date, r.title], ['2026-10-09', 'Dentist']);
  r = P('sat 10 oct party');
  eq([r.date, r.title], ['2026-10-10', 'Party']);
  r = P('dentist mon 12/10');
  eq([r.date, r.title], ['2026-10-12', 'Dentist']);
  eq(P('tue 13 oct gym').date, '2026-10-13');
  eq(P('gym fri').date, '2026-10-02'); // a lone weekday still works
});
test('parse: next weekend / next fri / friday next week', () => {
  eq(P('next weekend').date, '2026-10-10');
  eq(P('next weekend', at(9, 0, 3)).date, '2026-10-10'); // on Saturday 3 Oct
  eq(P('drinks friday next week').date, '2026-10-09');
  eq(P('drinks friday next week').title, 'Drinks');
  eq(P('fri next week').date, '2026-10-09');
  eq(P('gym next fri').date, '2026-10-09');
  eq(P('gym this fri').date, '2026-10-02');
});
test('parse: a bare number after drive/commute/travel is not minutes mid-sentence', () => {
  let r = P('drive 2 kids to school 8am');
  eq([r.travelMin, r.title], [null, 'Drive 2 kids to school']);
  r = P('commute 2 trains');
  eq([r.travelMin, r.title], [null, 'Commute 2 trains']);
  r = P('travel 3 days');
  eq([r.travelMin, r.title], [null, 'Travel 3 days']);
  eq(P('vet 4pm travel 20').travelMin, 20);
  eq(P('vet travel 20 tomorrow').travelMin, 20);
  eq(P('vet 4pm drive 15 min').travelMin, 15);
});
test('parse: real words at the ends of a title are kept', () => {
  eq(P('check in 3pm').title, 'Check in');
  eq(P('hotel check in').title, 'Hotel check in');
  eq(P('turn heating on').title, 'Turn heating on');
  eq(P('put the washing on').title, 'Put the washing on');
  eq(P('log in').title, 'Log in');
  eq(P('The Crown pub quiz 8pm').title, 'The Crown pub quiz');
  eq(P('next door bins').title, 'Next door bins');
  eq(P('in person meeting fri').title, 'In person meeting');
});
test('parse: minutes after "for N hours" do not swallow a day number', () => {
  let r = P('spa for 2 hours 12 dec');
  eq([r.durationMin, r.date, r.title], [120, '2026-12-12', 'Spa']);
  r = P('gym for 1 hour 3 oct');
  eq([r.durationMin, r.date], [60, '2026-10-03']);
  eq(P('read for 1h 30').durationMin, 90);
  eq(P('read for 2 hours 30 min').durationMin, 150);
});
test('parse: money and versions are not dates, bare H.MM is a time', () => {
  let r = P('pay £10.05 fine');
  eq([r.date, r.time, r.title], [null, null, 'Pay £10.05 fine']);
  r = P('read chapter 2.1');
  eq([r.date, r.title], [null, 'Read chapter 2.1']);
  r = P('meeting 10.30 tomorrow');
  eq([r.time, r.date, r.title], ['10:30', '2026-10-02', 'Meeting']);
  r = P('call 9.45');
  eq([r.time, r.date, r.title], ['09:45', '2026-10-02', 'Call']); // 9:45 has gone today
  eq(P('thing 12.10.2026').date, '2026-10-12');
});
test('parse: sun / sat with an article before are not days', () => {
  eq(P('sit in the sun').date, null);
  eq(P('sit in the sun').title, 'Sit in the sun');
  eq(P('enjoy the sun').title, 'Enjoy the sun');
  eq(P('party sat').date, '2026-10-03');
});
test('parse: month-first ranges and ranges already under way', () => {
  let r = P('oct 12-19');
  eq([r.date, r.endDate, r.title], ['2026-10-12', '2026-10-19', '']);
  const mid = new Date(2026, 9, 8, 14, 20).getTime();
  r = P('trip to rome 7-10 oct', mid);
  eq([r.date, r.endDate], ['2026-10-07', '2026-10-10']);
  r = P('trip 8 oct - 11 oct', mid);
  eq([r.date, r.endDate], ['2026-10-08', '2026-10-11']);
  r = P('conference 5-12 oct', mid);
  eq([r.date, r.endDate], ['2026-10-05', '2026-10-12']);
  r = P('conference 5-6 oct', mid); // wholly in the past: next year
  eq([r.date, r.endDate], ['2027-10-05', '2027-10-06']);
  r = P('break 28 dec to 3 jan');
  eq([r.date, r.endDate], ['2026-12-28', '2027-01-03']);
});
test('a timed item that runs past midnight still counts after midnight', () => {
  const shift = item({ id: 'ns', title: 'Night shift', date: '2026-10-01', time: '22:00', durationMin: 480 });
  const t = new Date(2026, 9, 2, 2, 0).getTime();
  eq(C.rightNow([shift], t).current.id, 'ns');
  eq(C.busyBlocks([shift], '2026-10-02'), [[0, 360]]);
  eq(C.findSlot([shift], '2026-10-02', 60, 120, 1380), 360);
  eq(C.rightNow([shift], new Date(2026, 9, 2, 7, 0).getTime()).current, null);
});

// ── items ──
test('normalizeItem fills defaults and drops junk', () => {
  const it = C.normalizeItem({ id: 7, title: '  hi  ', date: 'nope', time: '25:00', type: 'zzz', status: 'weird' });
  eq([it.id, it.title, it.date, it.time, it.type, it.status, it.deleted], ['7', 'hi', null, null, 'task', 'open', false]);
  eq(C.normalizeItem({ title: 'x', date: '2026-10-01', endDate: '2026-09-01' }).endDate, null);
  eq(C.normalizeItem({ title: 'x', status: 'slipped' }).status, 'open');
});
test('timed vs any-time vs multi-day', () => {
  ok(C.isTimed(item({ title: 'a', date: '2026-10-01', time: '09:00' })));
  ok(!C.isTimed(item({ title: 'b', date: '2026-10-01' })));
  ok(!C.isTimed(item({ title: 'c', date: '2026-10-01', endDate: '2026-10-03', time: '09:00' })));
  ok(C.isMultiDay(item({ title: 'c', date: '2026-10-01', endDate: '2026-10-03' })));
});
test('dueToSlip: timed items slip at their end, any-time items the next day', () => {
  const items = [
    item({ id: 'past', title: 'past', date: '2026-10-01', time: '08:00', durationMin: 60 }),
    item({ id: 'ongoing', title: 'ongoing', date: '2026-10-01', time: '09:30', durationMin: 60 }),
    item({ id: 'anytime', title: 'anytime', date: '2026-10-01' }),
    item({ id: 'yday', title: 'yday', date: '2026-09-30' }),
    item({ id: 'done', title: 'done', date: '2026-09-30', status: 'done' }),
    item({ id: 'task', title: 'task' }),
  ];
  eq(C.dueToSlip(items, NOW).sort(), ['past', 'yday']);
});
test('shiftTime rolls over midnight', () => {
  eq(C.shiftTime(item({ title: 'a', date: '2026-10-01', time: '23:50' }), 15), { date: '2026-10-02', time: '00:05' });
  eq(C.shiftTime(item({ title: 'a', date: '2026-10-01', time: '09:00' }), 15), { date: '2026-10-01', time: '09:15' });
});
test('dropPatch shifts by the days dragged across', () => {
  const trip = item({ title: 'trip', date: '2026-10-01', endDate: '2026-10-03', time: '09:00' });
  // grabbed on its 2nd day (2 Oct), dropped on 5 Oct: the whole trip moves 3 days
  eq(C.dropPatch(trip, '2026-10-02', '2026-10-05'), { date: '2026-10-04', endDate: '2026-10-06' });
  // a multi-day item never picks up a time
  eq(C.dropPatch(trip, '2026-10-01', '2026-10-02', '14:00'), { date: '2026-10-02', endDate: '2026-10-04' });
  const dentist = item({ title: 'dentist', date: '2026-10-01', time: '09:00' });
  eq(C.dropPatch(dentist, '2026-10-01', '2026-10-02'), { date: '2026-10-02', endDate: null });
  eq(C.dropPatch(dentist, '2026-10-01', '2026-10-01', '14:30'), { date: '2026-10-01', endDate: null, time: '14:30' });
  eq(C.dropPatch(dentist, '2026-10-01', '2026-09-30', null), { date: '2026-09-30', endDate: null, time: null });
});
test('dropPatch reopens a slipped item', () => {
  const late = item({ title: 'late', date: '2026-09-30', status: 'slipped' });
  eq(C.dropPatch(late, '2026-09-30', '2026-10-02'), { date: '2026-10-02', endDate: null, status: 'open' });
});
test('moveToDate keeps a multi-day length', () => {
  eq(C.moveToDate(item({ title: 'a', date: '2026-10-01', endDate: '2026-10-03' }), '2026-10-10'), { date: '2026-10-10', endDate: '2026-10-12' });
  eq(C.moveToDate(item({ title: 'b', date: '2026-10-01' }), '2026-10-10'), { date: '2026-10-10', endDate: null });
});
test('occurrences expands multi-day items inside a range and sorts', () => {
  const items = [
    item({ id: 'h', title: 'Holiday', date: '2026-09-29', endDate: '2026-10-03' }),
    item({ id: 'd', title: 'Dentist', date: '2026-10-02', time: '15:00' }),
    item({ id: 'g', title: 'Gym', date: '2026-10-02', time: '07:00' }),
    item({ id: 'x', title: 'Gone', date: '2026-10-02', deleted: true }),
    item({ id: 'z', title: 'Dropped', date: '2026-10-02', status: 'dismissed' }),
  ];
  const occ = C.occurrences(items, '2026-10-01', '2026-10-02');
  eq(occ.map((o) => `${o.iso}:${o.item.id}:${o.dayIndex}/${o.dayCount}`), [
    '2026-10-01:h:3/5', '2026-10-02:h:4/5', '2026-10-02:g:1/1', '2026-10-02:d:1/1',
  ]);
});
test('a saved 2 months view becomes Month', () => {
  eq(C.sanitizeSettings({ view: 'month2' }).view, 'month');
  eq(C.sanitizeSettings({ view: 'month3' }).view, 'month3');
  ok(!C.VIEWS.includes('month2'));
});
test('rangeFor each view', () => {
  eq(C.rangeFor('day', '2026-10-01', 1), { start: '2026-10-01', end: '2026-10-01' });
  eq(C.rangeFor('week', '2026-10-01', 1), { start: '2026-09-28', end: '2026-10-04' });
  eq(C.rangeFor('month', '2026-10-15', 1), { start: '2026-10-01', end: '2026-10-31' });
  eq(C.rangeFor('month3', '2026-11-15', 1), { start: '2026-11-01', end: '2027-01-31' });
  eq(C.rangeFor('month3', '2026-10-15', 1), { start: '2026-10-01', end: '2026-12-31' });
  eq(C.rangeFor('year', '2026-10-15', 1), { start: '2026-01-01', end: '2026-12-31' });
});
test('2-week and 6-month ranges and steps', () => {
  eq(C.rangeFor('week2', '2026-10-01', 1), { start: '2026-09-28', end: '2026-10-11' });
  eq(C.rangeFor('month6', '2026-10-15', 1), { start: '2026-10-01', end: '2027-03-31' });
  eq(C.stepAnchor('week2', '2026-10-01', 1, '2026-10-01', 1), '2026-10-15');
  eq(C.stepAnchor('month6', '2026-10-01', 1, '2026-10-01', 1), '2027-04-01');
  eq(C.stepAnchor('month6', '2027-04-01', -1, '2026-10-01', 1), '2026-10-01');
});
test('stepAnchor moves by a view length and snaps back to today', () => {
  eq(C.stepAnchor('day', '2026-10-01', 1, '2026-10-01', 1), '2026-10-02');
  eq(C.stepAnchor('week', '2026-10-01', 1, '2026-10-01', 1), '2026-10-08');
  eq(C.stepAnchor('month', '2026-10-15', 1, '2026-10-01', 1), '2026-11-01');
  eq(C.stepAnchor('month', '2026-11-01', -1, '2026-10-01', 1), '2026-10-01');
  eq(C.stepAnchor('month3', '2026-10-01', 1, '2026-10-01', 1), '2027-01-01');
  eq(C.stepAnchor('year', '2026-10-01', -1, '2026-10-01', 1), '2025-10-01'); // keeps the month
  eq(C.stepAnchor('year', '2025-10-01', 1, '2026-10-01', 1), '2026-10-01');
});

// ── right now ──
test('rightNow: current, next, any-time and later', () => {
  const items = [
    item({ id: 'cur', title: 'Writing', date: '2026-10-01', time: '09:30', durationMin: 60 }),
    item({ id: 'n1', title: 'Dentist', date: '2026-10-01', time: '15:00' }),
    item({ id: 'n2', title: 'Gym', date: '2026-10-01', time: '18:00' }),
    item({ id: 'any', title: 'Groceries', date: '2026-10-01' }),
    item({ id: 'later', title: 'Tomorrow thing', date: '2026-10-02', time: '09:00' }),
    item({ id: 'done', title: 'Done', date: '2026-10-01', time: '10:00', status: 'done' }),
  ];
  const r = C.rightNow(items, NOW);
  eq(r.current.id, 'cur');
  eq(r.next.id, 'n1');
  eq(r.upcoming.map((x) => x.id), ['n1', 'n2']);
  eq(r.anyTime.map((x) => x.id), ['any']);
  eq(r.later.id, 'later');
});
test('rightNow: nothing on means nulls', () => {
  const r = C.rightNow([], NOW);
  eq([r.current, r.next, r.anyTime.length, r.later], [null, null, 0, null]);
});
test('leaveAtMs subtracts travel', () => {
  const it = item({ title: 'Dentist', date: '2026-10-01', time: '15:00', travelMin: 45 });
  eq(C.leaveAtMs(it), at(14, 15));
  eq(C.leaveAtMs(item({ title: 'x', date: '2026-10-01', time: '15:00' })), null);
});
test('pickCandidates: undated tasks and today any-time only', () => {
  const items = [
    item({ id: 't', title: 'task' }),
    item({ id: 'a', title: 'any', date: '2026-10-01' }),
    item({ id: 'timed', title: 'timed', date: '2026-10-01', time: '15:00' }),
    item({ id: 'tmrw', title: 'tmrw', date: '2026-10-02' }),
    item({ id: 'done', title: 'done', status: 'done' }),
  ];
  eq(C.pickCandidates(items, NOW).map((x) => x.id).sort(), ['a', 't']);
});

// ── free time ──
test('busyBlocks merges overlaps', () => {
  const items = [
    item({ id: 'a', title: 'a', date: '2026-10-01', time: '09:00', durationMin: 60 }),
    item({ id: 'b', title: 'b', date: '2026-10-01', time: '09:30', durationMin: 60 }),
    item({ id: 'c', title: 'c', date: '2026-10-01', time: '12:00', durationMin: 30 }),
  ];
  eq(C.busyBlocks(items, '2026-10-01'), [[540, 630], [720, 750]]);
});
test('busyBlocks counts travel time as busy', () => {
  const items = [item({ id: 'd', title: 'Dentist', date: '2026-10-01', time: '15:00', durationMin: 60, travelMin: 20 })];
  eq(C.busyBlocks(items, '2026-10-01'), [[880, 960]]);
  eq(C.findSlot(items, '2026-10-01', 30, 870, 1000), 960);
});
test('freeGaps and findSlot', () => {
  const items = [
    item({ id: 'a', title: 'a', date: '2026-10-01', time: '10:00', durationMin: 60 }),
    item({ id: 'b', title: 'b', date: '2026-10-01', time: '11:20', durationMin: 40 }),
  ];
  eq(C.freeGaps(items, '2026-10-01', 600, 780), [[660, 680], [720, 780]]);
  eq(C.findSlot(items, '2026-10-01', 30, 600, 780), 720);
  eq(C.findSlot(items, '2026-10-01', 15, 600, 780), 660);
  eq(C.findSlot(items, '2026-10-01', 120, 600, 780), null);
  eq(C.findSlot(items, '2026-10-01', 15, 610, 780), 660);
});
test('freeGaps on an empty day is the whole window', () => {
  eq(C.freeGaps([], '2026-10-01', 605, 1320), [[605, 1320]]);
  eq(C.findSlot([], '2026-10-01', 30, 605, 1320), 615);
});
test('assignLanes stacks overlaps', () => {
  const r = C.assignLanes([{ s: 540, e: 600 }, { s: 570, e: 630 }, { s: 600, e: 660 }, { s: 610, e: 620 }]);
  eq(r.lanes, [0, 1, 0, 2]);
  eq(r.count, 3);
});

// ── store ──
test('store add / update / remove / restore persist', () => {
  const storage = fakeStorage();
  let t = 1000;
  const s = C.createStore({ storage, now: () => t });
  const a = s.add({ title: 'Dentist', date: '2026-10-02', time: '15:00' });
  eq(s.all().length, 1);
  t = 1000; // same clock tick still bumps updatedAt
  const u = s.update(a.id, { title: 'Dentist!' });
  ok(u.updatedAt > a.updatedAt, 'updatedAt strictly increases');
  eq(u.createdAt, a.createdAt);
  s.remove(a.id);
  eq(s.all().length, 0);
  eq(s.get(a.id), null);
  s.restore(a.id);
  eq(s.get(a.id).title, 'Dentist!');
  const again = C.createStore({ storage, now: () => t });
  eq(again.get(a.id).title, 'Dentist!');
});
test('store settings are sanitised and persisted', () => {
  const storage = fakeStorage();
  const s = C.createStore({ storage });
  s.setSettings({ view: 'week', clock24: true, weekStart: 7, focusMin: 'x' });
  const again = C.createStore({ storage }).settings();
  eq([again.view, again.clock24, again.weekStart, again.focusMin], ['week', true, 1, 25]);
});
test('the just-what\'s-on setting is kept, and off by default', () => {
  eq(C.sanitizeSettings({}).justOn, false);
  eq(C.sanitizeSettings({ justOn: true }).justOn, true);
  eq(C.sanitizeSettings({ justOn: 'yes' }).justOn, false);
});
test('store survives corrupt storage and blocked storage', () => {
  const storage = fakeStorage();
  storage.setItem('easycal.v1', '{nope');
  eq(C.createStore({ storage }).all().length, 0);
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const s = C.createStore({ storage: blocked });
  s.add({ title: 'still works in memory' });
  eq(s.all().length, 1);
  eq(s.canSave(), false);
});
test('store subscribe fires on changes', () => {
  const s = C.createStore({ storage: fakeStorage() });
  const seen = [];
  const off = s.subscribe((c) => seen.push(c.type));
  const a = s.add({ title: 'x' });
  s.update(a.id, { status: 'done' });
  s.updateMany([a.id], { status: 'open' });
  off();
  s.remove(a.id);
  eq(seen, ['add', 'update', 'update']);
});
test('export → import merge keeps the newest copy', () => {
  let t = 100;
  const a = C.createStore({ storage: fakeStorage(), now: () => t });
  const x = a.add({ title: 'Shared' });
  const backup = a.exportData();
  const b = C.createStore({ storage: fakeStorage(), now: () => t });
  eq(b.importData(backup), { added: 1, updated: 0 });
  t = 500;
  b.update(x.id, { title: 'Newer on B' });
  eq(b.importData(backup), { added: 0, updated: 0 }); // older copy loses
  eq(b.get(x.id).title, 'Newer on B');
  eq(a.importData(b.exportData()), { added: 0, updated: 1 });
  eq(a.get(x.id).title, 'Newer on B');
});
test('import rejects files that are not backups', () => {
  const s = C.createStore({ storage: fakeStorage() });
  let threw = false;
  try { s.importData({ hello: 1 }); } catch (e) { threw = /not an Easy Cal backup/.test(e.message); }
  ok(threw);
});
test('deleted records merge as deletions', () => {
  let t = 100;
  const a = C.createStore({ storage: fakeStorage(), now: () => t });
  const x = a.add({ title: 'Will go' });
  const b = C.createStore({ storage: fakeStorage(), now: () => t });
  b.importData(a.exportData());
  t = 200;
  a.remove(x.id);
  b.importData(a.exportData());
  eq(b.get(x.id), null);
});

// ── the day planner ──
test('stepDuration: quarter hours to an hour, then half hours', () => {
  eq([15, 30, 45, 60, 90, 720].map((m) => C.stepDuration(m, 1)), [30, 45, 60, 90, 120, 720]);
  eq([120, 90, 60, 30, 15].map((m) => C.stepDuration(m, -1)), [90, 60, 45, 15, 15]);
  eq([C.stepDuration(50, 1), C.stepDuration(50, -1), C.stepDuration(75, 1), C.stepDuration(75, -1)], [60, 45, 90, 60]);
});
test('nextStart: 7am, then follows on, skipping what is taken', () => {
  const d = '2026-10-01';
  eq(C.nextStart([], d), 420);
  const gym = item({ title: 'Gym', date: d, time: '07:00', durationMin: 120 });
  eq(C.nextStart([gym], d, 540), 540); // 7am gym for two hours: next is 9am
  eq(C.nextStart([gym], d), 540);
  const call = item({ title: 'Call', date: d, time: '09:00', durationMin: 20 });
  eq(C.nextStart([gym, call], d, 540), 570);
  const late = item({ title: 'Late', date: d, time: '23:00', durationMin: 60 });
  eq(C.nextStart([gym, late], d, 1440), 540); // day's end reached: back to the first gap
});
test('defaultLength: an hour, or what fits', () => {
  const x = item({ title: 'X', date: '2026-10-01', time: '10:30' });
  eq(C.defaultLength([x], '2026-10-01', 600), 30);
  eq(C.defaultLength([x], '2026-10-01', 540), 60);
  eq(C.defaultLength([x], '2026-10-01', 630), 60);
});
test('nextStart: never before the floor (now, when planning today)', () => {
  const d = '2026-10-01';
  const a = item({ title: 'A', date: d, time: '13:30', durationMin: 30 });
  const b = item({ title: 'B', date: d, time: '14:00', durationMin: 60 });
  eq(C.nextStart([a, b], d, null, 836), 900); // 1:56pm: straight after what's on now
  eq(C.nextStart([], d, null, 841), 855); // 2:01pm: the next quarter hour
  eq(C.nextStart([], d, 540, 840), 840); // the last thing added ended this morning
  eq(C.nextStart([], d, 960, 840), 960); // or ends later: follow it
  eq(C.nextStart([], d, null, 1435), 1425); // nothing left of the day
});
test('planWindow: today starts at the hour it is now', () => {
  const past = { s: 420, e: 480 };
  const on = { s: 810, e: 840 };
  eq(C.planWindow([past, on], { now: 836 }), { from: 780, to: 1140 });
  eq(C.planWindow([past], { now: 836, early: 'day' }), { from: 420, to: 1140 });
  eq(C.planWindow([past], { now: 836, early: 'all' }), { from: 0, to: 1140 });
  eq(C.planWindow([], { now: 1090 }), { from: 1080, to: 1320 }); // 6:10pm: still four hours ahead
  eq(C.planWindow([], { now: 1430 }), { from: 1380, to: 1440 });
  eq(C.planWindow([], { now: 300 }), { from: 420, to: 1140 }); // 5am: the day still starts at 7
  eq(C.planWindow([], { now: 836, draft: { s: 540, e: 600 } }), { from: 540, to: 1140 });
});
test('planWindow: 7am to 7pm, stretched only when needed', () => {
  eq(C.planWindow([]), { from: 420, to: 1140 });
  eq(C.planWindow([], { early: 'all', late: true }), { from: 0, to: 1440 });
  eq(C.planWindow([{ s: 390, e: 450 }, { s: 1170, e: 1215 }]), { from: 360, to: 1260 });
  eq(C.planWindow([{ s: 1380, e: 1500 }]), { from: 420, to: 1440 });
});

// ── two windows on one calendar ──
const twoWindows = () => {
  const storage = fakeStorage();
  let t = NOW;
  const now = () => ++t;
  return [C.createStore({ storage, now }), C.createStore({ storage, now })];
};
test('a save never wipes out what another window saved', () => {
  const [a, b] = twoWindows();
  a.add({ title: 'Gym', date: '2026-10-01' });
  b.add({ title: 'Lunch', date: '2026-10-01' });
  eq(b.all().map((it) => it.title).sort(), ['Gym', 'Lunch']);
  ok(a.refresh());
  eq(a.all().map((it) => it.title).sort(), ['Gym', 'Lunch']);
  ok(!a.refresh(), 'nothing new the second time');
});
test('the newest edit wins between windows, and a delete stays deleted', () => {
  const [a, b] = twoWindows();
  const gym = a.add({ title: 'Gym', date: '2026-10-01' });
  b.refresh();
  b.update(gym.id, { status: 'done' });
  a.add({ title: 'Lunch', date: '2026-10-01' });
  eq(a.get(gym.id).status, 'done');
  a.remove(gym.id);
  b.add({ title: 'Tea', date: '2026-10-01' });
  eq(b.get(gym.id), null);
});
test('refresh tells the page, and each window keeps its own view', () => {
  const [a, b] = twoWindows();
  a.setSettings({ view: 'week' });
  let told = 0;
  b.subscribe((ch) => { if (ch.type === 'reload') told++; });
  b.add({ title: 'Gym', date: '2026-10-01' }); // b still has the old view: that must not be saved over a's
  a.update(b.all()[0].id, {});
  a.add({ title: 'Lunch', date: '2026-10-01' });
  b.refresh();
  eq(told, 1);
  eq(b.settings().view, 'day');
  eq(a.settings().view, 'week');
});
test('clearAll really clears', () => {
  const storage = fakeStorage();
  const s = C.createStore({ storage, now: () => NOW });
  s.add({ title: 'Gym', date: '2026-10-01' });
  s.clearAll();
  eq(C.createStore({ storage }).all(), []);
});

// ── the way in for the to-do apps (link.js) ──
const linked = (nowMs = NOW) => {
  const storage = fakeStorage();
  const t = { now: nowMs };
  const now = () => ++t.now;
  return { t, cal: C.createStore({ storage, now, key: 'easycal.simple.v1' }), todo: EzycalLink.open({ storage, now }) };
};
test('a to-do goes in the day planner at the next free time from now', () => {
  const { cal, todo } = linked();
  cal.add({ title: 'Meeting', date: '2026-10-01', time: '10:15', durationMin: 60 });
  const p = todo.plan('Book xray');
  cal.refresh();
  eq(pick(cal.get(p.id), ['title', 'date', 'time', 'durationMin', 'type', 'status']),
    { title: 'Book xray', date: '2026-10-01', time: '11:15', durationMin: 30, type: 'task', status: 'open' });
  eq(todo.when(p.id), '11:15am');
  eq(cal.get(todo.plan('Next one').id), null, 'not seen until the calendar looks');
  cal.refresh();
  eq(cal.all().map((it) => it.time).sort(), ['10:15', '11:15', '11:45']);
});
test('a to-do for another day is planned from 7am that day', () => {
  const { todo } = linked();
  eq(todo.when(todo.plan('Gym', null, { day: '2026-10-02' }).id), 'Tomorrow 7am');
});
test('a to-do can ask for a day, a time and a length', () => {
  const { cal, todo } = linked();
  const p = todo.plan('Gym', null, { day: '2026-10-05', time: '14:00', length: 120 });
  cal.refresh();
  eq(pick(cal.get(p.id), ['date', 'time', 'durationMin']), { date: '2026-10-05', time: '14:00', durationMin: 120 });
  // changing it moves the same event, and undo puts it back where it was
  const again = todo.plan('Gym', p.id, { time: null });
  eq(again.id, p.id);
  eq(todo.when(p.id), 'Today');
  again.undo();
  eq(pick(todo.get(p.id), ['date', 'time', 'durationMin']), { date: '2026-10-05', time: '14:00', durationMin: 120 });
});
test('place says where a to-do would go, and what is already on', () => {
  const { cal, todo } = linked();
  cal.add({ title: 'Meeting', date: '2026-10-02', time: '07:30', durationMin: 60 });
  eq(todo.place(null, { day: '2026-10-02' }), { date: '2026-10-02', time: '07:00', durationMin: 30, clash: [] });
  eq(todo.place(null, { day: '2026-10-02', length: 60 }).time, '08:30');
  eq(todo.place(null, { day: '2026-10-02', time: '08:00', length: 15 }).clash, ['Meeting']);
  eq(todo.place(null, { day: '2026-10-02', time: '08:30' }).clash, []);
  eq(todo.place(null, { day: '2026-09-01' }).date, '2026-10-01', 'a day gone by means today');
  eq(todo.place(null, { time: '23:30', length: 120 }).durationMin, 30, 'stops at midnight');
  const { id } = todo.plan('Gym', null, { day: '2026-10-03', time: '09:00' });
  eq(todo.place(id, { day: '2026-10-03', time: '09:00' }).clash, [], 'never clashes with itself');
});
test('undoing a plan takes it back out', () => {
  const { cal, todo } = linked();
  const p = todo.plan('Gym');
  p.undo();
  cal.refresh();
  eq(cal.all(), []);
  eq(todo.when(p.id), null);
});
test('done crosses over both ways', () => {
  const { cal, todo } = linked();
  const { id } = todo.plan('Gym');
  todo.setDone(id, true);
  cal.refresh();
  eq(cal.get(id).status, 'done');
  eq(todo.when(id), null);
  cal.update(id, { status: 'open' });
  todo.setDone('no-such-event', true);
  ok(!todo.isDone(id));
});
test('a plan left over from yesterday moves to today instead of doubling up', () => {
  const { t, cal, todo } = linked();
  const first = todo.plan('Gym');
  t.now = at(9, 5, 2);
  eq(todo.when(first.id), null);
  const again = todo.plan('Gym', first.id);
  eq(again.id, first.id);
  eq(todo.when(first.id), '9:15am');
  again.undo();
  cal.refresh();
  eq(cal.all().map((it) => it.date), ['2026-10-01']);
});
test('renaming in one app shows in the other', () => {
  const { cal, todo } = linked();
  const { id } = todo.plan('  Buy   milk ');
  cal.refresh();
  eq(todo.newName(id, '  Buy   milk '), null, 'tidied spaces are not a new name');
  cal.update(id, { title: 'Buy oat milk' });
  todo.place(id); // any look at the calendar picks it up
  eq(todo.newName(id, 'Buy milk'), 'Buy oat milk');
  todo.rename(id, 'Buy bread');
  cal.refresh();
  eq(cal.get(id).title, 'Buy bread');
  eq(todo.newName('no-such-event', 'x'), null);
});
test('taking a to-do out leaves done events alone', () => {
  const { todo } = linked();
  const a = todo.plan('Gym');
  ok(todo.remove(a.id));
  eq(todo.get(a.id), null);
  ok(todo.restore(a.id));
  todo.setDone(a.id, true);
  ok(!todo.remove(a.id));
  ok(todo.isDone(a.id));
});
test('today\'s events are there for the to-do list, one-day ones that aren\'t done', () => {
  const { t, cal, todo } = linked();
  const late = cal.add({ title: 'Dinner', date: '2026-10-01', time: '18:00' });
  const early = cal.add({ title: 'Dentist', date: '2026-10-01', time: '07:00' });
  const allDay = cal.add({ title: 'Pay rent', date: '2026-10-01' });
  cal.add({ title: 'Holiday', date: '2026-09-30', endDate: '2026-10-04' });
  cal.add({ title: 'Away', date: '2026-10-01', endDate: '2026-10-04' });
  cal.add({ title: 'Gym', date: '2026-10-02', time: '09:00' });
  cal.add({ title: 'Someday' });
  todo.place(null); // any look at the calendar picks them up
  eq(todo.dueToday().map((it) => it.title).sort(), ['Dentist', 'Dinner', 'Pay rent']);
  cal.update(early.id, { status: 'done' });
  cal.remove(late.id);
  cal.update(allDay.id, { date: '2026-10-02' });
  todo.place(null);
  eq(todo.dueToday(), []);
  t.now = at(9, 5, 2);
  eq(todo.dueToday().map((it) => it.title).sort(), ['Gym', 'Pay rent']);
});
test('an event that was deleted is told apart from one not heard of yet', () => {
  const { cal, todo } = linked();
  const ev = cal.add({ title: 'Dentist', date: '2026-10-01' });
  todo.place(null);
  ok(!todo.isRemoved(ev.id));
  cal.remove(ev.id);
  todo.place(null);
  ok(todo.isRemoved(ev.id));
  ok(!todo.isRemoved('no-such-event'));
  ok(!todo.isRemoved(null));
});

// ── brain dump ──
const D = window.EasyDump;
function dumped(words, h = 10) {
  const t = { now: at(h) };
  const storage = fakeStorage();
  const cal = C.createStore({ storage, now: () => t.now, key: 'easycal.simple.v1' });
  const dump = D.createDump({ store: cal, storage, now: () => t.now });
  if (words) dump.sort(words);
  const card = (text) => dump.state().cards.find((c) => c.t === text);
  const ev = (title) => cal.all().find((it) => it.title === title);
  const day = () => dump.today().map((x) => `${x.ev.time || 'any'} ${x.ev.title}`);
  return { t, storage, cal, dump, card, ev, day };
}
test('a jumble becomes one card per thought', () => {
  eq(D.splitThoughts('need to ring the doctor and theres no dog food and im so behind, rent is due, washing is everywhere gotta text mum back i cant think'),
    ['Ring the doctor', 'Theres no dog food', 'Im so behind', 'Rent is due', 'Washing is everywhere', 'Text mum back', 'I cant think']);
  eq(D.splitThoughts('buy milk and bread and call mum'), ['Buy milk and bread', 'Call mum']);
  eq(D.splitThoughts('pay $1,200. meet at 10.30'), ['Pay $1,200', 'Meet at 10.30']);
  eq(D.splitThoughts(' , and ... '), []);
});
test('feelings go on their own shelf, and heavy words are noticed', () => {
  const { dump } = dumped('im so behind and pay rent');
  eq(dump.state().cards.map((c) => c.bin), ['feel', 'pile']);
  ok(!dump.state().heavy);
  ok(D.isHeavy('i don’t want to be here'));
  ok(D.isHeavy('dont want to live'));
  ok(!D.isHeavy('kill the weeds'));
  ok(dumped('i want to die and buy milk').dump.state().heavy);
});
test('cards put in today follow on from each other, around what is booked', () => {
  const { cal, dump, card, day } = dumped('alpha, bravo, dentist 3pm');
  cal.add({ title: 'Booked', date: '2026-10-01', time: '10:30', durationMin: 60 });
  dump.move(card('Alpha').id, 'today');
  dump.move(card('Bravo').id, 'today');
  dump.move(card('Dentist').id, 'today');
  eq(day(), ['10:00 Alpha', '10:30 Booked', '11:30 Bravo', '15:00 Dentist']);
});
test('a new order moves only the cards the brain dump placed', () => {
  const { cal, dump, card, ev, day } = dumped('alpha, bravo, charlie');
  ['Alpha', 'Bravo', 'Charlie'].forEach((n) => dump.move(card(n).id, 'today'));
  cal.update(ev('Bravo').id, { time: '14:00' });
  const undo = dump.move(ev('Charlie').id, 'today', ev('Alpha').id);
  eq(day(), ['10:00 Charlie', '10:30 Alpha', '14:00 Bravo']);
  undo();
  eq(day(), ['10:00 Alpha', '11:00 Charlie', '14:00 Bravo']);
});
test('a longer card pushes the next one along', () => {
  const { dump, card, ev, day } = dumped('alpha, bravo');
  ['Alpha', 'Bravo'].forEach((n) => dump.move(card(n).id, 'today'));
  dump.setLength(ev('Alpha').id, 60);
  eq(day(), ['10:00 Alpha', '11:00 Bravo']);
});
test('taking a card out of today takes the event out, and undo puts it back', () => {
  const { dump, card, ev, day } = dumped('alpha');
  const putBack = dump.move(card('Alpha').id, 'today');
  const undo = dump.move(ev('Alpha').id, 'later');
  eq(day(), []);
  eq(dump.state().cards.map((c) => [c.t, c.bin]), [['Alpha', 'later']]);
  undo();
  eq(day(), ['10:00 Alpha']);
  eq(dump.state().cards, []);
  putBack();
  eq(day(), []);
  eq(card('Alpha').bin, 'pile');
});
test('you pick for me puts one quick thing first', () => {
  const { dump, card, day } = dumped('clean kitchen, alpha, text mum');
  dump.move(card('Alpha').id, 'today');
  dump.pick();
  eq(day(), ['10:00 Text mum', '10:15 Alpha']);
});
test('with no room left tonight a card is on for any time today', () => {
  const { t, dump, card, day } = dumped('alpha');
  t.now = at(23, 50);
  dump.move(card('Alpha').id, 'today');
  eq(day(), ['any Alpha']);
});
test('the dump stays out of the calendar data and the backup', () => {
  const { storage, cal, dump, card } = dumped('secret thought, pay rent');
  dump.move(card('Pay rent').id, 'today');
  ok(!storage.getItem('easycal.simple.v1').includes('ecret'));
  ok(!JSON.stringify(cal.exportData()).includes('ecret'));
  ok(storage.getItem('easycal.dump.v1').includes('ecret'));
});

// ── the brain dump's planner. NOW is Thursday 1 October 2026, 10am ──
const L = window.EasyPlan;
const said = (text) => { const r = L.readWhen(text, NOW); return r.when ? [r.title, r.when.label, r.when.from.slice(5), r.when.to && r.when.to.slice(5)] : [r.title, null]; };
const due = (to, from = '2026-10-01') => ({ from, to, time: null, before: false, part: null, label: 'x' });
test('a dump reads when something needs doing', () => {
  eq(said('Ring the doctor before NYE'), ['Ring the doctor', 'Before NYE', '10-01', '12-30']);
  eq(said('clean car by friday'), ['Clean car', 'By tomorrow', '10-01', '10-02']);
  eq(said('pay it before 9 oct'), ['Pay it', 'Before Fri 9 Oct', '10-01', '10-08']);
  eq(said('post it by the 5th'), ['Post it', 'By Monday', '10-01', '10-05']);
  eq(said('pack this weekend'), ['Pack', 'This weekend', '10-03', '10-04']);
  eq(said('email school next week'), ['Email school', 'Next week', '10-05', '10-11']);
  eq(said('see nan friday week'), ['See nan', 'Fri 9 Oct', '10-09', '10-09']);
  eq(said('fix gate no rush'), ['Fix gate', 'No rush', '10-01', null]);
  eq(L.readWhen('gym tomorrow arvo', NOW).when.part, 'afternoon');
  eq(L.readWhen('clean takes 2 hours by sunday', NOW).len, 120);
});
test('words that only look like a date are left alone', () => {
  ['Write xmas cards', 'Rent is due', 'Drop by mums', 'Buy 2 pies'].forEach((t) => eq(said(t), [t, null]));
});
test('one "before NYE" can be about the job before it, or all of them', () => {
  const whens = (words) => dumped(words).dump.state().cards.map((c) => [c.t, c.when && c.when.label]);
  eq(whens('clean the car, before nye, buy milk'), [['Clean the car', 'Before nye'], ['Buy milk', null]]);
  eq(whens('alpha, bravo, all before nye'), [['Alpha', 'Before nye'], ['Bravo', 'Before nye']]);
  eq(whens('before nye, alpha, bravo by friday'), [['Alpha', 'Before nye'], ['Bravo', 'By tomorrow']]);
});
test('the more overloaded, the later it starts and the less goes in a day', () => {
  const places = (level) => {
    const { dump } = dumped('alpha, bravo, charlie, delta');
    dump.setLevel(level);
    dump.placeAll();
    return [...dump.today().map((x) => x.ev), ...dump.coming()].map((e) => `${e.date.slice(8)} ${e.time}`);
  };
  eq(places(1), ['01 10:15', '01 10:45', '01 11:15', '01 11:45']);
  eq(places(3), ['02 10:00', '02 11:00', '03 10:00', '03 11:00']);
  eq(places(4), ['02 11:00', '03 11:00', '04 11:00', '05 11:00']);
});
test('a suggestion keeps to the deadline, even when it is a squeeze', () => {
  const busy = [item({ title: 'Work', date: '2026-10-01', time: '08:00', durationMin: 780 })];
  const at = L.suggest(busy, { title: 'Alpha', when: due('2026-10-01'), len: 30 }, { level: 4, now: NOW });
  eq([at.date, at.time, at.tight], ['2026-10-01', '21:00', true]);
  const none = L.suggest([], { title: 'Alpha', when: { ...due('2026-10-01'), time: '09:00', before: true }, len: 30 }, { level: 2, now: NOW });
  eq([none.time, none.tight], [null, true]);
});
test('calling an office goes on a weekday in office hours, ringing family can be any day', () => {
  const sat = new Date(2026, 9, 3, 10, 0).getTime();
  const on = (title) => L.suggest([], { title, when: due('2026-10-09', '2026-10-03'), len: 15 }, { level: 1, now: sat }).date;
  eq([on('Ring the bank'), on('Ring mum')], ['2026-10-05', '2026-10-03']);
});
test('another time is a different one, and a day can be picked by hand', () => {
  const { dump, card, ev } = dumped('alpha before nye');
  dump.setLevel(2);
  const { id } = card('Alpha');
  const seen = [];
  for (let i = 0; i < 4; i += 1) { const o = dump.offer(id); seen.push(`${o.date} ${o.time}`); dump.another(id, o); }
  eq(new Set(seen).size, 4);
  dump.setDay(id, '2026-10-20');
  const at = dump.offer(id);
  eq([at.date, at.late], ['2026-10-20', false]);
  const undo = dump.place(id, at);
  eq([ev('Alpha').date, ev('Alpha').type, dump.coming().length], ['2026-10-20', 'task', 1]);
  dump.move(ev('Alpha').id, 'pile');
  eq(card('Alpha').when.label, 'Before nye');
  undo();
  eq(card('Alpha').bin, 'pile');
});
test('how overloaded is asked afresh each day', () => {
  const { t, dump } = dumped('alpha');
  dump.setLevel(3);
  eq(dump.level(), 3);
  t.now += 86400000;
  eq(dump.level(), null);
});

// ── bad brain day ──
const R = window.EasyRough;
function roughDay(...events) {
  const t = { now: at(10) };
  const storage = fakeStorage();
  const cal = C.createStore({ storage, now: () => t.now, key: 'easycal.simple.v1' });
  const id = {};
  events.forEach(([title, time, type, more]) => { id[title] = cal.add({ title, time, type, date: '2026-10-01', durationMin: 30, ...more }).id; });
  const rough = R.createRough({ store: cal, storage, now: () => t.now });
  const names = (l) => l.map((x) => x.ev.title);
  return { t, storage, cal, id, rough, names, one: () => { const { one } = rough.view(); return one && one.ev.title; } };
}
test('the nearer it is, the closer to full size', () => {
  eq([-5, 0, 10, 240, 600, null].map(C.closeness), [1, 1, 1, 0, 0, 0]);
  const steps = [15, 30, 60, 120, 200].map(C.closeness);
  ok(steps.every((n, i) => n > 0 && n < 1 && (!i || n < steps[i - 1])));
  eq([0, 25, 60, 90, 125].map(R.countdown), ['Now', 'In 25 min', 'In 1 hour', 'In 1½ hours', 'In 2 hours']);
});
test('the one thing is the soonest, and something booked only takes over within the hour', () => {
  const { t, rough, one, names } = roughDay(['Later job', '13:00', 'task'], ['Dentist', '11:30', 'health'], ['Any job', null, 'task']);
  eq(one(), 'Later job');
  eq(names(rough.view().booked), ['Dentist']);
  t.now = at(10, 45);
  eq(one(), 'Dentist');
  eq(names(rough.view().booked), []);
});
test('not this one goes round the others and back', () => {
  const { rough, id, one } = roughDay(['A', '11:00', 'task'], ['B', '12:00', 'task']);
  rough.skip(id.A);
  eq(one(), 'B');
  rough.skip(id.B);
  eq(one(), 'A');
});
test('done ticks it off in the calendar and rests; undo takes both back', () => {
  const { cal, rough, id } = roughDay(['A', '11:00', 'task']);
  const undo = rough.done(id.A);
  eq([cal.get(id.A).status, rough.view().state.rest], ['done', true]);
  undo();
  eq([cal.get(id.A).status, rough.view().state.rest], ['open', false]);
});
test('moving to tomorrow finds a free time and can be undone; bookings are not in the jobs', () => {
  const { cal, rough, id, names } = roughDay(['A', '11:00', 'task'], ['B', '12:00', 'task'], ['C', null, 'task'], ['Vet', '15:00', 'appointment']);
  cal.add({ title: 'Taken', date: '2026-10-02', time: '12:00', durationMin: 60 });
  eq(names(rough.view().waiting).sort(), ['B', 'C']);
  const undo = rough.tomorrow([id.B, id.C]);
  eq([cal.get(id.B).date, cal.get(id.B).time, cal.get(id.C).date, cal.get(id.C).time], ['2026-10-02', '13:00', '2026-10-02', null]);
  undo();
  eq([cal.get(id.B).date, cal.get(id.B).time], ['2026-10-01', '12:00']);
});
test('a new day starts clean but keeps the person, and none of it is in the calendar', () => {
  const { t, storage, rough } = roughDay();
  rough.on(true);
  rough.basic('meds');
  rough.person('Jo', '555 0142');
  eq(rough.view().state.basics, { meds: '10:00' });
  ok(!(storage.getItem('easycal.simple.v1') || '').includes('0142'));
  t.now = at(9, 0, 2);
  const s = rough.view().state;
  eq([s.on, s.basics, s.who, s.num], [false, {}, 'Jo', '555 0142']);
});

// ── events over several days, as joined bars ──
const lanesFor = (items, from, days = 7) => {
  const list = C.occurrences(items.map(item), from, C.addDays(from, days - 1));
  return C.rowLanes(Array.from({ length: days }, (_, i) => list.filter((o) => o.iso === C.addDays(from, i))))
    .map((day) => Array.from(day, (x) => (x ? `${x.o.item.title}${x.span}` : '-')).join(' '));
};
test('a several-day event keeps one lane and says how far it runs', () => {
  eq(lanesFor([
    { title: 'Trip', date: '2026-10-06', endDate: '2026-10-08' },
    { title: 'Fair', date: '2026-10-07', endDate: '2026-10-09' },
    { title: 'Gym', date: '2026-10-08', time: '09:00' },
    { title: 'Bins', date: '2026-10-09' },
  ], '2026-10-05'), ['', 'Trip3', 'Trip0 Fair3', 'Trip0 Fair0 Gym1', 'Bins1 Fair0', '', '']);
});
test('a bar that started before the row, or runs past it, is cut to the row', () => {
  eq(lanesFor([{ title: 'Trip', date: '2026-10-01', endDate: '2026-10-20' }], '2026-10-05', 3), ['Trip3', 'Trip0', 'Trip0']);
});
test('several-day events come first in a day', () => {
  const list = [{ title: 'A' , date: '2026-10-06' }, { title: 'Z', date: '2026-10-05', endDate: '2026-10-06' }].map(item);
  eq(C.occurrences(list, '2026-10-06', '2026-10-06').map((o) => o.item.title), ['Z', 'A']);
});
