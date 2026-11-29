'use strict';

// Check-ins and check-outs for the next 14 days, grouped by day.
(function (CB) {
  var ui = CB.ui;
  var store = CB.store;
  var dates = CB.dates;

  var DAYS_AHEAD = 14;

  function dayHeading(day, today) {
    if (day === today) {
      return 'Today, ' + dates.longLabel(day);
    }
    if (day === today + 1) {
      return 'Tomorrow, ' + dates.longLabel(day);
    }
    return dates.longLabel(day);
  }

  function collectEvents(today, lastDay) {
    var state = store.getState();
    var roomNames = Object.create(null);
    state.rooms.forEach(function (r) {
      roomNames[r.id] = r.name;
    });
    var events = [];
    state.bookings.forEach(function (b) {
      if (b.status === 'blocked') {
        return;
      }
      var inDay = dates.parse(b.checkIn);
      var outDay = dates.parse(b.checkOut);
      if (inDay >= today && inDay <= lastDay) {
        events.push({ day: inDay, kind: 'Check-in', order: 1, booking: b, room: roomNames[b.roomId] });
      }
      if (outDay >= today && outDay <= lastDay) {
        events.push({ day: outDay, kind: 'Check-out', order: 0, booking: b, room: roomNames[b.roomId] });
      }
    });
    // Within a day, check-outs come first, in the order the cleaner would need them.
    return events.sort(function (a, b) {
      return a.day - b.day || a.order - b.order || a.room.localeCompare(b.room);
    });
  }

  function render() {
    var today = dates.today();
    var lastDay = today + DAYS_AHEAD - 1;
    var box = ui.byId('upcoming-list');
    ui.clear(box);
    ui.byId('upcoming-range').textContent = 'From ' + dates.longLabel(today) + ' to ' +
      dates.longLabel(lastDay) + '. Blocked nights are not listed.';

    var events = collectEvents(today, lastDay);
    if (events.length === 0) {
      box.appendChild(ui.el('p', {
        class: 'empty',
        text: 'No check-ins or check-outs in the next 14 days. Use New booking or tap an open night on the chart to add one.'
      }));
      return;
    }

    var currentDay = null;
    var list = null;
    events.forEach(function (event) {
      if (event.day !== currentDay) {
        currentDay = event.day;
        box.appendChild(ui.el('h3', { text: dayHeading(event.day, today) }));
        list = ui.el('ul', { class: 'event-list' });
        box.appendChild(list);
      }
      var b = event.booking;
      var parts = [
        ui.el('span', { class: 'event-kind', text: event.kind }),
        ui.el('span', { text: b.guest }),
        ui.el('span', { class: 'event-room', text: event.room })
      ];
      if (b.status === 'hold') {
        parts.push(ui.el('span', { class: 'event-hold', text: 'On hold' }));
      }
      if (event.kind === 'Check-in' && b.contact) {
        parts.push(ui.el('span', { class: 'hint', text: b.contact }));
      }
      list.appendChild(ui.el('li', {}, parts));
    });
  }

  CB.upcoming = { render: render };
}(window.CB = window.CB || {}));
