// routes/movies.js
const express = require('express');
const Movie   = require('./Movie');
const Review  = require('./Review');
const { protect, adminOnly } = require('./mnt/user-data/outputs/watchlist-db/middleware/auth');

const router = express.Router();

/* ────────────────────────────────────────────────────────
   GET /api/movies
   Returns all 9 curated titles with their rating stats.
──────────────────────────────────────────────────────── */
router.get('/', async (req, res) => {
  try {
    const movies = await Movie.find().sort({ type: 1, year: -1 });
    res.json({ success: true, count: movies.length, movies });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Could not fetch movies.' });
  }
});

/* ────────────────────────────────────────────────────────
   GET /api/movies/:slug
   Returns a single movie by its slug (e.g. "oldboy").
   Includes full ratingStats.
──────────────────────────────────────────────────────── */
router.get('/:slug', async (req, res) => {
  try {
    const movie = await Movie.findOne({ slug: req.params.slug });
    if (!movie) {
      return res.status(404).json({ success: false, message: 'Movie not found.' });
    }
    res.json({ success: true, movie });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Could not fetch movie.' });
  }
});

/* ────────────────────────────────────────────────────────
   [Admin] POST /api/movies
   Add a new title to the list. Admin only.
──────────────────────────────────────────────────────── */
router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const movie = await Movie.create(req.body);
    res.status(201).json({ success: true, movie });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(' · ') });
    }
    if (err.code === 11000) {
      return res.status(400).json({ success: false, message: 'A movie with that slug already exists.' });
    }
    res.status(500).json({ success: false, message: 'Could not create movie.' });
  }
});

/* ────────────────────────────────────────────────────────
   [Admin] PATCH /api/movies/:slug
   Update a title's metadata. Admin only.
──────────────────────────────────────────────────────── */
router.patch('/:slug', protect, adminOnly, async (req, res) => {
  try {
    // Don't allow rating stats to be manually overwritten via this route
    delete req.body.ratingStats;

    const movie = await Movie.findOneAndUpdate(
      { slug: req.params.slug },
      req.body,
      { new: true, runValidators: true }
    );

    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });
    res.json({ success: true, movie });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Could not update movie.' });
  }
});

/* ────────────────────────────────────────────────────────
   GET /api/movies/:slug/stats
   Returns detailed rating distribution for a title.
──────────────────────────────────────────────────────── */
router.get('/:slug/stats', async (req, res) => {
  try {
    const movie = await Movie.findOne({ slug: req.params.slug });
    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });

    // Live aggregation for accuracy
    const pipeline = [
      { $match: { movie: movie._id, isDeleted: false } },
      {
        $group: {
          _id:   '$rating',
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: -1 } },
    ];

    const dist = await Review.aggregate(pipeline);

    res.json({
      success: true,
      slug: movie.slug,
      title: movie.title,
      ratingStats: movie.ratingStats,
      distribution: dist,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Could not fetch stats.' });
  }
});

module.exports = router;
