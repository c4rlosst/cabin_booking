'use strict';

// The booking dialog: create, edit and delete one booking.
(function (CB) {
  var ui = CB.ui;
  var store = CB.store;
  var dates = CB.dates;

  var FIELD_ORDER = ['roomId', 'status', 'checkIn', 'checkOut', 'guest', 'contact', 'note'];
  var current = null;

  function fieldNodes() {
    return {
      roomId: { input: ui.byId('b-room'), error: ui.byId('b-room-error') },
      status: { input: document.querySelector('input[name="b-status"]'), error: ui.byId('b-status-error') },
      checkIn: { input: ui.byId('b-checkin'), error: ui.byId('b-checkin-error') },
      checkOut: { input: ui.byId('b-checkout'), error: ui.byId('b-checkout-error') },
      guest: { input: ui.byId('b-guest'), error: ui.byId('b-guest-error') },
      contact: { input: ui.byId('b-contact'), error: ui.byId('b-contact-error') },
      note: { input: ui.byId('b-note'), error: ui.byId('b-note-error') }
    };
  }

  function selectedStatus() {
    var checked = document.querySelector('input[name="b-status"]:checked');
    return checked ? checked.value : '';
  }

  function setStatus(value) {
    Array.prototype.forEach.call(document.querySelectorAll('input[name="b-status"]'), function (radio) {
      radio.checked = radio.value === value;
    });
  }

  function clearErrors() {
    var nodes = fieldNodes();
    FIELD_ORDER.forEach(function (key) {
      ui.setError(nodes[key].input, nodes[key].error, '');
    });
    ui.byId('b-dates-error').textContent = '';
    ui.byId('b-checkin').removeAttribute('aria-invalid');
    ui.byId('b-checkout').removeAttribute('aria-invalid');
    var summary = ui.byId('booking-errors');
    ui.clear(summary);
    summary.hidden = true;
  }

  function updateHints() {
    var status = selectedStatus();
    ui.byId('b-guest-hint').textContent = status === 'blocked'
      ? 'Not needed for blocked nights'
      : 'Required';
    var inDay = dates.parse(ui.byId('b-checkin').value);
    var outDay = dates.parse(ui.byId('b-checkout').value);
    var nights = ui.byId('b-nights');
    if (inDay !== null && outDay !== null && outDay > inDay) {
      nights.textContent = ui.plural(outDay - inDay, 'night', 'nights') + ': ' +
        dates.longLabel(inDay) + ' to ' + dates.longLabel(outDay);
    } else {
      nights.textContent = '';
    }
  }

  function fillRooms(selectedId) {
    var select = ui.byId('b-room');
    ui.clear(select);
    store.getState().rooms.forEach(function (room) {
      var option = ui.el('option', { value: room.id, text: room.name });
      select.appendChild(option);
    });
    select.value = selectedId;
  }

  // Opens the dialog. `opts.id` edits that booking; otherwise `opts` pre-fills a new one.
  function open(opts) {
    var state = store.getState();
    var existing = null;
    if (opts.id) {
      existing = state.bookings.filter(function (b) {
        return b.id === opts.id;
      })[0] || null;
      if (!existing) {
        ui.announce('That booking no longer exists.');
        return;
      }
    }
    if (state.rooms.length === 0) {
      ui.announce('Add a room before creating a booking.');
      ui.byId('room-name').focus();
      return;
    }
    var source = existing || opts;
    current = { id: existing ? existing.id : null, opts: opts };

    clearErrors();
    fillRooms(source.roomId || state.rooms[0].id);
    setStatus(source.status || 'booked');
    ui.byId('b-checkin').value = source.checkIn || '';
    ui.byId('b-checkout').value = source.checkOut || '';
    ui.byId('b-guest').value = source.guest || '';
    ui.byId('b-contact').value = source.contact || '';
    ui.byId('b-note').value = source.note || '';
    ui.byId('booking-title').textContent = existing ? 'Edit booking' : 'New booking';
    ui.byId('b-delete').hidden = !existing;
    updateHints();
    ui.byId('booking-dialog').showModal();
  }

  function showErrors(errors) {
    var nodes = fieldNodes();
    var summary = ui.byId('booking-errors');
    ui.clear(summary);
    summary.appendChild(ui.el('p', { text: 'This booking was not saved. Fix these and save again:' }));
    var list = ui.el('ul');
    var firstInvalid = null;

    FIELD_ORDER.forEach(function (key) {
      if (errors[key]) {
        ui.setError(nodes[key].input, nodes[key].error, errors[key]);
        list.appendChild(ui.el('li', { text: errors[key] }));
        firstInvalid = firstInvalid || nodes[key].input;
      }
    });
    if (errors.dates) {
      ui.byId('b-dates-error').textContent = errors.dates;
      ui.byId('b-checkin').setAttribute('aria-invalid', 'true');
      ui.byId('b-checkout').setAttribute('aria-invalid', 'true');
      list.appendChild(ui.el('li', { text: errors.dates }));
      firstInvalid = firstInvalid || ui.byId('b-checkin');
    }
    if (errors.id) {
      list.appendChild(ui.el('li', { text: errors.id }));
    }
    summary.appendChild(list);
    summary.hidden = false;
    if (firstInvalid) {
      firstInvalid.focus();
    }
  }

  function onSubmit(event) {
    event.preventDefault();
    clearErrors();
    var input = {
      id: current.id || undefined,
      roomId: ui.byId('b-room').value,
      status: selectedStatus(),
      checkIn: ui.byId('b-checkin').value,
      checkOut: ui.byId('b-checkout').value,
      guest: ui.byId('b-guest').value,
      contact: ui.byId('b-contact').value,
      note: ui.byId('b-note').value
    };
    var result = store.saveBooking(input);
    if (!result.ok) {
      if (result.errors) {
        showErrors(result.errors);
      } else {
        showErrors({ id: result.error });
      }
      return;
    }
    var saved = result.booking;
    var room = store.getState().rooms.filter(function (r) {
      return r.id === saved.roomId;
    })[0];
    var who = saved.guest || CB.schema.STATUS_LABELS[saved.status];
    ui.announce('Saved: ' + who + ', ' + room.name + ', ' + dates.label(dates.parse(saved.checkIn)) +
      ' to ' + dates.label(dates.parse(saved.checkOut), true) + '.');
    var opts = current.opts;
    ui.byId('booking-dialog').close();
    if (opts.onDone) {
      opts.onDone(saved);
    }
  }

  function onDelete() {
    var booking = store.getState().bookings.filter(function (b) {
      return b.id === current.id;
    })[0];
    if (!booking) {
      return;
    }
    var room = store.getState().rooms.filter(function (r) {
      return r.id === booking.roomId;
    })[0];
    var who = booking.guest || CB.schema.STATUS_LABELS[booking.status];
    ui.confirm({
      title: 'Delete this booking?',
      message: who + ', ' + room.name + ', ' + dates.label(dates.parse(booking.checkIn)) + ' to ' +
        dates.label(dates.parse(booking.checkOut), true) + '. The nights become open again. This cannot be undone.',
      confirmLabel: 'Delete booking',
      cancelLabel: 'Keep booking',
      danger: true
    }).then(function (confirmed) {
      if (!confirmed) {
        return;
      }
      var result = store.deleteBooking(booking.id);
      if (!result.ok) {
        showErrors({ id: result.error });
        return;
      }
      ui.announce('Deleted the booking for ' + who + ' in ' + room.name + '.');
      var opts = current.opts;
      ui.byId('booking-dialog').close();
      if (opts.onDone) {
        opts.onDone(null, booking);
      }
    });
  }

  function onCheckInChange() {
    var inDay = dates.parse(ui.byId('b-checkin').value);
    var outDay = dates.parse(ui.byId('b-checkout').value);
    // A sensible default: one night, until the owner picks a later check-out.
    if (inDay !== null && (outDay === null || outDay <= inDay)) {
      ui.byId('b-checkout').value = dates.format(inDay + 1);
    }
    updateHints();
  }

  function init() {
    var dialog = ui.byId('booking-dialog');
    ui.byId('booking-form').addEventListener('submit', onSubmit);
    ui.byId('b-cancel').addEventListener('click', function () {
      dialog.close();
    });
    ui.byId('b-delete').addEventListener('click', onDelete);
    ui.byId('b-checkin').addEventListener('change', onCheckInChange);
    ui.byId('b-checkout').addEventListener('change', updateHints);
    Array.prototype.forEach.call(document.querySelectorAll('input[name="b-status"]'), function (radio) {
      radio.addEventListener('change', updateHints);
    });
    dialog.addEventListener('close', function () {
      // The event arrives after close() returns; ignore it if the dialog was reopened meanwhile.
      if (dialog.open) {
        return;
      }
      var opts = current && current.opts;
      current = null;
      if (opts && opts.onClose) {
        opts.onClose();
      }
    });
  }

  CB.bookingForm = { init: init, open: open };
}(window.CB = window.CB || {}));
