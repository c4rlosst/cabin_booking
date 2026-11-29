'use strict';

// The one definition of what a valid room, booking and saved data set look like.
// Form input, saved data and imported backups all pass through these checks.
(function (CB) {
  var VERSION = 1;
  var APP = 'cabin-booking';
  var LIMITS = {
    roomName: 60,
    guest: 100,
    contact: 100,
    note: 500,
    rooms: 50,
    bookings: 5000,
    importBytes: 5 * 1048576
  };
  var MAX_REPORTED_ERRORS = 6;

  var STATUSES = ['booked', 'hold', 'blocked'];
  var STATUS_LABELS = { booked: 'Booked', hold: 'On hold', blocked: 'Blocked' };

  var ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;
  // Control characters, plus the invisible bidirectional overrides that can make text
  // display in a different order than it was typed.
  var SINGLE_LINE_BAD = /[\u0000-\u001F\u007F‪-‮⁦-⁩]/;
  var MULTI_LINE_BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/;

  var ROOM_KEYS = ['id', 'name'];
  var BOOKING_KEYS = ['id', 'roomId', 'status', 'checkIn', 'checkOut', 'guest', 'contact', 'note'];
  var TOP_KEYS = ['app', 'version', 'rooms', 'bookings'];

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function hasExactKeys(obj, keys) {
    var own = Object.keys(obj);
    return own.length === keys.length && keys.every(function (k) {
      return Object.prototype.hasOwnProperty.call(obj, k);
    });
  }

  function shorten(text) {
    var s = String(text);
    return s.length > 40 ? s.slice(0, 40) + '...' : s;
  }

  // Trims and checks one text field. `name` is how the field is named in messages.
  function cleanText(value, name, max, multiline) {
    if (typeof value !== 'string') {
      return { error: name + ' must be text.' };
    }
    var text = value.trim();
    if (multiline) {
      text = text.replace(/\r\n?/g, '\n');
    }
    if (text.length > max) {
      return { error: name + ' is ' + text.length + ' characters. Shorten it to ' + max + ' or fewer.' };
    }
    if ((multiline ? MULTI_LINE_BAD : SINGLE_LINE_BAD).test(text)) {
      return { error: name + ' contains characters that cannot be saved. Remove them and try again.' };
    }
    return { value: text };
  }

  function validateRoomName(name, rooms, ignoreId) {
    var clean = cleanText(name, 'The room name', LIMITS.roomName, false);
    if (clean.error) {
      return { ok: false, error: clean.error };
    }
    if (clean.value === '') {
      return { ok: false, error: 'Enter a room name, for example "Cabin 1".' };
    }
    var lower = clean.value.toLowerCase();
    var clash = rooms.some(function (r) {
      return r.id !== ignoreId && r.name.toLowerCase() === lower;
    });
    if (clash) {
      return { ok: false, error: 'A room named "' + clean.value + '" already exists. Use a different name.' };
    }
    return { ok: true, value: clean.value };
  }

  // Checks every field of one booking. Returns the clean booking plus per-field errors.
  function checkBookingFields(input, roomIds) {
    var errors = {};
    var b = {};

    if (typeof input.id === 'string' && ID_PATTERN.test(input.id)) {
      b.id = input.id;
    } else {
      errors.id = 'The booking has no valid id.';
    }

    if (typeof input.roomId === 'string' && roomIds[input.roomId] === true) {
      b.roomId = input.roomId;
    } else {
      errors.roomId = 'Choose a room from the list.';
    }

    if (STATUSES.indexOf(input.status) !== -1) {
      b.status = input.status;
    } else {
      errors.status = 'Choose Booked, On hold or Blocked.';
    }

    var inDay = CB.dates.parse(input.checkIn);
    var outDay = CB.dates.parse(input.checkOut);
    if (inDay === null) {
      errors.checkIn = 'Enter a check-in date between ' + CB.dates.MIN_YEAR + ' and ' + CB.dates.MAX_YEAR + '.';
    } else {
      b.checkIn = input.checkIn;
    }
    if (outDay === null) {
      errors.checkOut = 'Enter a check-out date between ' + CB.dates.MIN_YEAR + ' and ' + CB.dates.MAX_YEAR + '.';
    } else {
      b.checkOut = input.checkOut;
    }
    if (inDay !== null && outDay !== null && outDay <= inDay) {
      errors.checkOut = 'Check-out must be after check-in. For a one-night stay, choose the next day.';
    }

    var guest = cleanText(input.guest === undefined ? '' : input.guest, 'The guest name', LIMITS.guest, false);
    if (guest.error) {
      errors.guest = guest.error;
    } else if (guest.value === '' && (b.status === 'booked' || b.status === 'hold')) {
      errors.guest = 'Enter the guest name. It is required for Booked and On hold stays.';
    } else {
      b.guest = guest.value;
    }

    var contact = cleanText(input.contact === undefined ? '' : input.contact, 'The contact', LIMITS.contact, false);
    if (contact.error) {
      errors.contact = contact.error;
    } else {
      b.contact = contact.value;
    }

    var note = cleanText(input.note === undefined ? '' : input.note, 'The note', LIMITS.note, true);
    if (note.error) {
      errors.note = note.error;
    } else {
      b.note = note.value;
    }

    return { booking: b, errors: errors };
  }

  // Two stays in one room clash when each starts before the other ends. A check-in
  // on another stay's check-out day is fine. ISO dates compare correctly as text.
  function overlaps(a, b) {
    return a.roomId === b.roomId && a.checkIn < b.checkOut && b.checkIn < a.checkOut;
  }

  function findConflict(bookings, candidate) {
    for (var i = 0; i < bookings.length; i += 1) {
      if (bookings[i].id !== candidate.id && overlaps(bookings[i], candidate)) {
        return bookings[i];
      }
    }
    return null;
  }

  function conflictMessage(conflict, room) {
    var d = CB.dates;
    var who = STATUS_LABELS[conflict.status] + (conflict.guest ? ' for ' + conflict.guest : '');
    return room.name + ' is already ' + who + ' from ' +
      d.label(d.parse(conflict.checkIn), true) + ' to ' + d.label(d.parse(conflict.checkOut), true) +
      '. Choose a check-in on or after ' + d.label(d.parse(conflict.checkOut), true) +
      ', or a check-out on or before ' + d.label(d.parse(conflict.checkIn), true) + '.';
  }

  // Full check of a booking being saved from the form.
  function validateBooking(input, rooms, bookings) {
    var roomIds = Object.create(null);
    rooms.forEach(function (r) {
      roomIds[r.id] = true;
    });
    var result = checkBookingFields(isPlainObject(input) ? input : {}, roomIds);
    var errors = result.errors;
    var conflict = null;

    if (Object.keys(errors).length === 0) {
      conflict = findConflict(bookings, result.booking);
      if (conflict) {
        var room = rooms.filter(function (r) {
          return r.id === conflict.roomId;
        })[0];
        errors.dates = conflictMessage(conflict, room);
      }
    }
    if (Object.keys(errors).length > 0) {
      return { ok: false, errors: errors, conflict: conflict };
    }
    return { ok: true, booking: result.booking };
  }

  function addError(errors, message) {
    if (errors.length < MAX_REPORTED_ERRORS) {
      errors.push(message);
    } else if (errors.length === MAX_REPORTED_ERRORS) {
      errors.push('There are more problems. Fix these first and try again.');
    }
  }

  // Validates a whole data set (saved data or an imported backup). On success
  // returns a fresh copy built only from known fields.
  function validateData(raw) {
    var errors = [];
    var rooms = [];
    var bookings = [];

    if (!isPlainObject(raw)) {
      return { ok: false, errors: ['This is not a booking backup. It must be a JSON object with rooms and bookings.'] };
    }
    Object.keys(raw).forEach(function (key) {
      if (TOP_KEYS.indexOf(key) === -1) {
        addError(errors, 'Unexpected field "' + shorten(key) + '".');
      }
    });
    if (raw.app !== undefined && raw.app !== APP) {
      addError(errors, 'This file was not made by this app.');
    }
    if (raw.version !== VERSION) {
      addError(errors, 'This file uses data version ' + shorten(raw.version) + '. This app reads version ' + VERSION + '.');
    }
    if (!Array.isArray(raw.rooms) || !Array.isArray(raw.bookings)) {
      addError(errors, 'The file must contain a "rooms" list and a "bookings" list.');
      return { ok: false, errors: errors };
    }
    if (raw.rooms.length > LIMITS.rooms) {
      addError(errors, 'There are ' + raw.rooms.length + ' rooms. The limit is ' + LIMITS.rooms + '.');
    }
    if (raw.bookings.length > LIMITS.bookings) {
      addError(errors, 'There are ' + raw.bookings.length + ' bookings. The limit is ' + LIMITS.bookings + '.');
    }
    if (errors.length > 0) {
      return { ok: false, errors: errors };
    }

    // Prototype-less maps, so keys such as "constructor" are ordinary names.
    var roomIds = Object.create(null);
    var roomNames = Object.create(null);
    raw.rooms.forEach(function (r, i) {
      var where = 'Room ' + (i + 1) + ': ';
      if (!isPlainObject(r) || !hasExactKeys(r, ROOM_KEYS)) {
        addError(errors, where + 'it must have exactly an id and a name.');
        return;
      }
      if (typeof r.id !== 'string' || !ID_PATTERN.test(r.id)) {
        addError(errors, where + 'the id is missing or not valid.');
        return;
      }
      if (roomIds[r.id]) {
        addError(errors, where + 'the id is used twice.');
        return;
      }
      var name = cleanText(r.name, 'The room name', LIMITS.roomName, false);
      if (name.error || name.value === '') {
        addError(errors, where + (name.error || 'the name is empty.'));
        return;
      }
      if (roomNames[name.value.toLowerCase()]) {
        addError(errors, where + 'the name "' + name.value + '" is used twice.');
        return;
      }
      roomIds[r.id] = true;
      roomNames[name.value.toLowerCase()] = true;
      rooms.push({ id: r.id, name: name.value });
    });

    var bookingIds = Object.create(null);
    raw.bookings.forEach(function (b, i) {
      var where = 'Booking ' + (i + 1) + ': ';
      if (!isPlainObject(b) || !hasExactKeys(b, BOOKING_KEYS)) {
        addError(errors, where + 'it does not have the expected fields.');
        return;
      }
      var checked = checkBookingFields(b, roomIds);
      var fields = Object.keys(checked.errors);
      if (fields.length > 0) {
        addError(errors, where + checked.errors[fields[0]]);
        return;
      }
      if (bookingIds[b.id]) {
        addError(errors, where + 'the id is used twice.');
        return;
      }
      bookingIds[b.id] = true;
      bookings.push(checked.booking);
    });

    if (errors.length === 0) {
      var byRoom = Object.create(null);
      bookings.forEach(function (b) {
        (byRoom[b.roomId] = byRoom[b.roomId] || []).push(b);
      });
      Object.keys(byRoom).forEach(function (roomId) {
        var list = byRoom[roomId].slice().sort(function (a, b) {
          return a.checkIn < b.checkIn ? -1 : a.checkIn > b.checkIn ? 1 : 0;
        });
        var latest = null;
        list.forEach(function (b) {
          if (latest && b.checkIn < latest.checkOut) {
            var room = rooms.filter(function (r) {
              return r.id === roomId;
            })[0];
            addError(errors, 'Overlapping bookings in ' + room.name + ': ' + latest.checkIn + ' to ' +
              latest.checkOut + ' and ' + b.checkIn + ' to ' + b.checkOut + '.');
          }
          if (!latest || b.checkOut > latest.checkOut) {
            latest = b;
          }
        });
      });
    }

    if (errors.length > 0) {
      return { ok: false, errors: errors };
    }
    return { ok: true, data: { version: VERSION, rooms: rooms, bookings: bookings } };
  }

  // Turns backup text into validated data, enforcing the size limit first.
  function parseBackupText(text) {
    if (typeof text !== 'string' || text.length > LIMITS.importBytes) {
      return { ok: false, errors: ['The file is larger than ' + (LIMITS.importBytes / 1048576) + ' MB, so it is not a booking backup.'] };
    }
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      return { ok: false, errors: ['The file is not valid JSON. Choose a backup file that was exported from this app.'] };
    }
    return validateData(parsed);
  }

  function serialize(data) {
    return JSON.stringify({
      app: APP,
      version: VERSION,
      rooms: data.rooms,
      bookings: data.bookings
    }, null, 2);
  }

  CB.schema = {
    VERSION: VERSION,
    LIMITS: LIMITS,
    STATUSES: STATUSES,
    STATUS_LABELS: STATUS_LABELS,
    validateRoomName: validateRoomName,
    validateBooking: validateBooking,
    validateData: validateData,
    parseBackupText: parseBackupText,
    serialize: serialize,
    findConflict: findConflict
  };
}(window.CB = window.CB || {}));
