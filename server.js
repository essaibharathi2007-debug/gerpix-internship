
require('dotenv').config();

const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const mongoose = require('mongoose');

const publicRoutes = require('./routes/public');
const adminRoutes = require('./routes/admin');

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'", 'https://fonts.googleapis.com'],
        'font-src': ['https://fonts.gstatic.com'],
        'img-src': ["'self'", 'data:'],
        'upgrade-insecure-requests': null
      }
    }
  })
);

app.use(express.json({ limit: '20kb' }));


app.get('/health', (req, res) => {
  res.json({ ok: true, db: mongoose.connection.readyState === 1 ? 'connected' : 'not connected' });
});

app.use('/api', publicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', (req, res) => res.status(404).json({ ok: false, message: 'Not found.' }));

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], maxAge: '1h' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ ok: false, message: 'Invalid request.' });
  }
  console.error(err);
  res.status(500).json({ ok: false, message: 'Something went wrong on our side. Please try again.' });
});

async function start() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('\n✖ MONGODB_URI is missing. Copy .env.example to .env and add your MongoDB Atlas connection string.\n');
    process.exit(1);
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log('✔ Connected to MongoDB Atlas');
  } catch (err) {
    console.error('\n✖ Could not connect to MongoDB Atlas:', err.message);
    console.error('  Check the username/password in MONGODB_URI and that Network Access allows your IP (0.0.0.0/0 for deployment).\n');
    process.exit(1);
  }
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`✔ Server running on http://localhost:${port}`));
}

if (require.main === module) start();

module.exports = app;
