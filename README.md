# Ezycal

A simple calendar. Single page: `index.html` (logic in `core.js`). It also shows as the
Ezycal tab inside Mission Possible Plus.

## Starts at today
When the week or month you're looking at includes today, the list starts at today. Earlier
days stay tucked behind **Show earlier days** at the top. The **Show all days** grid is
unchanged.

## Things that run over several days
A trip or anything else with an **Until** date looks like one thing, not a copy on each day. It's solid
colour with dark words, so it stands out from one-day events.

- **Lists:** its days are stuck together with a rail in its colour down the side. Each day says which one
  it is (**Day 2 of 4**) and the dates it runs between.
- **Show all days** grids: one bar laid across the days, with its name on it, on a phone too. A square end
  means it carries on into the next or last row.
- **6 months** and **Year**: a line joins the days.

Grab the bar by any of its days to move the whole thing.

## Planning a day
The **Today** and **Tomorrow** tabs plan a day in order. Type what's first, pick how long
(**15m**, **30m**, **1h**, or **−** / **+**) and tap **Add**. The next one picks up
where that ends: gym at 7am for two hours, and it asks what's at 9am. It skips anything already
booked. Typing it all, like `7am gym for 2 hours`, works too.

Today always starts from now: the first free time from this moment, with the hours already gone
tucked behind **Show earlier today**. Any other day starts at 7am.

The planner shows up to 7pm (always at least a few hours ahead), and stretches if something falls
outside that. Buttons above and below it open the rest of the day. Tap an empty time to jump
there, or tap an event to change it.

On a wide screen the add box and the day's list sit on the left and the planner beside them, with
bigger text and buttons. Longer views show their days two across.

Each block is a bright colour with heavy dark words, and today **the nearer something is, the bigger
its words**: full size from ten minutes before, fading to normal four hours out. They grow by
themselves as the day goes on, up to what the block has room for. What's on now, or up next, has a white ring.

**Just what's on** (the switch at the top) hides the hours and leaves only that day's events:
three things on, three things on screen. This device remembers it.

## Brain dump
**Brain dump** (next to **Add event**) is for a full head. Type or talk a jumble in any order and tap
**Sort it for me**: each thought becomes a card with a picture. One card at a time is big; tap
**Today**, **Not today** or **Let it go**, or drag a card by its dots.

It asks **How's your head?** once a day, and that sets how much it plans: five jobs a day when OK,
three when pretty full, two with rest around them when overloaded, one when fried. The last two
leave today alone if there's time. Then, for the big card, it asks **when it needs doing** and
**how long it might take**, and offers a day and time. Anything already said is skipped: "before
NYE", "by Friday", "this weekend", "takes 2 hours". Tap a day in the strip or **Another time** for
something else, or **Plan them all for me** (half an hour each unless you said). It only suggests
times that are free, before the due date, and keeps calls to doctors, banks and the like to
weekday office hours. The planner is in `plan.js`.

Feelings get their own shelf and never turn into jobs by themselves. **You pick for me** puts one small thing first.

A card given a day is an ordinary event from then on. One put straight in Today takes the next free half hour around what's
already booked, or its own time if it had one ("dentist 3pm"). Dragging today's cards into a new
order moves only the cards the brain dump placed: other events, and any card given a time by hand,
stay put.

Everything else (the words, how your head is, Not today, Let it go, feelings) stays in that browser. It isn't synced
and isn't in the backup file. If the words sound like someone may be in danger, a note at the top
says where to get help. That check runs on the device too. The code is in `dump.js`.

## Bad brain day
**Bad brain day** hides the day and shows one thing, in bright colours. The nearer something is, the
bigger its words, and they keep growing while the screen is open. **Too big** cuts it into tiny
steps, **Not this one** swaps it, and after one **Done** it says that's enough.

Below that: the next two things booked today (the rest are behind a button), five basics to tick (each shows the time it was ticked), and
one person to call or text. **Move to tomorrow** only moves to-dos. Anything else booked stays put
unless its own **Tomorrow** button is tapped, so an appointment is never moved in bulk.

It stays on until **I'm OK now**, or the end of the day. The ticks and the person's number stay in
that browser: not synced, not in the backup file. The code is in `rough.js`.

