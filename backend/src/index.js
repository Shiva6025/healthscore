require('dotenv').config();
const express = require('express');
const cors    = require('cors');

const app = express();

// ── Middleware ────────────────────────────────────────────────
app.use(cors({ origin: ['http://localhost:5173', 'http://localhost:3000'] }));
app.use(express.json());

// ── Routes ────────────────────────────────────────────────────
app.use('/api/nodes',   require('./routes/nodes'));
app.use('/api/cascade', require('./routes/cascade'));
app.use('/api/health',  require('./routes/health'));
app.use('/api/pulse',   require('./routes/pulse'));
app.use('/api/users',   require('./routes/users'));
app.use('/api/audit',   require('./routes/audit'));


// ── Health check ──────────────────────────────────────────────
app.get('/api/ping', (_req, res) => {
  res.json({ status: 'ok', service: 'BRAHMO Governance Engine', ts: new Date().toISOString() });
});

// ── 404 handler ───────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.url}` });
});

// ── Error handler ─────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

// ── Start ─────────────────────────────────────────────────────
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`🚀 BRAHMO API running on http://localhost:${PORT}`);
  console.log(`   Database: ${process.env.DATABASE_URL?.split('@').pop() || 'local'}`);
});
