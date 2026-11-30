(function () {
  'use strict';

  var form = document.getElementById('reg-form');
  var alertBox = document.getElementById('form-alert');
  var submitBtn = document.getElementById('submit-btn');
  var formView = document.getElementById('form-view');
  var successView = document.getElementById('success-view');

  var ICONS = {
    monitor: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3.5" width="19" height="13" rx="2"/><path d="M8 21h8M12 16.5V21"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 9l5 3-5 3z"/></svg>',
    pen: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19l-4 1z"/><path d="M14.5 6.5l3 3"/></svg>'
  };

  function el(tag, attrs, html) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (html) node.innerHTML = html;
    return node;
  }

  function pick(name, value, faceHtml) {
    var label = el('label', { 'class': 'pick' });
    var input = el('input', { type: 'radio', name: name, value: value });
    var face = el('span', { 'class': 'face' }, faceHtml);
    label.appendChild(input);
    label.appendChild(face);
    return label;
  }

  function text(s) {
    var d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  /* ----- Load choices from the server (config/options.js) ----- */
  fetch('/api/options')
    .then(function (r) { return r.json(); })
    .then(function (o) {
      var yearSel = document.getElementById('year');
      o.years.forEach(function (y) { yearSel.appendChild(el('option', { value: y }, text(y))); });

      var domainBox = document.getElementById('domain-options');
      o.domains.forEach(function (d) {
        domainBox.appendChild(pick('domain', d.id,
          '<span class="track-icon">' + (ICONS[d.icon] || ICONS.monitor) + '</span>' +
          '<span class="track-name">' + text(d.id) + '</span>' +
          '<span class="track-blurb">' + text(d.blurb || '') + '</span>'));
      });

      var durBox = document.getElementById('duration-options');
      o.durations.forEach(function (d) { durBox.appendChild(pick('duration', d, text(d))); });
    })
    .catch(function () {
      showAlert('Could not load the form options. Please refresh the page.');
    });

  document.getElementById('year-now').textContent = new Date().getFullYear();

  /* ----- Helpers ----- */
  function showAlert(msg) {
    alertBox.textContent = msg;
    alertBox.hidden = !msg;
  }

  function setError(name, msg) {
    var p = form.querySelector('.err[data-for="' + name + '"]');
    if (!p) return;
    p.textContent = msg || '';
    var field = p.closest('.field');
    if (field) field.classList.toggle('invalid', !!msg);
    var input = form.elements[name];
    if (input && input.setAttribute && !input.length) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }

  function clearErrors() {
    form.querySelectorAll('.err').forEach(function (p) { setError(p.getAttribute('data-for'), ''); });
    showAlert('');
  }

  function clientValidate(d) {
    var e = {};
    if (d.fullName.trim().length < 2) e.fullName = 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) e.email = 'Enter a valid email address.';
    var phone = d.phone.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(phone)) e.phone = 'Enter a valid 10-digit mobile number.';
    if (d.college.trim().length < 2) e.college = 'Enter your college name.';
    if (d.department.trim().length < 2) e.department = 'Enter your department or course.';
    if (!d.year) e.year = 'Select your year of study.';
    if (!d.domain) e.domain = 'Choose an internship track.';
    if (!d.duration) e.duration = 'Choose a duration.';
    if (d.resumeLink.trim() && !/^https?:\/\/\S+\.\S+/i.test(d.resumeLink.trim())) e.resumeLink = 'Enter a full link starting with http:// or https://';
    if (!d.consent) e.consent = 'Please confirm to continue.';
    return e;
  }

  function collect() {
    var f = form.elements;
    var checked = function (n) { var c = form.querySelector('input[name="' + n + '"]:checked'); return c ? c.value : ''; };
    return {
      fullName: f.fullName.value, email: f.email.value, phone: f.phone.value,
      college: f.college.value, department: f.department.value, year: f.year.value,
      domain: checked('domain'), duration: checked('duration'),
      skills: f.skills.value, motivation: f.motivation.value, resumeLink: f.resumeLink.value,
      consent: f.consent.checked, website: f.website.value
    };
  }

  function focusFirstError() {
    var first = form.querySelector('.field.invalid');
    if (!first) return;
    first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    var target = first.querySelector('input, select, textarea');
    if (target) target.focus({ preventScroll: true });
  }

  /* Clear a field's error as soon as the person edits it */
  form.addEventListener('input', function (ev) {
    if (ev.target && ev.target.name) setError(ev.target.name, '');
  });
  form.addEventListener('change', function (ev) {
    if (ev.target && ev.target.name) setError(ev.target.name, '');
  });

  /* ----- Submit ----- */
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    clearErrors();

    var data = collect();
    var errors = clientValidate(data);
    if (Object.keys(errors).length) {
      Object.keys(errors).forEach(function (k) { setError(k, errors[k]); });
      showAlert('Please fix the highlighted fields.');
      focusFirstError();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting…';

    fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    })
      .then(function (r) { return r.json().then(function (body) { return { status: r.status, body: body }; }); })
      .then(function (res) {
        if (res.body && res.body.ok) {
          document.getElementById('reg-id').textContent = res.body.regId;
          var first = (res.body.name || data.fullName).trim().split(' ')[0];
          document.getElementById('success-text').textContent =
            'Thanks, ' + first + '. We have received your application for the ' + data.domain + ' internship.';
          formView.hidden = true;
          successView.hidden = false;
          successView.focus();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        var errs = (res.body && res.body.errors) || {};
        Object.keys(errs).forEach(function (k) { setError(k, errs[k]); });
        showAlert((res.body && res.body.message) || 'Could not submit. Please try again.');
        focusFirstError();
      })
      .catch(function () {
        showAlert('Could not reach the server. Check your internet connection and try again.');
      })
      .then(function () {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit registration';
      });
  });

  document.getElementById('again-btn').addEventListener('click', function () {
    form.reset();
    clearErrors();
    successView.hidden = true;
    formView.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
