'use strict';

// Holds the rooms and bookings and keeps them in localStorage. Saved data is never
// overwritten unless it was read and validated first, or the owner chose to replace it.
(function (CB) {
  var KEY = 'cabinBooking.v1';
  var EMPTY = { version: CB.schema.VERSION, rooms: [], bookings: [] };

  // ready: loaded and saving. memory: storage unavailable, changes last until the
  // page closes. locked: saved data is damaged and is left untouched until the owner
  // restores a backup or chooses to start fresh.
  var mode = 'ready';
  var problem = null;
  var state = clone(EMPTY);
  var listeners = [];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function newId() {
    var bytes = new Uint8Array(8);
    window.crypto.getRandomValues(bytes);
    return Array.prototype.map.call(bytes, function (b) {
      return (b < 16 ? '0' : '') + b.toString(16);
    }).join('');
  }

  function getStorage() {
    try {
      return window.localStorage || null;
    } catch (e) {
      return null;
    }
  }

  function notify() {
    listeners.forEach(function (fn) {
      fn();
    });
  }

  function fail(message) {
    return { ok: false, error: message };
  }

  function readSaved() {
    var storage = getStorage();
    var raw;
    if (!storage) {
      return { kind: 'unavailable' };
    }
    try {
      raw = storage.getItem(KEY);
    } catch (e) {
      return { kind: 'unavailable' };
    }
    if (raw === null) {
      return { kind: 'empty' };
    }
    var checked;
    try {
      checked = CB.schema.validateData(JSON.parse(raw));
    } catch (e) {
      checked = { ok: false, errors: ['The saved text is not valid JSON.'] };
    }
    if (checked.ok) {
      return { kind: 'ok', data: checked.data };
    }
    return { kind: 'corrupt', raw: raw, errors: checked.errors };
  }

  function load() {
    var saved = readSaved();
    problem = null;
    mode = 'ready';
    state = clone(EMPTY);
    if (saved.kind === 'ok') {
      state = saved.data;
    } else if (saved.kind === 'unavailable') {
      mode = 'memory';
      problem = {
        kind: 'unavailable',
        message: 'This browser is not allowing the app to save on this device. You can still use it, but ' +
          'bookings will be lost when you close the page. Export a backup before you leave, or open the app in a ' +
          'normal (not private) browser window.'
      };
    } else if (saved.kind === 'corrupt') {
      mode = 'locked';
      problem = {
        kind: 'corrupt',
        message: 'The bookings saved on this device could not be read, so nothing has been changed or deleted. ' +
          'Download the saved data to keep a copy, then restore a backup or start fresh.',
        details: saved.errors,
        raw: saved.raw
      };
    }
  }

  // Applies a new data set: validates it, writes it, and only then adopts it.
  function commit(next) {
    if (mode === 'locked') {
      return fail('Saved data could not be read, so changes are paused. Restore a backup or start fresh first.');
    }
    var checked = CB.schema.validateData(next);
    if (!checked.ok) {
      return fail('These changes could not be saved: ' + checked.errors[0]);
    }
    if (mode === 'ready') {
      var storage = getStorage();
      try {
        storage.setItem(KEY, JSON.stringify(checked.data));
      } catch (e) {
        return fail('This device could not save your changes. Its storage may be full or blocked. ' +
          'Export a backup, free some space, and try again.');
      }
    }
    state = checked.data;
    notify();
    return { ok: true };
  }

  function addRoom(name) {
    var check = CB.schema.validateRoomName(name, state.rooms, null);
    if (!check.ok) {
      return fail(check.error);
    }
    var next = clone(state);
    var room = { id: newId(), name: check.value };
    next.rooms.push(room);
    var result = commit(next);
    if (result.ok) {
      result.room = room;
    }
    return result;
  }

  function renameRoom(id, name) {
    var check = CB.schema.validateRoomName(name, state.rooms, id);
    if (!check.ok) {
      return fail(check.error);
    }
    var next = clone(state);
    next.rooms.forEach(function (r) {
      if (r.id === id) {
        r.name = check.value;
      }
    });
    return commit(next);
  }

  // Removing a room also removes its bookings. The caller confirms with the owner first.
  function removeRoom(id) {
    var next = clone(state);
    next.rooms = next.rooms.filter(function (r) {
      return r.id !== id;
    });
    next.bookings = next.bookings.filter(function (b) {
      return b.roomId !== id;
    });
    return commit(next);
  }

  // Adds a booking, or replaces the one with the same id when `input.id` is set.
  function saveBooking(input) {
    var editing = Boolean(input && input.id);
    var candidate = Object.assign({}, input, { id: editing ? input.id : newId() });
    var exists = state.bookings.some(function (b) {
      return b.id === candidate.id;
    });
    if (editing && !exists) {
      return fail('That booking no longer exists. Close the form and reopen it from the chart.');
    }
    var check = CB.schema.validateBooking(candidate, state.rooms, state.bookings);
    if (!check.ok) {
      return { ok: false, errors: check.errors, error: 'Fix the highlighted fields and save again.' };
    }
    var next = clone(state);
    if (editing) {
      next.bookings = next.bookings.map(function (b) {
        return b.id === check.booking.id ? check.booking : b;
      });
    } else {
      next.bookings.push(check.booking);
    }
    var result = commit(next);
    if (result.ok) {
      result.booking = check.booking;
    }
    return result;
  }

  function deleteBooking(id) {
    var next = clone(state);
    next.bookings = next.bookings.filter(function (b) {
      return b.id !== id;
    });
    return commit(next);
  }

  // Replaces everything with a validated backup. Also the way out of a locked state.
  function replaceAll(data) {
    var checked = CB.schema.validateData(data);
    if (!checked.ok) {
      return { ok: false, error: checked.errors[0], errors: checked.errors };
    }
    var wasLocked = mode === 'locked';
    var oldProblem = problem;
    if (wasLocked) {
      // Unlock before committing so listeners see the final state; undo if saving fails.
      mode = 'ready';
      problem = null;
    }
    var result = commit(checked.data);
    if (!result.ok && wasLocked) {
      mode = 'locked';
      problem = oldProblem;
    }
    return result;
  }

  // Replaces damaged saved data with an empty set. The caller confirms first.
  function startFresh() {
    return replaceAll(clone(EMPTY));
  }

  // Another tab on this device changed the saved data: reload it rather than overwrite it
  // later. If it is no longer readable, the normal damaged-data handling takes over.
  function onStorageEvent(event) {
    if (mode === 'memory' || (event.key !== null && event.key !== KEY)) {
      return;
    }
    load();
    notify();
  }

  function init() {
    load();
    window.addEventListener('storage', onStorageEvent);
  }

  CB.store = {
    init: init,
    getState: function () {
      return state;
    },
    getMode: function () {
      return mode;
    },
    getProblem: function () {
      return problem;
    },
    subscribe: function (fn) {
      listeners.push(fn);
    },
    addRoom: addRoom,
    renameRoom: renameRoom,
    removeRoom: removeRoom,
    saveBooking: saveBooking,
    deleteBooking: deleteBooking,
    replaceAll: replaceAll,
    startFresh: startFresh
  };
}(window.CB = window.CB || {}));
