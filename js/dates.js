'use strict';

// Calendar dates are handled as whole day numbers (days since 1970-01-01) built
// with Date.UTC, so local time zones and daylight saving can never shift a night.
(function (CB) {
  var DAY_MS = 86400000;
  var MIN_YEAR = 2000;
  var MAX_YEAR = 2100;
  var ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  var WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function pad(n, width) {
    var s = String(n);
    while (s.length < width) {
      s = '0' + s;
    }
    return s;
  }

  function fromParts(year, month, day) {
    return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
  }

  function toParts(dayNumber) {
    var d = new Date(dayNumber * DAY_MS);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
  }

  // Returns a day number, or null when the text is not a real date in range.
  function parse(iso) {
    if (typeof iso !== 'string') {
      return null;
    }
    var m = ISO_PATTERN.exec(iso);
    if (!m) {
      return null;
    }
    var year = Number(m[1]);
    var month = Number(m[2]);
    var day = Number(m[3]);
    if (year < MIN_YEAR || year > MAX_YEAR) {
      return null;
    }
    var dayNumber = fromParts(year, month, day);
    var back = toParts(dayNumber);
    // Round-tripping rejects dates such as 2026-02-30 that Date.UTC would roll over.
    if (back.year !== year || back.month !== month || back.day !== day) {
      return null;
    }
    return dayNumber;
  }

  function format(dayNumber) {
    var p = toParts(dayNumber);
    return pad(p.year, 4) + '-' + pad(p.month, 2) + '-' + pad(p.day, 2);
  }

  // Today according to the device clock, as the calendar date the owner sees.
  function today() {
    var now = new Date();
    return fromParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  function weekday(dayNumber) {
    return new Date(dayNumber * DAY_MS).getUTCDay();
  }

  function daysInMonth(year, month) {
    return fromParts(year, month + 1, 1) - fromParts(year, month, 1);
  }

  function monthStart(year, month) {
    return fromParts(year, month, 1);
  }

  function monthName(month) {
    return MONTHS[month - 1];
  }

  function weekdayName(dayNumber) {
    return WEEKDAYS[weekday(dayNumber)];
  }

  // "5 Jun" or "5 Jun 2026".
  function label(dayNumber, withYear) {
    var p = toParts(dayNumber);
    var text = p.day + ' ' + MONTHS[p.month - 1].slice(0, 3);
    return withYear ? text + ' ' + p.year : text;
  }

  // "Fri 5 Jun 2026".
  function longLabel(dayNumber) {
    return weekdayName(dayNumber) + ' ' + label(dayNumber, true);
  }

  CB.dates = {
    MIN_YEAR: MIN_YEAR,
    MAX_YEAR: MAX_YEAR,
    parse: parse,
    format: format,
    today: today,
    weekday: weekday,
    weekdayName: weekdayName,
    toParts: toParts,
    fromParts: fromParts,
    daysInMonth: daysInMonth,
    monthStart: monthStart,
    monthName: monthName,
    label: label,
    longLabel: longLabel
  };
}(window.CB = window.CB || {}));
