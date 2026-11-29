'use strict';

// The booking chart: one month, rooms as rows, days as columns. A stay is drawn
// from midday on check-in day to midday on check-out day, so a same-day turnover
// shows as two bars that meet in one column.
(function (CB) {
  var ui = CB.ui;
  var store = CB.store;
  var dates = CB.dates;

  var view = { year: 0, month: 0 };
  var handlers = {};
  var roving = null;   // { roomId, day } of the cell that holds the tab stop
  var cellIndex = {};  // "roomId|day" -> cell element for the month on screen

  function cellKey(roomId, day) {
    return roomId + '|' + day;
  }

  function monthFirstDay() {
    return dates.monthStart(view.year, view.month);
  }

  function setMonth(year, month) {
    while (month < 1) {
      month += 12;
      year -= 1;
    }
    while (month > 12) {
      month -= 12;
      year += 1;
    }
    if (year < dates.MIN_YEAR || year > dates.MAX_YEAR) {
      ui.announce('The chart only covers ' + dates.MIN_YEAR + ' to ' + dates.MAX_YEAR + '.');
      return false;
    }
    view.year = year;
    view.month = month;
    return true;
  }

  function staysForRoom(roomId) {
    return store.getState().bookings.filter(function (b) {
      return b.roomId === roomId;
    });
  }

  function stayCovering(roomId, day) {
    var iso = dates.format(day);
    return staysForRoom(roomId).filter(function (b) {
      return b.checkIn <= iso && iso < b.checkOut;
    })[0] || null;
  }

  function stayEndingOn(roomId, day) {
    var iso = dates.format(day);
    return staysForRoom(roomId).filter(function (b) {
      return b.checkOut === iso;
    })[0] || null;
  }

  // Text on the bar. Holds and blocks start with a short status word because they are
  // also set apart by pattern, never by colour alone.
  function stayText(stay) {
    if (stay.status === 'booked') {
      return stay.guest;
    }
    if (stay.status === 'hold') {
      return 'Hold: ' + stay.guest;
    }
    return stay.note ? 'Blocked: ' + stay.note : 'Blocked';
  }

  function cellLabel(room, day, stay) {
    var base = room.name + ', ' + dates.longLabel(day) + ', ';
    if (!stay) {
      return base + 'open night. Press Enter to start a booking.';
    }
    var who = CB.schema.STATUS_LABELS[stay.status] + (stay.guest ? ', ' + stay.guest : '');
    return base + who + ', ' + dates.label(dates.parse(stay.checkIn)) + ' to ' +
      dates.label(dates.parse(stay.checkOut), true) + '. Press Enter to edit.';
  }

  // Open nights from today to the end of the shown month, or 0 for a month that is over.
  function openNightsLeft(coverage, firstDay, days, today) {
    var count = 0;
    for (var i = 0; i < days; i += 1) {
      if (firstDay + i >= today && !coverage[i]) {
        count += 1;
      }
    }
    return count;
  }

  function buildStay(stay, firstDay, days) {
    var startPos = dates.parse(stay.checkIn) - firstDay + 0.5;
    var endPos = dates.parse(stay.checkOut) - firstDay + 0.5;
    var clippedStart = startPos < 0;
    var clippedEnd = endPos > days;
    if (clippedStart) {
      startPos = 0;
    }
    if (clippedEnd) {
      endPos = days;
    }
    var cls = 'stay stay-' + stay.status + (clippedStart ? ' is-clipped-start' : '') +
      (clippedEnd ? ' is-clipped-end' : '');
    var bar = ui.el('div', { class: cls, 'aria-hidden': 'true' }, [
      ui.el('span', { class: 'stay-text', text: stayText(stay) })
    ]);
    // A 2px gap at each end keeps back-to-back stays visibly separate.
    var gapStart = clippedStart ? 0 : 2;
    var gapEnd = clippedEnd ? 0 : 2;
    bar.style.left = 'calc(' + (startPos / days * 100) + '% + ' + gapStart + 'px)';
    bar.style.width = 'calc(' + ((endPos - startPos) / days * 100) + '% - ' + (gapStart + gapEnd) + 'px)';
    return bar;
  }

  function buildRoomRow(room, firstDay, days, today) {
    var stays = staysForRoom(room.id);
    var coverage = [];
    var i;
    for (i = 0; i < days; i += 1) {
      coverage.push(null);
    }
    stays.forEach(function (stay) {
      var from = Math.max(dates.parse(stay.checkIn), firstDay);
      var to = Math.min(dates.parse(stay.checkOut) - 1, firstDay + days - 1);
      for (var d = from; d <= to; d += 1) {
        coverage[d - firstDay] = stay;
      }
    });

    var monthOver = firstDay + days <= today;
    var left = monthOver ? 'Past month' : ui.plural(openNightsLeft(coverage, firstDay, days, today), 'night', 'nights') + ' open';
    var header = ui.el('div', { class: 'room-cell', role: 'rowheader' }, [
      ui.el('span', { class: 'room-name', text: room.name }),
      ui.el('span', { class: 'room-open', text: left })
    ]);

    var cells = ui.el('div', { class: 'cells', role: 'presentation' });
    for (i = 0; i < days; i += 1) {
      var day = firstDay + i;
      var stay = coverage[i];
      var cls = 'day-cell' + (stay ? ' is-taken' : ' is-open') + (day === today ? ' is-today' : '') +
        (day < today ? ' is-past' : '');
      var cell = ui.el('div', {
        class: cls,
        role: 'gridcell',
        tabindex: '-1',
        'data-room': room.id,
        'data-day': day,
        'aria-label': cellLabel(room, day, stay)
      });
      cellIndex[cellKey(room.id, day)] = cell;
      cells.appendChild(cell);
    }
    stays.forEach(function (stay) {
      var inDay = dates.parse(stay.checkIn);
      var outDay = dates.parse(stay.checkOut);
      if (outDay >= firstDay && inDay < firstDay + days) {
        cells.appendChild(buildStay(stay, firstDay, days));
      }
    });
    return ui.el('div', { class: 'chart-row', role: 'row' }, [header, cells]);
  }

  function buildHeadRow(firstDay, days, today) {
    var cells = ui.el('div', { class: 'cells', role: 'presentation' });
    for (var i = 0; i < days; i += 1) {
      var day = firstDay + i;
      var isToday = day === today;
      var head = ui.el('div', {
        class: 'day-head' + (isToday ? ' is-today' : '') + (dates.weekday(day) === 0 || dates.weekday(day) === 6 ? ' is-weekend' : ''),
        role: 'columnheader',
        'aria-label': dates.longLabel(day) + (isToday ? ', today' : '')
      }, [
        ui.el('span', { class: 'dow', text: dates.weekdayName(day) }),
        ui.el('span', { class: 'dom', text: String(dates.toParts(day).day) }),
        isToday ? ui.el('span', { class: 'today-mark', text: 'Today' }) : null
      ]);
      cells.appendChild(head);
    }
    return ui.el('div', { class: 'chart-row chart-head', role: 'row' }, [
      ui.el('div', { class: 'room-cell', role: 'columnheader', text: 'Room' }),
      cells
    ]);
  }

  function pickRovingCell() {
    var wanted = roving && cellIndex[cellKey(roving.roomId, roving.day)];
    if (wanted) {
      return wanted;
    }
    var today = dates.today();
    var rooms = store.getState().rooms;
    var firstDay = monthFirstDay();
    var day = today >= firstDay && today < firstDay + dates.daysInMonth(view.year, view.month) ? today : firstDay;
    return cellIndex[cellKey(rooms[0].id, day)];
  }

  function render() {
    var root = ui.byId('chart');
    var scroller = ui.byId('chart-scroll');
    var scrollLeft = scroller.scrollLeft;
    var rooms = store.getState().rooms;
    var firstDay = monthFirstDay();
    var days = dates.daysInMonth(view.year, view.month);
    var today = dates.today();

    ui.clear(root);
    cellIndex = {};
    var monthLabel = dates.monthName(view.month) + ' ' + view.year;
    ui.byId('chart-month').textContent = monthLabel;
    ui.byId('chart-prev').disabled = view.year === dates.MIN_YEAR && view.month === 1;
    ui.byId('chart-next').disabled = view.year === dates.MAX_YEAR && view.month === 12;

    if (rooms.length === 0) {
      root.removeAttribute('role');
      root.removeAttribute('aria-label');
      root.style.removeProperty('--days');
      var addButton = ui.el('button', { type: 'button', class: 'btn btn-primary', text: 'Add your first room' });
      addButton.addEventListener('click', function () {
        ui.byId('room-name').focus();
      });
      root.appendChild(ui.el('div', { class: 'empty' }, [
        ui.el('p', { text: 'There are no rooms to show yet. Add a room, such as "Cabin 1", and its nights will appear here as open.' }),
        addButton
      ]));
      return;
    }

    root.setAttribute('role', 'grid');
    root.setAttribute('aria-label', 'Booking chart for ' + monthLabel + '. Rooms down the side, days across.');
    root.style.setProperty('--days', String(days));
    root.appendChild(buildHeadRow(firstDay, days, today));
    rooms.forEach(function (room) {
      root.appendChild(buildRoomRow(room, firstDay, days, today));
    });
    pickRovingCell().setAttribute('tabindex', '0');
    scroller.scrollLeft = scrollLeft;
  }

  // Brings today's column into view when the shown month contains it.
  function scrollToToday() {
    var scroller = ui.byId('chart-scroll');
    var head = document.querySelector('#chart .day-head.is-today');
    if (!head) {
      scroller.scrollLeft = 0;
      return;
    }
    var headBox = head.getBoundingClientRect();
    var scrollBox = scroller.getBoundingClientRect();
    var centre = headBox.left - scrollBox.left + scroller.scrollLeft + headBox.width / 2;
    scroller.scrollLeft = Math.max(0, centre - scroller.clientWidth / 2);
  }

  function goToMonth(year, month, scrollMode) {
    if (!setMonth(year, month)) {
      return false;
    }
    render();
    if (scrollMode === 'today') {
      scrollToToday();
    } else if (scrollMode === 'start') {
      ui.byId('chart-scroll').scrollLeft = 0;
    }
    return true;
  }

  function focusCell(roomId, day) {
    var parts = dates.toParts(day);
    if (parts.year !== view.year || parts.month !== view.month) {
      if (!goToMonth(parts.year, parts.month, 'keep')) {
        return;
      }
    }
    var cell = cellIndex[cellKey(roomId, day)];
    if (!cell) {
      return;
    }
    var old = document.querySelector('#chart [role="gridcell"][tabindex="0"]');
    if (old && old !== cell) {
      old.setAttribute('tabindex', '-1');
    }
    cell.setAttribute('tabindex', '0');
    roving = { roomId: roomId, day: day };
    cell.focus();
    if (cell.scrollIntoView) {
      cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function activate(cell, clientX) {
    var roomId = cell.getAttribute('data-room');
    var day = Number(cell.getAttribute('data-day'));
    roving = { roomId: roomId, day: day };
    var stay = stayCovering(roomId, day);
    if (stay) {
      handlers.edit(stay.id);
      return;
    }
    // The left half of a check-out day still belongs to the stay that ends there.
    if (clientX !== undefined) {
      var rect = cell.getBoundingClientRect();
      var ending = stayEndingOn(roomId, day);
      if (ending && clientX < rect.left + rect.width / 2) {
        handlers.edit(ending.id);
        return;
      }
    }
    handlers.create({ roomId: roomId, checkIn: dates.format(day), checkOut: dates.format(day + 1) });
  }

  function onClick(event) {
    var cell = event.target.closest('[role="gridcell"]');
    if (cell) {
      activate(cell, event.clientX);
    }
  }

  function onFocusIn(event) {
    var cell = event.target.closest && event.target.closest('[role="gridcell"]');
    if (!cell) {
      return;
    }
    var old = document.querySelector('#chart [role="gridcell"][tabindex="0"]');
    if (old && old !== cell) {
      old.setAttribute('tabindex', '-1');
    }
    cell.setAttribute('tabindex', '0');
    roving = { roomId: cell.getAttribute('data-room'), day: Number(cell.getAttribute('data-day')) };
  }

  function onKeyDown(event) {
    var cell = event.target.closest && event.target.closest('[role="gridcell"]');
    if (!cell || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    var rooms = store.getState().rooms;
    var roomId = cell.getAttribute('data-room');
    var day = Number(cell.getAttribute('data-day'));
    var roomIndex = rooms.map(function (r) {
      return r.id;
    }).indexOf(roomId);
    var parts = dates.toParts(day);
    var target = null;

    switch (event.key) {
      case 'ArrowLeft':
        target = { roomId: roomId, day: day - 1 };
        break;
      case 'ArrowRight':
        target = { roomId: roomId, day: day + 1 };
        break;
      case 'ArrowUp':
        target = { roomId: rooms[Math.max(0, roomIndex - 1)].id, day: day };
        break;
      case 'ArrowDown':
        target = { roomId: rooms[Math.min(rooms.length - 1, roomIndex + 1)].id, day: day };
        break;
      case 'Home':
        target = { roomId: roomId, day: dates.monthStart(parts.year, parts.month) };
        break;
      case 'End':
        target = { roomId: roomId, day: dates.monthStart(parts.year, parts.month) + dates.daysInMonth(parts.year, parts.month) - 1 };
        break;
      case 'PageUp':
      case 'PageDown':
        var shift = event.key === 'PageUp' ? -1 : 1;
        var nextMonth = parts.month + shift;
        var nextYear = parts.year;
        if (nextMonth < 1) {
          nextMonth = 12;
          nextYear -= 1;
        } else if (nextMonth > 12) {
          nextMonth = 1;
          nextYear += 1;
        }
        if (nextYear >= dates.MIN_YEAR && nextYear <= dates.MAX_YEAR) {
          target = {
            roomId: roomId,
            day: dates.fromParts(nextYear, nextMonth, Math.min(parts.day, dates.daysInMonth(nextYear, nextMonth)))
          };
        }
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        activate(cell);
        return;
      default:
        return;
    }
    event.preventDefault();
    if (target) {
      var targetParts = dates.toParts(target.day);
      if (targetParts.year >= dates.MIN_YEAR && targetParts.year <= dates.MAX_YEAR) {
        focusCell(target.roomId, target.day);
      }
    }
  }

  // Called by the app; `opts.create(prefill)` and `opts.edit(id)` open the booking form.
  function init(opts) {
    handlers = opts;
    var now = dates.toParts(dates.today());
    setMonth(now.year, now.month);

    var root = ui.byId('chart');
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKeyDown);
    root.addEventListener('focusin', onFocusIn);

    ui.byId('chart-prev').addEventListener('click', function () {
      goToMonth(view.year, view.month - 1, 'start');
    });
    ui.byId('chart-next').addEventListener('click', function () {
      goToMonth(view.year, view.month + 1, 'start');
    });
    ui.byId('chart-today').addEventListener('click', function () {
      var t = dates.toParts(dates.today());
      goToMonth(t.year, t.month, 'today');
    });
  }

  CB.chart = {
    init: init,
    render: render,
    scrollToToday: scrollToToday,
    focusCell: focusCell
  };
}(window.CB = window.CB || {}));
