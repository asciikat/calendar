# Ezycal

A simple calendar. Single page: `index.html` (logic in `core.js`). It also shows as the
Ezycal tab inside Mission Possible Plus.

## Starts at today
When the week or month you're looking at includes today, the list starts at today. Earlier
days stay tucked behind **Show earlier days** at the top. The **Show all days** grid is
unchanged.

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

**Just what's on** (the switch at the top) hides the hours and leaves only that day's events:
three things on, three things on screen. This device remembers it.

## Adding and changing an event
The form asks one thing at a time, with buttons instead of boxes to fill in: what day (**Today**,
**Tomorrow** or another), what time (or **All day**), how long and what colour. A line at the top
says it back in plain words, like "Today, 2pm to 3pm". Teal always means "this one is picked".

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

## To-dos from Mission Possible Pro
Every job on Mission Possible Pro's Now, Now now, Not now and Lock up lists has an **Add to
Ezycal** button. It opens a sheet of big buttons: **Today**, **Tomorrow** or **Pick a day**, then
the day planner part (**Next free time**, **Pick a time** or **No time**) and **How long?**. The job
lands on Ezycal as a **task**, with the same title.

The two stay in step:

- **Tick the job off in Pro** and its event here is crossed out.
- **Tick the event off here** and the job is finished in Pro, exactly as if it had been tapped
  there (it pays and counts as a win). If the job was on Not now it moves to Now first.
- Picking **Add to Ezycal** again on a job that is already here moves the one event; it never adds a
  second copy. Moving the job between Pro's lists keeps the link.
- Un-ticking an event here does not bring a finished job back, and dropping a job or moving it
  to Notes or Sahara leaves its event where it is.

How it works, for anyone changing it: each app only ever writes its own data. Pro leaves a note
in `localStorage` under `mplink.cal.<time><random>` (`{k:'add', todo, title, date, time|null,
slot:'next'|null, durationMin|null}` or `{k:'done', todo}`). Ezycal reads and deletes the notes on
load, on a `storage` event and when the tab becomes visible again, and makes the event
`td-<todo>` with `todoId: <todo>`, so two open Ezycal windows can't both add it. Pro reads Ezycal's
saved events and finishes any job whose link matches an event that is done. That works across
devices too, because it follows the synced events and not the note. When another Ezycal window
saves, `store.refresh()` takes in what it changed (newest copy wins) so this window's next save
doesn't wipe it out.

## Sahara skin
Open Ezycal with `?theme=sahara` (e.g. `index.html?theme=sahara`, or `?embed=1&theme=sahara`
inside another app) and it wears the Sahara app's look: night purple, a dotted background,
chunky borders with hard shadows and a pixel font for headings. It's the same calendar with the
same events and sync; only the look changes. Mission Possible Pro's Sahara section shows Ezycal
this way. Without the parameter Ezycal looks exactly as before.

## Data
Saved in this browser. **Save backup** and **Load backup** (bottom of the page) move events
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
