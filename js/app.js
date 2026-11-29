'use strict';

// Wires the page modules together and reacts to changes in the stored data.
(function (CB) {
  var ui = CB.ui;
  var store = CB.store;
  var dates = CB.dates;

  var shownNotice = null;
  var shownToday = null;

  function noticeButton(label, onClick) {
    var button = ui.el('button', { type: 'button', class: 'btn', text: label });
    button.addEventListener('click', onClick);
    return button;
  }

  function onStartFresh() {
    ui.confirm({
      title: 'Erase the damaged data and start fresh?',
      message: 'The data saved on this device could not be read. Starting fresh deletes it and begins with no rooms or ' +
        'bookings. This cannot be undone, so download the damaged data first if you want a copy.',
      confirmLabel: 'Erase and start fresh',
      cancelLabel: 'Keep damaged data',
      danger: true
    }).then(function (confirmed) {
      if (confirmed) {
        var result = store.startFresh();
        ui.announce(result.ok ? 'Started fresh with no rooms or bookings.' : result.error);
      }
    });
  }

  // The warning is only rebuilt when the problem changes, so screen readers hear it once.
  function renderNotices() {
    var problem = store.getProblem();
    var key = problem ? problem.kind : 'none';
    if (key === shownNotice) {
      return;
    }
    shownNotice = key;
    var box = ui.byId('notices');
    ui.clear(box);
    if (!problem) {
      return;
    }
    var children = [];
    if (problem.kind === 'corrupt') {
      children.push(ui.el('h2', { text: 'Saved bookings could not be read' }));
    } else {
      children.push(ui.el('h2', { text: 'Bookings will not be saved' }));
    }
    children.push(ui.el('p', { text: problem.message }));
    if (problem.details && problem.details.length > 0) {
      children.push(ui.el('ul', {}, problem.details.slice(0, 3).map(function (line) {
        return ui.el('li', { text: line });
      })));
    }
    if (problem.kind === 'corrupt') {
      children.push(ui.el('p', { text: 'To restore a backup, use Restore from backup file in the Backup section below.' }));
      children.push(ui.el('div', { class: 'button-row' }, [
        noticeButton('Download damaged data', function () {
          ui.download('cabin-bookings-damaged-' + ui.todayStamp() + '.txt', problem.raw, 'text/plain');
        }),
        noticeButton('Start fresh and erase it', onStartFresh)
      ]));
    }
    box.appendChild(ui.el('div', { class: 'notice', role: 'alert' }, children));
  }

  function renderAll() {
    renderNotices();
    document.body.setAttribute('data-locked', store.getMode() === 'locked' ? 'true' : 'false');
    shownToday = dates.today();
    CB.rooms.render();
    CB.chart.render();
    CB.finder.render();
    CB.upcoming.render();
    CB.backup.render();
  }

  function openForm(prefill, origin) {
    var opts = Object.assign({}, prefill, {
      onDone: function (saved, deleted) {
        var booking = saved || deleted;
        if (origin === 'chart' && booking) {
          CB.chart.focusCell(booking.roomId, dates.parse(booking.checkIn));
        }
      },
      onClose: function () {
        // Re-rendering can remove the element that opened the dialog, so land somewhere sensible.
        if (origin === 'finder' && document.activeElement === document.body) {
          ui.byId('finder-heading').focus();
        }
      }
    });
    CB.bookingForm.open(opts);
  }

  function onNewBooking() {
    var rooms = store.getState().rooms;
    var today = dates.today();
    openForm({
      roomId: rooms.length > 0 ? rooms[0].id : '',
      checkIn: dates.format(today),
      checkOut: dates.format(today + 1)
    }, 'header');
  }

  // After midnight or a long sleep, "today" has moved on.
  function onWake() {
    if (document.visibilityState === 'visible' && shownToday !== dates.today()) {
      renderAll();
    }
  }

  function init() {
    store.init();
    CB.rooms.init();
    CB.bookingForm.init();
    CB.backup.init();
    CB.chart.init({
      create: function (prefill) {
        openForm(prefill, 'chart');
      },
      edit: function (id) {
        openForm({ id: id }, 'chart');
      }
    });
    CB.finder.init({
      create: function (prefill) {
        openForm(prefill, 'finder');
      }
    });
    ui.byId('new-booking').addEventListener('click', onNewBooking);
    store.subscribe(renderAll);
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);
    renderAll();
    CB.chart.scrollToToday();
  }

  init();
}(window.CB = window.CB || {}));
