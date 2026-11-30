<p align="center">
  <img src="branding/icon.svg" width="128" alt="Cabin bookings app icon">
</p>

<h1 align="center">Cabin bookings</h1>

<p align="center">
  See which nights are open and book them without double-booking.<br>
  Built for a small Airbnb or BnB owner, stored on your device.
</p>

<p align="center">
  <a href="https://c4rlosst.github.io/cabin_booking/"><b>Open the app →</b></a>
</p>

<p align="center">
  <img src="docs/screenshots/chart-desktop.png" width="900" alt="Booking chart for June 2026 with four rooms, stays shown as slanted bars, and today marked in red">
</p>

<p align="center">
  <img src="docs/screenshots/chart-phone.png" width="176" alt="Booking chart on a phone">
  <img src="docs/screenshots/new-booking-phone.png" width="176" alt="New booking form opened by tapping an open night">
  <img src="docs/screenshots/overlap-phone.png" width="176" alt="An overlapping booking rejected, naming the booking in the way">
  <img src="docs/screenshots/finder-phone.png" width="176" alt="Open-date finder listing the earliest openings in each room">
  <img src="docs/screenshots/upcoming-phone.png" width="176" alt="Check-ins and check-outs for the next 14 days">
</p>

The guests in the screenshots are made up.

## What it does

- **Rooms:** add, rename and remove. Removing a room also removes its bookings, after you confirm.
- **Nights:** each night is Open, Booked, On hold or Blocked (not for rent).
- **Booking chart:** one month at a time, rooms down the side, days across. Tap an open night to start a booking, tap a stay to edit it. Today is marked and each room shows how many nights are still open.
- **No double-booking:** a stay covers check-in up to, but not including, check-out, so a new guest can arrive on the day another leaves. Overlaps are rejected and the message says which booking is in the way.
- **Open-date finder:** enter a number of nights and a start date to see the earliest openings in each room over the next 12 months.
- **Next 14 days:** upcoming check-ins and check-outs in one list.
- **Backup:** download everything as a JSON file and restore it later. Restoring asks before it replaces anything.

## Your data

Everything is saved in your browser's local storage on the device you use. Nothing is sent anywhere: the page makes no network requests, and its Content-Security-Policy blocks them.

- Each phone or laptop has its own separate bookings. There is no sync. To move bookings between devices, download a backup on one and restore it on the other.
- Clearing browser data deletes the bookings, so keep a backup file somewhere safe. The file contains guest names and contact details, so keep it private.
- If the saved data is ever unreadable, the app says so and leaves it untouched until you choose to restore a backup or start fresh.

## Run it yourself

Open `index.html` in a browser. It works offline with no server, build step or install. Or put the folder on any static web host.

## How it's built

Plain HTML, CSS and JavaScript with no framework or dependencies. The two typefaces, Barlow Semi Condensed and Atkinson Hyperlegible, are stored in `fonts/` so they work offline.

| Path | What it holds |
|---|---|
| `index.html`, `css/styles.css` | The page and its styles |
| `js/dates.js` | Calendar dates as whole days, so time zones can never shift a night |
| `js/schema.js` | The one definition of valid rooms, bookings and backups |
| `js/store.js` | Saving, loading and damaged-data handling |
| `js/chart.js`, `js/finder.js`, `js/upcoming.js` | The chart, the open-date finder and the 14-day list |
| `js/rooms.js`, `js/booking-form.js`, `js/backup.js`, `js/ui.js`, `js/app.js` | The rest of the page |

It was tested in Chrome, at phone and desktop widths. Other browsers have not been tested yet.
