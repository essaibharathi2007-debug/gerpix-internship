const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const Registration = require('../models/Registration');
const options = require('../config/options');
const { buildWorkbook } = require('../utils/excel');
const mailer = require('../utils/mailer');

const router = express.Router();

// Counts only FAILED requests, so a wrong password gets blocked after 10 tries
const failedAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, message: 'Too many failed attempts. Try again in 15 minutes.' }
});

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();

function requireAdmin(req, res, next) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) {
    return res.status(503).json({ ok: false, message: 'ADMIN_PASSWORD is not set on the server.' });
  }
  const supplied = req.get('x-admin-key') || '';
  if (!crypto.timingSafeEqual(digest(supplied), digest(expected))) {
    return res.status(401).json({ ok: false, message: 'Incorrect password.' });
  }
  next();
}

router.use(failedAuthLimiter, requireAdmin);

router.get('/ping', (req, res) => res.json({ ok: true }));

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function buildFilter(query) {
  const filter = {};
  if (query.domain && options.domains.some((d) => d.id === query.domain)) filter.domain = query.domain;
  if (query.status && options.statuses.includes(query.status)) filter.status = query.status;
  if (query.search) {
    const rx = new RegExp(escapeRegex(String(query.search).slice(0, 60)), 'i');
    filter.$or = [{ fullName: rx }, { email: rx }, { phone: rx }, { college: rx }, { regId: rx }];
  }
  return filter;
}

router.get('/registrations', async (req, res, next) => {
  try {
    const filter = buildFilter(req.query);
    const [items, total, byDomain, byStatus] = await Promise.all([
      Registration.find(filter).sort({ createdAt: -1 }).limit(2000).lean(),
      Registration.countDocuments({}),
      Registration.aggregate([{ $group: { _id: '$domain', n: { $sum: 1 } } }]),
      Registration.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }])
    ]);
    res.json({
      ok: true,
      items,
      stats: {
        total,
        byDomain: Object.fromEntries(byDomain.map((r) => [r._id, r.n])),
        byStatus: Object.fromEntries(byStatus.map((r) => [r._id, r.n]))
      },
      statuses: options.statuses,
      domains: options.domains.map((d) => d.id)
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/registrations/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ ok: false, message: 'Invalid id.' });
    if (!options.statuses.includes(req.body.status)) {
      return res.status(400).json({ ok: false, message: 'Invalid status.' });
    }
    const doc = await Registration.findByIdAndUpdate(id, { status: req.body.status }, { new: true });
    if (!doc) return res.status(404).json({ ok: false, message: 'Registration not found.' });
    res.json({ ok: true, status: doc.status });
  } catch (err) {
    next(err);
  }
});

router.delete('/registrations/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ ok: false, message: 'Invalid id.' });
    await Registration.findByIdAndDelete(id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------------- Bulk email ----------------
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

function readMail(body) {
  const subject = String(body.subject || '').trim().slice(0, 150);
  const message = String(body.body || '').trim().slice(0, 5000);
  if (!subject) return { error: 'Enter a subject.' };
  if (!message) return { error: 'Enter a message.' };
  return { subject, message };
}

router.get('/email/status', (req, res) => {
  const configured = mailer.isConfigured();
  res.json({ ok: true, configured, from: configured ? mailer.fromAddress().address : null });
});

router.get('/email/count', async (req, res, next) => {
  try {
    const count = await Registration.countDocuments(buildFilter({ domain: req.query.domain, status: req.query.status }));
    res.json({ ok: true, count });
  } catch (err) {
    next(err);
  }
});

router.post('/email/test', async (req, res) => {
  if (!mailer.isConfigured()) return res.status(503).json({ ok: false, message: 'Email is not set up on the server yet.' });
  const mail = readMail(req.body || {});
  if (mail.error) return res.status(400).json({ ok: false, message: mail.error });
  const to = String(req.body.to || '').trim();
  if (!validEmail(to)) return res.status(400).json({ ok: false, message: 'Enter a valid test email address.' });
  try {
    await mailer.sendOne({ email: to, fullName: 'Test Student', regId: 'GPX-TEST01', domain: 'Website Development' }, mail.subject, mail.message);
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ ok: false, message: 'Could not send: ' + String(err.message || err).slice(0, 160) });
  }
});

router.post('/email/send', async (req, res, next) => {
  try {
    if (!mailer.isConfigured()) return res.status(503).json({ ok: false, message: 'Email is not set up on the server yet.' });
    if (mailer.activeJob()) return res.status(409).json({ ok: false, message: 'Another email batch is still sending. Please wait for it to finish.' });
    const mail = readMail(req.body || {});
    if (mail.error) return res.status(400).json({ ok: false, message: mail.error });

    const recipients = await Registration.find(buildFilter({ domain: req.body.domain, status: req.body.status }))
      .select('fullName email regId domain').lean();
    if (!recipients.length) return res.status(400).json({ ok: false, message: 'No students match this selection.' });

    const job = mailer.startJob(recipients, mail.subject, mail.message);
    res.json({ ok: true, jobId: job.id, total: job.total });
  } catch (err) {
    next(err);
  }
});

router.get('/email/job/:id', (req, res) => {
  const job = mailer.getJob(req.params.id);
  if (!job) return res.status(404).json({ ok: false, message: 'Job not found.' });
  res.json({ ok: true, total: job.total, sent: job.sent, failed: job.failed, finished: job.finished });
});

// Real Excel file (.xlsx)
router.get('/export.xlsx', async (req, res, next) => {
  try {
    const items = await Registration.find(buildFilter(req.query)).sort({ createdAt: -1 }).lean();
    const wb = await buildWorkbook(items, options.companyName);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="gerpix-internship-registrations.xlsx"');
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});

// CSV that opens correctly in Excel (UTF-8 BOM) and is safe from formula injection
const csvCell = (value) => {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

router.get('/export', async (req, res, next) => {
  try {
    const items = await Registration.find(buildFilter(req.query)).sort({ createdAt: -1 }).lean();
    const header = ['Reg ID', 'Name', 'Email', 'Phone', 'College', 'Department', 'Year', 'Track', 'Duration',
      'Skills', 'Why join', 'Resume/Portfolio', 'Status', 'Registered at'];
    const rows = items.map((r) => [
      r.regId, r.fullName, r.email, r.phone, r.college, r.department, r.year, r.domain, r.duration,
      r.skills, r.motivation, r.resumeLink, r.status, new Date(r.createdAt).toISOString()
    ]);
    const csv = '\ufeff' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="gerpix-internship-registrations.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
