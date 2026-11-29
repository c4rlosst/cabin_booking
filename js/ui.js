'use strict';

// Small helpers shared by the page modules. All text reaches the page through
// textContent or setAttribute, never through HTML parsing.
(function (CB) {
  function byId(id) {
    return document.getElementById(id);
  }

  // Builds an element. Attribute names starting with "on" are refused so that
  // handlers are always attached with addEventListener.
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      var value = attrs[key];
      if (value === null || value === undefined || value === false) {
        return;
      }
      if (/^on/i.test(key) || key === 'style' || key === 'href' || key === 'src') {
        throw new Error('Attribute not allowed: ' + key);
      }
      if (key === 'text') {
        node.textContent = value;
      } else if (key === 'class') {
        node.className = value;
      } else {
        node.setAttribute(key, value === true ? '' : String(value));
      }
    });
    (children || []).forEach(function (child) {
      if (child) {
        node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
      }
    });
    return node;
  }

  function clear(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  var announceTimer = null;

  // Shows a short result message and lets screen readers hear it; it clears itself.
  function announce(message) {
    var status = byId('status');
    status.textContent = message;
    window.clearTimeout(announceTimer);
    announceTimer = window.setTimeout(function () {
      status.textContent = '';
    }, 12000);
  }

  // Shows or clears the message under a field and marks the field invalid.
  function setError(input, errorNode, message) {
    errorNode.textContent = message || '';
    if (message) {
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.removeAttribute('aria-invalid');
    }
  }

  // Asks the owner to confirm. Resolves true only when they choose the confirm button.
  function confirmAction(opts) {
    return new Promise(function (resolve) {
      var dialog = byId('confirm-dialog');
      var ok = byId('confirm-ok');
      var cancel = byId('confirm-cancel');
      var settled = false;

      byId('confirm-title').textContent = opts.title;
      byId('confirm-message').textContent = opts.message;
      ok.textContent = opts.confirmLabel;
      cancel.textContent = opts.cancelLabel;
      ok.className = 'btn ' + (opts.danger ? 'btn-danger' : 'btn-primary');

      function done(result) {
        if (settled) {
          return;
        }
        settled = true;
        ok.removeEventListener('click', onOk);
        cancel.removeEventListener('click', onCancel);
        dialog.removeEventListener('cancel', onEscape);
        dialog.removeEventListener('close', onClosed);
        if (dialog.open) {
          dialog.close();
        }
        resolve(result);
      }
      function onOk() {
        done(true);
      }
      function onCancel() {
        done(false);
      }
      function onEscape(event) {
        event.preventDefault();
        done(false);
      }
      // A close event from an earlier confirmation can arrive late; only act if this one is shut.
      function onClosed() {
        if (!dialog.open) {
          done(false);
        }
      }

      ok.addEventListener('click', onOk);
      cancel.addEventListener('click', onCancel);
      dialog.addEventListener('cancel', onEscape);
      dialog.addEventListener('close', onClosed);
      dialog.showModal();
      cancel.focus();
    });
  }

  // Hands a text file to the browser's download.
  function download(filename, text, type) {
    var blob = new Blob([text], { type: type || 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function todayStamp() {
    return CB.dates.format(CB.dates.today());
  }

  function plural(count, singular, pluralWord) {
    return count + ' ' + (count === 1 ? singular : pluralWord);
  }

  CB.ui = {
    byId: byId,
    el: el,
    clear: clear,
    announce: announce,
    setError: setError,
    confirm: confirmAction,
    download: download,
    todayStamp: todayStamp,
    plural: plural
  };
}(window.CB = window.CB || {}));
