// models/Movie.js
const mongoose = require('mongoose');

/**
 * MOVIE SCHEMA
 * ─────────────────────────────────────────────────────────
 * Represents one of the 9 curated titles on The Watchlist.
 * Each movie is the "parent" that reviews belong to.
 *
 * The slug is the stable identifier used in the frontend
 * (e.g. 'severance', 'oldboy') — matches the HTML tab data-title.
 */
const movieSchema = new mongoose.Schema(
  {
    // URL-safe identifier — matches frontend tab data-title exactly
    slug: {
      type:      String,
      required:  [true, 'Slug is required'],
      unique:    true,
      lowercase: true,
      trim:      true,
      match:     [/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens'],
    },

    title: {
      type:      String,
      required:  [true, 'Title is required'],
      trim:      true,
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },

    // 'show' | 'movie'
    type: {
      type:    String,
      enum:    ['show', 'movie'],
      required: true,
    },

    year: {
      type: Number,
      min:  [1900, 'Year seems too early'],
      max:  [new Date().getFullYear() + 5, 'Year is in the future'],
    },

    genre: {
      type:      String,
      trim:      true,
      maxlength: 80,
    },

    // e.g. "Apple TV+", "Netflix", "HBO"
    platform: {
      type:  String,
      trim:  true,
    },

    // Director / creator credit
    director: {
      type:  String,
      trim:  true,
    },

    // One-liner vibe description (matches the card-vibe text in the HTML)
    vibeDescription: {
      type:      String,
      maxlength: [300, 'Vibe description cannot exceed 300 characters'],
    },

    // External links
    imdbUrl:      { type: String, trim: true },
    letterboxdUrl:{ type: String, trim: true },

    // YouTube video IDs
    trailerId:    { type: String, trim: true },
    previewId:    { type: String, trim: true },

    // Aggregated rating stats — updated whenever a review is saved/deleted
    // Storing them here avoids a $avg aggregation on every page load
    ratingStats: {
      average:      { type: Number, default: 0, min: 0, max: 5 },
      count:        { type: Number, default: 0 },
      distribution: {
        // How many reviews gave each star value
        1: { type: Number, default: 0 },
        2: { type: Number, default: 0 },
        3: { type: Number, default: 0 },
        4: { type: Number, default: 0 },
        5: { type: Number, default: 0 },
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

/* ── Indexes ─────────────────────────────────────────── */
// slug already indexed via unique:true above
movieSchema.index({ type: 1 });

/* ── Instance method: recalculate rating stats ───────── */
// Call this after any review is created, updated, or deleted.
movieSchema.methods.recalculateRatings = async function () {
  const Review = mongoose.model('Review');
  const results = await Review.aggregate([
    { $match: { movie: this._id } },
    {
      $group: {
        _id:   null,
        avg:   { $avg: '$rating' },
        count: { $sum: 1 },
        dist1: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } },
        dist2: { $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] } },
        dist3: { $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] } },
        dist4: { $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] } },
        dist5: { $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] } },
      },
    },
  ]);

  if (results.length === 0) {
    this.ratingStats = { average: 0, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
  } else {
    const r = results[0];
    this.ratingStats = {
      average: Math.round(r.avg * 10) / 10, // e.g. 4.3
      count:   r.count,
      distribution: { 1: r.dist1, 2: r.dist2, 3: r.dist3, 4: r.dist4, 5: r.dist5 },
    };
  }

  return this.save();
};

module.exports = mongoose.model('Movie', movieSchema);
