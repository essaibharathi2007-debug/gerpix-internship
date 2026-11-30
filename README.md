# Gerpix Digital Studio – Internship Registration Website

Node.js + Express + MongoDB Atlas. Students register at `/`, you manage everything at `/admin`.

## Folder structure

```
gerpix-internship/
├── server.js              # Express server (entry point)
├── config/options.js      # Company name, tracks, durations, years  ← edit here
├── models/Registration.js # MongoDB schema
├── routes/public.js       # /api/options, /api/register
├── routes/admin.js        # Admin APIs (password protected)
├── public/                # Frontend (HTML, CSS, JS, logo)
│   ├── index.html         # Registration page
│   ├── admin.html         # Admin dashboard
│   ├── css/  js/  assets/
├── .env.example           # Copy to .env
└── render.yaml            # One-click Render deploy config
```

## 1. MongoDB Atlas setup (one time)

1. https://cloud.mongodb.com → sign in → **Create** a free **M0** cluster.
2. **Database Access** → Add New Database User → username + password (use letters/numbers only in the password, or URL-encode special characters).
3. **Network Access** → Add IP Address → **Allow access from anywhere (0.0.0.0/0)**. This is needed for Render/Railway.
4. **Database** → **Connect** → **Drivers** → copy the connection string. It looks like:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`
5. Put the database name before the `?` (the collection is created automatically):
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/gerpix_internship?retryWrites=true&w=majority`

## 2. Run on your computer (VS Code)

```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
# open .env and fill MONGODB_URI and ADMIN_PASSWORD
npm run dev
```

- Registration page: http://localhost:3000
- Admin dashboard:   http://localhost:3000/admin

## 3. Deploy (Render – free)

1. Upload this folder to a **GitHub repository** (`.env` is ignored automatically).
2. https://render.com → **New → Web Service** → connect the repo.
   (Or **New → Blueprint** to use `render.yaml`.)
3. Build command: `npm install`  |  Start command: `npm start`
4. **Environment** → add `MONGODB_URI` and `ADMIN_PASSWORD`.
5. Deploy. Your link will be `https://your-app.onrender.com`.

Railway / any Node hosting / a VPS also work the same way (`npm install`, `npm start`, set the two env variables).

> Render free plan sleeps after inactivity, so the first visit can take ~30–50 seconds. Open the link once before sharing with students.

## Admin dashboard

`/admin` → enter `ADMIN_PASSWORD`. You can search, filter by track/status, change status
(New / Shortlisted / Selected / Rejected), view full details, delete, and **download Excel (.xlsx)** (respects the search/filter you set).

## What to customise

| Want to change | Where |
|---|---|
| Company name, tracks, durations, year options | `config/options.js` |
| Colours | top of `public/css/style.css` (`:root` variables) |
| Page text / form fields | `public/index.html` (+ `routes/public.js` and `models/Registration.js` if you add a new field) |
| Logo | replace files in `public/assets/` |

## Built-in protection

Rate limiting, input validation, duplicate-email check, bot honeypot, security headers (Helmet),
password-protected admin with lockout after 10 wrong attempts, CSV formula-injection protection.

## Send email to all students (bulk email)

`/admin` → **Send email**. Pick Track / Status (or leave "All"), choose a template or write your own,
send a **test** to yourself first, then **Send to all**. Each student gets their own copy
(other students' emails are never shown). Placeholders: `{name}` `{firstName}` `{regId}` `{track}`.

Setup (Gmail):
1. Google Account → Security → turn on **2-Step Verification**.
2. https://myaccount.google.com/apppasswords → create an app password (16 letters).
3. In `.env` fill `SMTP_USER` (your Gmail) and `SMTP_PASS` (the app password). Restart the server.

Notes:
- A normal Gmail account can send roughly 500 emails per day. For more, use a Google Workspace account or a mail service such as Brevo.
- Render's free plan blocks the common SMTP ports (25, 465, 587). If emails fail after deploying, use a service that offers SMTP on port **2525** (for example Brevo: `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=2525`) or check Render's current network rules.
