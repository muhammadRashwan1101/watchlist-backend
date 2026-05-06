// server.js
require('dotenv').config();

const express   = require('express');
const cors      = require('cors');
const connectDB = require('./db');

const authRoutes    = require('./auth');
const movieRoutes   = require('./movies');
const reviewRoutes  = require('./reviews');

const app  = express();
const PORT = process.env.PORT || 3001;

/* ── Connect to MongoDB ──────────────────────────────── */
connectDB();

/* ── Global Middleware ───────────────────────────────── */
app.use(cors());
app.use(express.json({ limit: '10kb' })); // Prevent giant payloads
app.use(express.urlencoded({ extended: true }));

/* ── Health check ────────────────────────────────────── */
app.get('/health', (_, res) => {
  res.json({
    status:  'ok',
    service: 'The Watchlist API',
    time:    new Date().toISOString(),
  });
});

/* ── API Routes ──────────────────────────────────────── */
app.use('/api/auth',    authRoutes);
app.use('/api/movies',  movieRoutes);
app.use('/api/reviews', reviewRoutes);

/* ── 404 handler ─────────────────────────────────────── */
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found.`,
  });
});

/* ── Global error handler ────────────────────────────── */
app.use((err, req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || 'Internal server error.',
  });
});

/* ── Start server ────────────────────────────────────── */
app.listen(PORT, () => {
  console.log(`\n🎬  The Watchlist API running on port ${PORT}`);
  console.log(`    http://localhost:${PORT}/health\n`);
});

module.exports = app;
