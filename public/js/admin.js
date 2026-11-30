(function () {
  'use strict';

  var KEY = 'gerpix_admin_key';
  var loginView = document.getElementById('login-view');
  var dashView = document.getElementById('dash-view');
  var loginAlert = document.getElementById('login-alert');
  var dashAlert = document.getElementById('dash-alert');
  var rowsEl = document.getElementById('rows');
  var emptyEl = document.getElementById('empty');
  var statsEl = document.getElementById('stats');
  var fSearch = document.getElementById('f-search');
  var fDomain = document.getElementById('f-domain');
  var fStatus = document.getElementById('f-status');
  var filtersReady = false;

  function getKey() { try { return sessionStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function setKey(v) { try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch (e) {} }

  function api(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ 'x-admin-key': getKey() }, opts.headers || {});
    return fetch('/api/admin' + path, opts);
  }

  function h(tag, props, children) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === 'class') n.className = props[k];
      else if (k === 'text') n.textContent = props[k];
      else n.setAttribute(k, props[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  function showLogin(msg) {
    dashView.hidden = true;
    loginView.hidden = false;
    loginAlert.hidden = !msg;
    loginAlert.textContent = msg || '';
  }

  function showDash() {
    loginView.hidden = true;
    dashView.hidden = false;
    load();
  }

  /* ----- Login ----- */
  document.getElementById('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    setKey(document.getElementById('pw').value);
    api('/ping').then(function (r) { return r.json().then(function (b) { return { r: r, b: b }; }); })
      .then(function (x) {
        if (x.r.ok) { document.getElementById('pw').value = ''; showDash(); }
        else { setKey(''); showLogin(x.b.message || 'Incorrect password.'); }
      })
      .catch(function () { setKey(''); showLogin('Could not reach the server.'); });
  });

  document.getElementById('logout-btn').addEventListener('click', function () { setKey(''); showLogin(''); });

  /* ----- Load data ----- */
  var timer;
  function debounceLoad() { clearTimeout(timer); timer = setTimeout(load, 300); }
  fSearch.addEventListener('input', debounceLoad);
  fDomain.addEventListener('change', load);
  fStatus.addEventListener('change', load);

  function qs() {
    var p = new URLSearchParams();
    if (fSearch.value.trim()) p.set('search', fSearch.value.trim());
    if (fDomain.value) p.set('domain', fDomain.value);
    if (fStatus.value) p.set('status', fStatus.value);
    var s = p.toString();
    return s ? '?' + s : '';
  }

  function load() {
    api('/registrations' + qs())
      .then(function (r) {
        if (r.status === 401 || r.status === 429) { return r.json().then(function (b) { setKey(''); showLogin(b.message); return null; }); }
        return r.json();
      })
      .then(function (data) {
        if (!data) return;
        if (!data.ok) { dashAlert.hidden = false; dashAlert.textContent = data.message || 'Could not load data.'; return; }
        dashAlert.hidden = true;
        if (!filtersReady) {
          data.domains.forEach(function (d) { fDomain.appendChild(h('option', { value: d, text: d })); });
          data.statuses.forEach(function (s) { fStatus.appendChild(h('option', { value: s, text: s })); });
          filtersReady = true;
        }
        renderStats(data);
        renderRows(data);
      })
      .catch(function () { dashAlert.hidden = false; dashAlert.textContent = 'Could not reach the server.'; });
  }

  function renderStats(data) {
    statsEl.textContent = '';
    var add = function (num, label) {
      statsEl.appendChild(h('div', { 'class': 'stat' }, [h('strong', { text: String(num) }), h('span', { text: label })]));
    };
    add(data.stats.total, 'Total registrations');
    data.domains.forEach(function (d) { add(data.stats.byDomain[d] || 0, d); });
    add(data.stats.byStatus.Selected || 0, 'Selected');
  }

  function fmtDate(iso) {
    return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function renderRows(data) {
    rowsEl.textContent = '';
    emptyEl.hidden = data.items.length > 0;

    data.items.forEach(function (r) {
      var statusSel = h('select', { 'aria-label': 'Status for ' + r.fullName });
      data.statuses.forEach(function (s) {
        var o = h('option', { value: s, text: s });
        if (s === r.status) o.selected = true;
        statusSel.appendChild(o);
      });
      statusSel.addEventListener('change', function () {
        api('/registrations/' + r._id, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: statusSel.value })
        }).then(function (res) { if (!res.ok) { alert('Could not update status.'); load(); } else { loadStatsOnly(); } });
      });

      var detailRow = h('tr', { 'class': 'detail', hidden: '' }, [h('td', { colspan: '6' }, [
        (function () {
          var dl = h('dl');
          var add = function (k, v) { if (v) { dl.appendChild(h('dt', { text: k })); dl.appendChild(h('dd', { text: v })); } };
          add('Email', r.email); add('Mobile', r.phone); add('Department', r.department); add('Year', r.year);
          add('Skills', r.skills); add('Why join', r.motivation);
          if (r.resumeLink) {
            dl.appendChild(h('dt', { text: 'Portfolio / resume' }));
            var dd = h('dd'); var a = h('a', { href: r.resumeLink, target: '_blank', rel: 'noopener noreferrer', text: r.resumeLink });
            if (!/^https?:\/\//i.test(r.resumeLink)) a.removeAttribute('href');
            dd.appendChild(a); dl.appendChild(dd);
          }
          return dl;
        })()
      ])]);

      var detailBtn = h('button', { 'class': 'btn quiet small', type: 'button', text: 'Details', 'aria-expanded': 'false' });
      detailBtn.addEventListener('click', function () {
        var open = detailRow.hidden;
        detailRow.hidden = !open;
        detailBtn.setAttribute('aria-expanded', String(open));
      });

      var delBtn = h('button', { 'class': 'btn danger small', type: 'button', text: 'Delete' });
      delBtn.addEventListener('click', function () {
        if (!confirm('Delete the registration of ' + r.fullName + '? This cannot be undone.')) return;
        api('/registrations/' + r._id, { method: 'DELETE' }).then(function (res) {
          if (res.ok) load(); else alert('Could not delete.');
        });
      });

      var main = h('tr', { 'class': 'main' }, [
        h('td', {}, [h('span', { 'class': 'rid', text: r.regId }), h('span', { 'class': 'name', text: r.fullName }),
          h('span', { 'class': 'sub', text: r.email }), h('span', { 'class': 'sub', text: r.phone })]),
        h('td', {}, [h('span', { text: r.college }), h('span', { 'class': 'sub', text: r.department + ' · ' + r.year })]),
        h('td', {}, [h('span', { text: r.domain }), h('span', { 'class': 'sub', text: r.duration })]),
        h('td', { text: fmtDate(r.createdAt) }),
        h('td', {}, [statusSel]),
        h('td', {}, [h('div', { 'class': 'actions' }, [detailBtn, delBtn])])
      ]);

      rowsEl.appendChild(main);
      rowsEl.appendChild(detailRow);
    });
  }

  function loadStatsOnly() {
    api('/registrations').then(function (r) { return r.json(); }).then(function (d) { if (d.ok) renderStats(d); });
  }

  /* ----- CSV export ----- */
  document.getElementById('export-btn').addEventListener('click', function () {
    api('/export.xlsx' + qs()).then(function (r) {
      if (!r.ok) throw new Error('fail');
      return r.blob();
    }).then(function (blob) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = 'gerpix-internship-registrations.xlsx';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }).catch(function () { alert('Could not download the Excel file.'); });
  });

  /* ----- Start ----- */
  if (getKey()) {
    api('/ping').then(function (r) { r.ok ? showDash() : (setKey(''), showLogin('')); }).catch(function () { showLogin(''); });
  } else {
    showLogin('');
  }
})();