## Adding and changing an event
The form asks one thing at a time, with buttons instead of boxes to fill in: what day (**Today**,
**Tomorrow** or another), what time (or **All day**), how long and what colour. A line at the top
says it back in plain words, like "Today, 2pm to 3pm". Teal always means "this one is picked".

## Full screen
The arrows button at the top fills the screen, and Esc or the button comes back out.

Inside Mission Possible Pro, a tap or click anywhere that isn't a button, an event, a day or a box
closes Ezycal's window: Ezycal posts `{ source: 'easycal', type: 'empty-tap' }` to the page it's in,
and Pro closes it. With a phone's keyboard up the first tap only puts that away.

## Moving events
Drag an event to another day: with a mouse, press and move it; on a phone, press and hold,
then move. Drop it on a day, or on an hour in the Day view to change its time. While
dragging, a bar at the bottom offers **Day before**, **Next day** and **Next week**, and
holding it over the ‹ › arrows turns the page. Every move can be undone from the message
that pops up.

## Ticking things off
Every event in the list has a round check box next to it, like a job on Mission Board. Tap it
when the thing's done: the event stays where it is, crossed out, and the message that pops up
can undo it. Tap the check again to un-tick it. In the **Show all days** grids, open an event
and tap **Done**. A done event syncs like any other change, and Mission Possible
Pro's **Coming up** stops showing it.

## Mission Possible and Ezycal keep in step
**Whatever's on today here is on the Now list in Mission Possible Pro**, with its time. Tick it off in
either one. Change it, move it to another day or delete it here, and the list follows. Things that
run over several days stay in the calendar only.

The other way round, in Mission Possible Pro every to-do has **Add to day planner**: pick a day, a time (or the next free
one) and how long. It lands here as a normal event you can move or change. Tick it off here and it's
done there; finish it there and it's crossed out here. Un-tick it here and the to-do comes back.

The link is `link.js`. Pro loads `core.js`, `sync.js` and `link.js` from `../calendar/`, and each
to-do only remembers its event's id. Another to-do app on the same site can join in:

```js
const planner = EzycalLink.open({ onChange: () => { /* events changed: compare isDone() */ } });
const { id, undo } = planner.plan('Buy a lamp'); // today, next free half hour; keep the id
planner.plan('Buy a lamp', id, { day: '2026-10-02', time: '14:00', length: 60 }); // moves it there
planner.place(id, { length: 60 }); // where it would go, and what's already on then
planner.when(id);          // "2:15pm", or null when it isn't planned
planner.isDone(id);        // ticked off in Ezycal?
planner.setDone(id, true); // done in the to-do app
planner.remove(id);        // take it out (planner.restore(id) puts it back)
planner.dueToday();        // today's one-day events that aren't ticked off, to show as to-dos
planner.isRemoved(id);     // deleted in Ezycal? (false if this device hasn't heard of it yet)
planner.connect(docRef, (text, wrong) => {}); // calendar/{uid} in Firestore, so other devices hear
                           // about it; the function hears how the sync is going
```

## Sahara skin
Open Ezycal with `?theme=sahara` (e.g. `index.html?theme=sahara`, or `?embed=1&theme=sahara`
inside another app) and it wears the Sahara app's look: night purple, a dotted background,
chunky borders with hard shadows and a pixel font for headings. It's the same calendar with the
same events and sync; only the look changes. Mission Possible Pro's Sahara section shows Ezycal
this way. Without the parameter Ezycal looks exactly as before.

## Always the newest version
Left open for days, Ezycal checks for a newer version when you come back to it and loads it, unless
you're part way through adding something.

## Data
Saved in this browser. Two windows of Ezycal open at once share their changes straight away, so
neither saves over the other. **Save backup** and **Load backup** (bottom of the page) move events
between devices by hand; loading merges.

## ☁️ Sync across your phone and other devices
**Sign in to sync** (bottom of the page) keeps every device on the same calendar. It uses
the same free Firebase project and Google sign-in as Mission Board and The Hood, so signing
in on the board signs you in here too.

Events merge by id, the newest edit wins, and a deleted event stays deleted, so two devices
never overwrite each other. View and display settings stay per device.

One-time setup: in **Firestore → Rules** add the `calendar` rule. The full set is in
[`firestore.rules`](https://github.com/asciikat/mission-possible-plus/blob/main/firestore.rules)
in Mission Possible Plus. Your calendar is one private document per Google account.
Put `asciikat.github.io` under Authentication → Authorized domains if it isn't there already.
