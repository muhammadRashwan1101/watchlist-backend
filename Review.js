// models/Review.js
const mongoose = require('mongoose');

/**
 * ADMIN REPLY SUB-SCHEMA
 * ─────────────────────────────────────────────────────────
 * Embedded inside each Review document.
 * The curator (admin) can post ONE reply per review.
 * For a richer thread with multiple replies, see the
 * Comment model (separate collection — optional extension).
 */
const adminReplySchema = new mongoose.Schema(
  {
    // Always the admin user's _id
    author: {
      type:     mongoose.Schema.Types.ObjectId,
      ref:      'User',
      required: true,
    },

    body: {
      type:      String,
      required:  [true, 'Reply body is required'],
      trim:      true,
      minlength: [1,   'Reply cannot be empty'],
      maxlength: [800, 'Reply cannot exceed 800 characters'],
    },

    // Soft-edit: if the admin edits the reply, we note it
    editedAt: {
      type:    Date,
      default: null,
    },
  },
  {
    timestamps: true, // createdAt = when reply was posted
    _id:        true, // Give each reply its own _id
  }
);

/**
 * REVIEW SCHEMA
 * ─────────────────────────────────────────────────────────
 * One document per user per movie review.
 * Each review can have:
 *   - A star rating (1–5)
 *   - A written body
 *   - Likes (tracked per visitor so no double-liking)
 *   - One threaded admin reply (embedded sub-document)
 *
 * Thread structure:
 *   Review (user)
 *     └─ adminReply (curator) ← embedded
 */
const reviewSchema = new mongoose.Schema(
  {
    // Which movie this review belongs to
    movie: {
      type:     mongoose.Schema.Types.ObjectId,
      ref:      'Movie',
      required: [true, 'Movie reference is required'],
      index:    true,
    },

    // Who wrote the review
    author: {
      type:     mongoose.Schema.Types.ObjectId,
      ref:      'User',
      required: [true, 'Author reference is required'],
      index:    true,
    },

    // 1–5 stars
    rating: {
      type:     Number,
      required: [true, 'Rating is required'],
      min:      [1, 'Minimum rating is 1'],
      max:      [5, 'Maximum rating is 5'],
    },

    // The actual review text
    body: {
      type:      String,
      required:  [true, 'Review body is required'],
      trim:      true,
      minlength: [1,   'Review cannot be empty'],
      maxlength: [800, 'Review cannot exceed 800 characters'],
    },

    // Array of User _ids who have liked this review
    // Prevents duplicate likes and lets us count them fast
    likes: [
      {
        type:  mongoose.Schema.Types.ObjectId,
        ref:   'User',
      },
    ],

    // Whether this review was posted while the author was in admin mode
    // (mirrors the isAdmin flag from the original HTML frontend)
    postedAsAdmin: {
      type:    Boolean,
      default: false,
    },

    // Soft-delete flag — lets the admin hide reviews without losing data
    isDeleted: {
      type:    Boolean,
      default: false,
      index:   true,
    },

    // ── Threaded admin reply (embedded) ──────────────────
    // null  → curator hasn't replied yet
    // {...} → curator has replied (one reply per review)
    adminReply: {
      type:    adminReplySchema,
      default: null,
    },
  },
  {
    timestamps: true, // createdAt, updatedAt
    toJSON: {
      virtuals: true,
      transform(_, ret) {
        delete ret.__v;
        delete ret.isDeleted; // Don't leak soft-delete flag to clients
        return ret;
      },
    },
  }
);

/* ── Compound index: one review per user per movie ───── */
reviewSchema.index({ movie: 1, author: 1 }, { unique: true });

/* ── Compound index: movie + creation time (for feeds) ─ */
reviewSchema.index({ movie: 1, createdAt: -1 });

/* ── Virtual: like count ─────────────────────────────── */
reviewSchema.virtual('likeCount').get(function () {
  return this.likes ? this.likes.length : 0;
});

/* ── Virtual: hasAdminReply ──────────────────────────── */
reviewSchema.virtual('hasAdminReply').get(function () {
  return this.adminReply !== null && this.adminReply !== undefined;
});

/* ── Query helper: exclude soft-deleted ─────────────── */
// Usage: Review.find().notDeleted()
reviewSchema.query.notDeleted = function () {
  return this.where({ isDeleted: false });
};

/* ── Post-save hook: update movie rating stats ───────── */
reviewSchema.post('save', async function () {
  const Movie = mongoose.model('Movie');
  const movie = await Movie.findById(this.movie);
  if (movie) await movie.recalculateRatings();
});

/* ── Post-remove hook: update movie rating stats ─────── */
reviewSchema.post('findOneAndDelete', async function (doc) {
  if (!doc) return;
  const Movie = mongoose.model('Movie');
  const movie = await Movie.findById(doc.movie);
  if (movie) await movie.recalculateRatings();
});

module.exports = mongoose.model('Review', reviewSchema);
