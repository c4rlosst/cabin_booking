'use strict';

// Backup section: download everything as JSON, and restore from such a file.
(function (CB) {
  var ui = CB.ui;
  var store = CB.store;

  function showMessage(kind, text, details) {
    var box = ui.byId('backup-message');
    ui.clear(box);
    if (!text) {
      return;
    }
    var children = [ui.el('p', { text: text })];
    if (details && details.length > 0) {
      children.push(ui.el('ul', {}, details.map(function (line) {
        return ui.el('li', { text: line });
      })));
    }
    box.appendChild(ui.el('div', { class: 'message message-' + kind }, children));
  }

  function summary(data) {
    return ui.plural(data.rooms.length, 'room', 'rooms') + ' and ' +
      ui.plural(data.bookings.length, 'booking', 'bookings');
  }

  function onExport() {
    ui.download('cabin-bookings-' + ui.todayStamp() + '.json', CB.schema.serialize(store.getState()));
    showMessage('ok', 'Backup file downloaded with ' + summary(store.getState()) +
      '. Keep it somewhere safe, such as your email or cloud storage.');
  }

  function onFileChosen(event) {
    var input = event.target;
    var file = input.files && input.files[0];
    input.value = '';
    if (!file) {
      return;
    }
    if (file.size > CB.schema.LIMITS.importBytes) {
      showMessage('error', 'That file is too large to be a booking backup, so nothing was changed. ' +
        'Choose the .json file you downloaded from this page.');
      return;
    }
    var reader = new FileReader();
    reader.addEventListener('error', function () {
      showMessage('error', 'The file could not be read, so nothing was changed. Try choosing it again.');
    });
    reader.addEventListener('load', function () {
      var checked = CB.schema.parseBackupText(String(reader.result));
      if (!checked.ok) {
        showMessage('error', 'This backup was not restored and your current bookings are unchanged.', checked.errors);
        return;
      }
      confirmReplace(checked.data);
    });
    reader.readAsText(file);
  }

  function confirmReplace(data) {
    var now = store.getState();
    var locked = store.getMode() === 'locked';
    ui.confirm({
      title: 'Replace your bookings with this backup?',
      message: locked
        ? 'The backup has ' + summary(data) + '. It will replace the damaged data saved on this device. This cannot be undone.'
        : 'The backup has ' + summary(data) + '. You currently have ' + summary(now) +
          ', and they will be replaced. This cannot be undone.',
      confirmLabel: 'Replace with backup',
      cancelLabel: 'Keep current data',
      danger: true
    }).then(function (confirmed) {
      if (!confirmed) {
        showMessage('ok', 'Nothing was changed.');
        return;
      }
      var result = store.replaceAll(data);
      if (result.ok) {
        showMessage('ok', 'Backup restored: ' + summary(data) + '.');
        ui.announce('Backup restored.');
      } else {
        showMessage('error', result.error);
      }
    });
  }

  function updateAvailability() {
    ui.byId('export-backup').disabled = store.getMode() === 'locked';
  }

  function init() {
    ui.byId('export-backup').addEventListener('click', onExport);
    ui.byId('import-button').addEventListener('click', function () {
      ui.byId('import-file').click();
    });
    ui.byId('import-file').addEventListener('change', onFileChosen);
  }

  CB.backup = { init: init, render: updateAvailability };
}(window.CB = window.CB || {}));
