
const { Resend } = require('resend');
const options = require('../config/options');

let resendClient = null;

function isConfigured() {
  return !!process.env.RESEND_API_KEY;
}

function getResend() {
  if (!isConfigured()) {
    throw new Error('RESEND_API_KEY is not configured');
  }

  if (!resendClient) {
    resendClient = new Resend(process.env.RESEND_API_KEY);
  }

  return resendClient;
}

// Used by tests
function _setTransporter(client) {
  resendClient = client;
}

function fromAddress() {
  return process.env.RESEND_FROM ||
    'GERPIX <onboarding@resend.dev>';
}

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function personalize(template, r) {
  const first = String(r.fullName || '')
    .trim()
    .split(/\s+/)[0] || '';

  return String(template)
    .replace(/\{name\}/gi, r.fullName || '')
    .replace(/\{firstName\}/gi, first)
    .replace(/\{regId\}/gi, r.regId || '')
    .replace(/\{track\}/gi, r.domain || '');
}

function renderHtml(text) {
  const body = esc(text).replace(/\r?\n/g, '<br>');

  return `<!doctype html>
<html>
<body style="margin:0;padding:0;background:#f3f4f7;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"
style="background:#f3f4f7;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"
style="max-width:580px;background:#ffffff;border-radius:10px;overflow:hidden;font-family:Segoe UI,Arial,sans-serif;">
<tr><td style="background:#0e1118;padding:18px 26px;border-bottom:3px solid #ff9f1a;color:#ffffff;font-size:18px;font-weight:600;">
${esc(options.companyName)}
</td></tr>
<tr><td style="padding:28px 26px;color:#1d2330;font-size:15px;line-height:1.6;">
${body}
</td></tr>
<tr><td style="padding:16px 26px;background:#f7f8fa;color:#7a8394;font-size:12px;line-height:1.5;">
You received this email because you registered for the ${esc(options.programName)}.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

async function sendOne(recipient, subject, body) {
  const text = personalize(body, recipient);

  const footer = `\n\n--\nYou received this email because you registered for the ${options.programName}.`;

  const message = {
    from: fromAddress(),
    to: recipient.email,
    subject: personalize(subject, recipient),
    text: text + footer,
    html: renderHtml(text)
  };

  if (process.env.REPLY_TO) {
    message.replyTo = process.env.REPLY_TO;
  }

  const { data, error } = await getResend().emails.send(message);

  if (error) {
    throw new Error(error.message || 'Resend email sending failed');
  }

  return data;
}

// ---------- Background bulk jobs ----------
const jobs = new Map();

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

function activeJob() {
  for (const job of jobs.values()) {
    if (!job.finished) return job;
  }
  return null;
}

function startJob(recipients, subject, body) {
  const id =
    Date.now().toString(36) +
    Math.random().toString(36).slice(2, 7);

  const job = {
    id,
    total: recipients.length,
    sent: 0,
    failed: [],
    finished: false,
    startedAt: Date.now()
  };

  jobs.set(id, job);

  (async () => {
    for (const recipient of recipients) {
      try {
        await sendOne(recipient, subject, body);
        job.sent++;
      } catch (err) {
        job.failed.push({
          email: recipient.email,
          error: String(err.message || err).slice(0, 160)
        });
      }

      await sleep(200);
    }

    job.finished = true;

    setTimeout(() => {
      jobs.delete(id);
    }, 60 * 60 * 1000).unref();
  })();

  return job;
}

const getJob = (id) => jobs.get(id);

module.exports = {
  isConfigured,
  sendOne,
  startJob,
  getJob,
  activeJob,
  personalize,
  _setTransporter,
  fromAddress
};
