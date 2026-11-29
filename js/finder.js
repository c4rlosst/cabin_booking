'use strict';

// Open-date finder: the earliest runs of free nights per room within 12 months.
(function (CB) {
  var ui = CB.ui;
  var store = CB.store;
  var dates = CB.dates;

  var MAX_PER_ROOM = 3;
  var last = null;     // { nights, start } of the latest search, re-run when bookings change
  var handlers = {};

  function plusOneYear(day) {
    var p = dates.toParts(day);
    return dates.fromParts(p.year + 1, p.month, p.day);
  }

  // Free runs of at least `nights` for one room, each reported once at its earliest start.
  function findOpenings(roomId, nights, startDay, limitDay) {
    var stays = store.getState().bookings.filter(function (b) {
      return b.roomId === roomId;
    }).map(function (b) {
      return { inDay: dates.parse(b.checkIn), outDay: dates.parse(b.checkOut) };
    }).sort(function (a, b) {
      return a.inDay - b.inDay;
    });
    var found = [];
    var cursor = startDay;

    function consider(gapEnd) {
      if (found.length < MAX_PER_ROOM && cursor + nights <= Math.min(gapEnd, limitDay)) {
        found.push({
          checkIn: cursor,
          checkOut: cursor + nights,
          freeUntil: gapEnd <= limitDay ? gapEnd : null
        });
      }
    }

    for (var i = 0; i < stays.length && cursor < limitDay; i += 1) {
      if (stays[i].outDay <= cursor) {
        continue;
      }
      consider(stays[i].inDay);
      cursor = Math.max(cursor, stays[i].outDay);
    }
    if (cursor < limitDay) {
      consider(Infinity);
    }
    return found;
  }

  function renderResults(search, announce) {
    var box = ui.byId('finder-results');
    var rooms = store.getState().rooms;
    ui.clear(box);

    if (!search) {
      box.appendChild(ui.el('p', { class: 'empty', text: 'Enter how many nights you need and choose Find open dates. The earliest openings in each room will be listed here.' }));
      return;
    }
    if (rooms.length === 0) {
      box.appendChild(ui.el('p', { class: 'empty', text: 'There are no rooms to search. Add a room under Rooms first.' }));
      return;
    }

    var limitDay = plusOneYear(search.start);
    var total = 0;
    var nightsText = ui.plural(search.nights, 'night', 'nights');
    box.appendChild(ui.el('p', {
      class: 'hint',
      text: 'Earliest openings for ' + nightsText + ', searching from ' + dates.longLabel(search.start) +
        ' to ' + dates.longLabel(limitDay) + '. Holds and blocked nights count as taken.'
    }));

    rooms.forEach(function (room) {
      var openings = findOpenings(room.id, search.nights, search.start, limitDay);
      total += openings.length;
      var block = ui.el('div', { class: 'finder-room' }, [
        ui.el('h3', { text: room.name })
      ]);
      if (openings.length === 0) {
        block.appendChild(ui.el('p', { class: 'hint', text: 'No opening of ' + nightsText + ' in a row. Try fewer nights.' }));
      } else {
        var list = ui.el('ul', { class: 'finder-list' });
        openings.forEach(function (o) {
          var button = ui.el('button', {
            type: 'button',
            class: 'btn',
            'aria-label': 'Book these dates: ' + room.name + ', ' + dates.label(o.checkIn) + ' to ' + dates.label(o.checkOut, true),
            text: 'Book these dates'
          });
          button.addEventListener('click', function () {
            handlers.create({
              roomId: room.id,
              checkIn: dates.format(o.checkIn),
              checkOut: dates.format(o.checkOut)
            });
          });
          var until = o.freeUntil === null
            ? 'Nothing else is booked after this in the search period.'
            : 'Free until check-out on ' + dates.longLabel(o.freeUntil) + '.';
          list.appendChild(ui.el('li', {}, [
            ui.el('p', { class: 'finder-dates' }, [
              ui.el('span', { text: dates.longLabel(o.checkIn) + ' to ' + dates.longLabel(o.checkOut) })
            ]),
            ui.el('p', { class: 'hint', text: until }),
            button
          ]));
        });
        block.appendChild(list);
      }
      box.appendChild(block);
    });

    if (announce) {
      ui.announce(total === 0
        ? 'No room has ' + nightsText + ' open in a row.'
        : 'Found ' + ui.plural(total, 'opening', 'openings') + '.');
    }
  }

  function onSubmit(event) {
    event.preventDefault();
    var nightsInput = ui.byId('finder-nights');
    var startInput = ui.byId('finder-start');
    var nightsError = ui.byId('finder-nights-error');
    var startError = ui.byId('finder-start-error');
    var rawNights = nightsInput.value.trim();
    var nights = /^\d{1,3}$/.test(rawNights) ? Number(rawNights) : NaN;
    var start = dates.parse(startInput.value);
    var bad = null;

    ui.setError(nightsInput, nightsError, '');
    ui.setError(startInput, startError, '');
    if (!(nights >= 1 && nights <= 365)) {
      ui.setError(nightsInput, nightsError, 'Enter a whole number of nights from 1 to 365.');
      bad = nightsInput;
    }
    if (start === null) {
      ui.setError(startInput, startError, 'Choose the date to start looking from.');
      bad = bad || startInput;
    }
    if (bad) {
      bad.focus();
      return;
    }
    last = { nights: nights, start: start };
    renderResults(last, true);
  }

  function render() {
    renderResults(last, false);
  }

  function init(opts) {
    handlers = opts;
    ui.byId('finder-start').value = dates.format(dates.today());
    ui.byId('finder-form').addEventListener('submit', onSubmit);
  }

  CB.finder = { init: init, render: render };
}(window.CB = window.CB || {}));