/* ======================= Bulk email ======================= */
(function () {
  'use strict';
  var dlg = document.getElementById('mail-dialog');
  if (!dlg) return;

  var $ = function (id) { return document.getElementById(id); };
  var mDomain = $('m-domain'), mStatus = $('m-status'), mTemplate = $('m-template');
  var mSubject = $('m-subject'), mBody = $('m-body'), mTest = $('m-test');
  var mCount = $('m-count'), mMsg = $('m-msg'), mSetup = $('m-setup');
  var sendBtn = $('m-send'), testBtn = $('m-test-btn');
  var progress = $('m-progress'), bar = $('m-bar'), progText = $('m-progress-text');
  var configured = false, count = 0, busy = false, loadedOptions = false;

  var TEMPLATES = {
    update: {
      subject: 'Update about your Gerpix internship registration',
      body: 'Hi {firstName},\n\nThank you for registering for the Gerpix internship in {track}. Your registration ID is {regId}.\n\n[Write your update here]\n\nRegards,\nGerpix Digital Studio'
    },
    shortlisted: {
      subject: 'You are shortlisted for the Gerpix internship',
      body: 'Hi {firstName},\n\nGood news! You have been shortlisted for the {track} internship at Gerpix Digital Studio.\n\nNext step: [add the next step, date and time here]\n\nYour registration ID: {regId}\n\nRegards,\nGerpix Digital Studio'
    },
    selected: {
      subject: 'Congratulations! You are selected for the Gerpix internship',
      body: 'Hi {firstName},\n\nCongratulations! You have been selected for the {track} internship at Gerpix Digital Studio.\n\n[Add start date, joining details or group link here]\n\nYour registration ID: {regId}\n\nRegards,\nGerpix Digital Studio'
    }
  };

  function key() { try { return sessionStorage.getItem('gerpix_admin_key') || ''; } catch (e) { return ''; } }
  function call(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ 'x-admin-key': key() }, opts.headers || {});
    return fetch('/api/admin' + path, opts).then(function (r) { return r.json().then(function (b) { b._status = r.status; return b; }); });
  }
  function post(path, data) {
    return call(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  }
  function say(text, kind) {
    mMsg.hidden = !text;
    mMsg.textContent = text || '';
    mMsg.className = 'msg' + (kind ? ' ' + kind : '');
  }
  function opt(sel, v) { var o = document.createElement('option'); o.value = v; o.textContent = v; sel.appendChild(o); }

  function refreshCount() {
    var q = new URLSearchParams();
    if (mDomain.value) q.set('domain', mDomain.value);
    if (mStatus.value) q.set('status', mStatus.value);
    mCount.textContent = 'Counting students…';
    call('/email/count?' + q.toString()).then(function (d) {
      count = d.ok ? d.count : 0;
      mCount.textContent = d.ok
        ? 'This email will go to ' + count + (count === 1 ? ' student.' : ' students.')
        : (d.message || 'Could not count students.');
      updateSend();
    });
  }

  function updateSend() { sendBtn.disabled = busy || !configured || count === 0; testBtn.disabled = busy || !configured; }

  $('mail-btn').addEventListener('click', function () {
    say('');
    progress.hidden = true;
    dlg.showModal();
    if (!loadedOptions) {
      call('/registrations?limit=1').then(function (d) {
        if (!d.ok || loadedOptions) return;
        d.domains.forEach(function (v) { opt(mDomain, v); });
        d.statuses.forEach(function (v) { opt(mStatus, v); });
        loadedOptions = true;
      });
    }
    call('/email/status').then(function (d) {
      configured = !!d.configured;
      mSetup.hidden = configured;
      if (!configured) mSetup.textContent = 'Email is not set up yet. Add SMTP_HOST, SMTP_USER and SMTP_PASS in the .env file (see README), then restart the server.';
      updateSend();
    });
    refreshCount();
  });

  $('mail-close').addEventListener('click', function () { if (!busy || confirm('Emails are still sending in the background. Close this window?')) dlg.close(); });
  mDomain.addEventListener('change', refreshCount);
  mStatus.addEventListener('change', refreshCount);

  mTemplate.addEventListener('change', function () {
    var t = TEMPLATES[mTemplate.value];
    if (!t) return;
    if ((mSubject.value || mBody.value) && !confirm('Replace the current subject and message with this template?')) { mTemplate.value = ''; return; }
    mSubject.value = t.subject;
    mBody.value = t.body;
  });

  testBtn.addEventListener('click', function () {
    say('');
    testBtn.disabled = true;
    post('/email/test', { to: mTest.value, subject: mSubject.value, body: mBody.value }).then(function (d) {
      say(d.ok ? 'Test email sent to ' + mTest.value.trim() + '. Check the inbox (and spam folder).' : d.message, d.ok ? 'ok' : 'bad');
    }).catch(function () { say('Could not reach the server.', 'bad'); }).then(updateSend);
  });

  sendBtn.addEventListener('click', function () {
    say('');
    if (!mSubject.value.trim() || !mBody.value.trim()) { say('Enter a subject and a message first.', 'bad'); return; }
    if (/\[[^\]]*\]/.test(mBody.value) && !confirm('The message still has text in [square brackets]. Send anyway?')) return;
    if (!confirm('Send this email to ' + count + (count === 1 ? ' student?' : ' students?') + '\nThis cannot be undone.')) return;

    busy = true; updateSend();
    post('/email/send', { subject: mSubject.value, body: mBody.value, domain: mDomain.value, status: mStatus.value }).then(function (d) {
      if (!d.ok) { busy = false; updateSend(); say(d.message, 'bad'); return; }
      progress.hidden = false;
      bar.max = d.total; bar.value = 0;
      progText.textContent = 'Sending 0 of ' + d.total + '…';
      poll(d.jobId);
    }).catch(function () { busy = false; updateSend(); say('Could not reach the server.', 'bad'); });
  });

  function poll(id) {
    call('/email/job/' + id).then(function (d) {
      if (!d.ok) { busy = false; updateSend(); say(d.message || 'Lost track of the sending job.', 'bad'); return; }
      var done = d.sent + d.failed.length;
      bar.value = done;
      progText.textContent = 'Sent ' + d.sent + ' of ' + d.total + (d.failed.length ? ' (' + d.failed.length + ' failed)' : '') + (d.finished ? '' : '…');
      if (!d.finished) { setTimeout(function () { poll(id); }, 1500); return; }
      busy = false; updateSend();
      if (d.failed.length) {
        say('Finished. ' + d.sent + ' sent, ' + d.failed.length + ' failed. First error: ' + d.failed[0].email + ': ' + d.failed[0].error, 'bad');
      } else {
        say('Done. All ' + d.sent + ' emails were sent.', 'ok');
      }
    }).catch(function () { setTimeout(function () { poll(id); }, 3000); });
  }
})();
