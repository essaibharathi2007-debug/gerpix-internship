const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const Registration = require('../models/Registration');
const options = require('../config/options');

const router = express.Router();

const submitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, message: 'Too many attempts. Please try again in a few minutes.' }
});

// Data the form needs to render its choices
router.get('/options', (req, res) => {
  res.json({
    companyName: options.companyName,
    programName: options.programName,
    domains: options.domains,
    durations: options.durations,
    years: options.years
  });
});

const clean = (value, max) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const cleanMultiline = (value, max) =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);

function validate(body) {
  const errors = {};
  const data = {
    fullName: clean(body.fullName, 80),
    email: clean(body.email, 120).toLowerCase(),
    phone: clean(body.phone, 20).replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''),
    college: clean(body.college, 140),
    department: clean(body.department, 100),
    year: clean(body.year, 20),
    domain: clean(body.domain, 40),
    duration: clean(body.duration, 20),
    skills: clean(body.skills, 300),
    motivation: cleanMultiline(body.motivation, 800),
    resumeLink: clean(body.resumeLink, 300)
  };

  if (data.fullName.length < 2) errors.fullName = 'Enter your full name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) errors.email = 'Enter a valid email address.';
  if (!/^[6-9]\d{9}$/.test(data.phone)) errors.phone = 'Enter a valid 10-digit mobile number.';
  if (data.college.length < 2) errors.college = 'Enter your college name.';
  if (data.department.length < 2) errors.department = 'Enter your department or course.';
  if (!options.years.includes(data.year)) errors.year = 'Select your year of study.';
  if (!options.domains.some((d) => d.id === data.domain)) errors.domain = 'Choose an internship track.';
  if (!options.durations.includes(data.duration)) errors.duration = 'Choose a duration.';

  if (data.resumeLink) {
    try {
      const url = new URL(data.resumeLink);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('bad protocol');
    } catch {
      errors.resumeLink = 'Enter a full link starting with http:// or https://';
    }
  }

  if (body.consent !== true && body.consent !== 'true' && body.consent !== 'on') {
    errors.consent = 'Please confirm to continue.';
  }

  return { errors, data };
}

function newRegId() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (const b of bytes) code += alphabet[b % alphabet.length];
  return `GPX-${code}`;
}

router.post('/register', submitLimiter, async (req, res, next) => {
  try {
    // Honeypot: real users never fill this hidden field, bots usually do.
    if (req.body.website) return res.status(201).json({ ok: true, regId: 'GPX-PENDING' });

    const { errors, data } = validate(req.body || {});
    if (Object.keys(errors).length) {
      return res.status(400).json({ ok: false, message: 'Please fix the highlighted fields.', errors });
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const doc = await Registration.create({ ...data, regId: newRegId() });
        return res.status(201).json({ ok: true, regId: doc.regId, name: doc.fullName, email: doc.email });
      } catch (err) {
        if (err && err.code === 11000) {
          if (err.keyPattern && err.keyPattern.email) {
            return res.status(409).json({
              ok: false,
              message: 'This email is already registered.',
              errors: { email: 'This email is already registered.' }
            });
          }
          continue; // regId collision, try again
        }
        throw err;
      }
    }
    throw new Error('Could not generate a unique registration ID');
  } catch (err) {
    next(err);
  }
});

module.exports = router;
