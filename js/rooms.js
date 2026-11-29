'use strict';

// The Rooms section: add, rename and remove rooms.
(function (CB) {
  var ui = CB.ui;
  var store = CB.store;
  var editingId = null;
  var pendingFocus = null;

  function roomBookingCount(roomId) {
    return store.getState().bookings.filter(function (b) {
      return b.roomId === roomId;
    }).length;
  }

  function onAdd(event) {
    event.preventDefault();
    var input = ui.byId('room-name');
    var errorNode = ui.byId('room-error');
    var result = store.addRoom(input.value);
    if (!result.ok) {
      ui.setError(input, errorNode, result.error);
      input.focus();
      return;
    }
    ui.setError(input, errorNode, '');
    input.value = '';
    ui.announce('Room added: ' + result.room.name + '.');
    input.focus();
  }

  function onRename(event, room) {
    event.preventDefault();
    var input = ui.byId('rename-input');
    var errorNode = ui.byId('rename-error');
    var result = store.renameRoom(room.id, input.value);
    if (!result.ok) {
      ui.setError(input, errorNode, result.error);
      input.focus();
      return;
    }
    editingId = null;
    pendingFocus = 'rename-' + room.id;
    render();
    ui.announce('Room renamed to ' + input.value.trim() + '.');
  }

  function onRemove(room) {
    var count = roomBookingCount(room.id);
    var consequence = count === 0
      ? 'It has no bookings.'
      : 'Its ' + ui.plural(count, 'booking', 'bookings') + ' will also be removed.';
    ui.confirm({
      title: 'Remove ' + room.name + '?',
      message: consequence + ' This cannot be undone. If you might want them back, download a backup file first.',
      confirmLabel: count === 0 ? 'Remove room' : 'Remove room and bookings',
      cancelLabel: 'Keep room',
      danger: true
    }).then(function (confirmed) {
      if (!confirmed) {
        return;
      }
      var result = store.removeRoom(room.id);
      if (!result.ok) {
        ui.announce(result.error);
        return;
      }
      ui.announce(room.name + ' removed.');
      ui.byId('room-name').focus();
    });
  }

  function renderEditRow(room) {
    var input = ui.el('input', {
      id: 'rename-input',
      type: 'text',
      maxlength: CB.schema.LIMITS.roomName,
      value: room.name,
      autocomplete: 'off',
      'aria-describedby': 'rename-error'
    });
    var form = ui.el('form', { class: 'room-edit', novalidate: true }, [
      ui.el('div', { class: 'field' }, [
        ui.el('label', { for: 'rename-input', text: 'New name for ' + room.name }),
        input,
        ui.el('p', { id: 'rename-error', class: 'error' })
      ]),
      ui.el('div', { class: 'button-row' }, [
        ui.el('button', { type: 'submit', class: 'btn btn-primary', text: 'Save name' }),
        ui.el('button', { type: 'button', class: 'btn', id: 'rename-cancel', text: 'Cancel rename' })
      ])
    ]);
    form.addEventListener('submit', function (event) {
      onRename(event, room);
    });
    form.querySelector('#rename-cancel').addEventListener('click', function () {
      editingId = null;
      pendingFocus = 'rename-' + room.id;
      render();
    });
    return form;
  }

  function renderRow(room) {
    var count = roomBookingCount(room.id);
    if (editingId === room.id) {
      return ui.el('li', { class: 'room-row' }, [renderEditRow(room)]);
    }
    var renameButton = ui.el('button', {
      type: 'button',
      class: 'btn',
      id: 'rename-' + room.id,
      'aria-label': 'Rename ' + room.name,
      text: 'Rename'
    });
    var removeButton = ui.el('button', {
      type: 'button',
      class: 'btn btn-danger-outline',
      'aria-label': 'Remove ' + room.name,
      text: 'Remove'
    });
    renameButton.addEventListener('click', function () {
      editingId = room.id;
      pendingFocus = 'rename-input';
      render();
    });
    removeButton.addEventListener('click', function () {
      onRemove(room);
    });
    return ui.el('li', { class: 'room-row' }, [
      ui.el('p', { class: 'room-label' }, [
        ui.el('span', { class: 'room-title', text: room.name }),
        ui.el('span', { class: 'hint', text: ui.plural(count, 'booking', 'bookings') })
      ]),
      ui.el('div', { class: 'button-row' }, [renameButton, removeButton])
    ]);
  }

  function render() {
    var rooms = store.getState().rooms;
    var list = ui.byId('rooms-list');
    ui.clear(list);
    if (editingId && !rooms.some(function (r) { return r.id === editingId; })) {
      editingId = null;
    }
    rooms.forEach(function (room) {
      list.appendChild(renderRow(room));
    });
    ui.byId('rooms-empty').hidden = rooms.length > 0;
    if (pendingFocus) {
      var target = ui.byId(pendingFocus);
      pendingFocus = null;
      if (target) {
        target.focus();
      }
    }
  }

  function init() {
    ui.byId('room-form').addEventListener('submit', onAdd);
  }

  CB.rooms = { init: init, render: render };
}(window.CB = window.CB || {}));
