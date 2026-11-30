const nodemailer = require('nodemailer');
const options = require('../config/options');

let transporter = null;

function isConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      pool: true,
      maxConnections: 3,
      maxMessages: 100
    });
  }
  return transporter;
}

// Used by tests only
function _setTransporter(t) { transporter = t; }

function fromAddress() {
  const name = process.env.MAIL_FROM_NAME || options.companyName;
  const addr = process.env.SMTP_FROM || process.env.SMTP_USER;
  return { name, address: addr };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Replaces {name} {firstName} {regId} {track} with the student's values
function personalize(template, r) {
  const first = String(r.fullName || '').trim().split(/\s+/)[0] || '';
  return String(template)
    .replace(/\{name\}/gi, r.fullName || '')
    .replace(/\{firstName\}/gi, first)
    .replace(/\{regId\}/gi, r.regId || '')
    .replace(/\{track\}/gi, r.domain || '');
}

function renderHtml(text) {
  const body = esc(text).replace(/\r?\n/g, '<br>');
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f3f4f7;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f7;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;border-radius:10px;overflow:hidden;font-family:Segoe UI,Arial,sans-serif;">
<tr><td style="background:#0e1118;padding:18px 26px;border-bottom:3px solid #ff9f1a;color:#ffffff;font-size:18px;font-weight:600;">${esc(options.companyName)}</td></tr>
<tr><td style="padding:28px 26px;color:#1d2330;font-size:15px;line-height:1.6;">${body}</td></tr>
<tr><td style="padding:16px 26px;background:#f7f8fa;color:#7a8394;font-size:12px;line-height:1.5;">You received this email because you registered for the ${esc(options.programName)}.</td></tr>
</table></td></tr></table></body></html>`;
}

async function sendOne(recipient, subject, body) {
  const text = personalize(body, recipient);
  const footer = `\n\n--\nYou received this email because you registered for the ${options.programName}.`;
  const msg = {
    from: fromAddress(),
    to: recipient.email,
    subject: personalize(subject, recipient),
    text: text + footer,
    html: renderHtml(text)
  };
  if (process.env.REPLY_TO) msg.replyTo = process.env.REPLY_TO;
  return getTransporter().sendMail(msg);
}

// ---------- Background bulk jobs (progress can be polled) ----------
const jobs = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function activeJob() {
  for (const j of jobs.values()) if (!j.finished) return j;
  return null;
}

function startJob(recipients, subject, body) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const job = { id, total: recipients.length, sent: 0, failed: [], finished: false, startedAt: Date.now() };
  jobs.set(id, job);

  (async () => {
    for (const r of recipients) {
      try {
        await sendOne(r, subject, body);
        job.sent++;
      } catch (err) {
        job.failed.push({ email: r.email, error: String(err.message || err).slice(0, 160) });
      }
      await sleep(200); // gentle pace so mail servers do not block us
    }
    job.finished = true;
    setTimeout(() => jobs.delete(id), 60 * 60 * 1000).unref();
  })();

  return job;
}

const getJob = (id) => jobs.get(id);

module.exports = { isConfigured, sendOne, startJob, getJob, activeJob, personalize, _setTransporter, fromAddress };
