// routes/reviews.js
const express = require('express');
const mongoose = require('mongoose');
const Review  = require('./Review');
const Movie   = require('./Movie');
const User    = require('./User');
const { protect, adminOnly, optionalAuth } = require('./mnt/user-data/outputs/watchlist-db/middleware/auth');

const router = express.Router();

/* ─────────────────────────────────────────────────────────
   THREAD STRUCTURE (for clarity):

   GET  /api/reviews/:movieSlug          → list all reviews for a movie
   POST /api/reviews/:movieSlug          → user posts a new review

   GET    /api/reviews/:movieSlug/:reviewId          → single review
   PATCH  /api/reviews/:movieSlug/:reviewId          → author edits review
   DELETE /api/reviews/:movieSlug/:reviewId          → author or admin deletes

   POST   /api/reviews/:movieSlug/:reviewId/like     → toggle like
   POST   /api/reviews/:movieSlug/:reviewId/reply    → admin posts reply (curator)
   PATCH  /api/reviews/:movieSlug/:reviewId/reply    → admin edits reply
   DELETE /api/reviews/:movieSlug/:reviewId/reply    → admin removes reply
───────────────────────────────────────────────────────── */

/* ── Helper: resolve movie by slug ──────────────────── */
async function findMovie(slug) {
  return Movie.findOne({ slug: slug.toLowerCase() });
}

/* ── Helper: populate a review for API response ─────── */
function populateReview(query) {
  return query
    .populate('author',          'username role bio')
    .populate('adminReply.author', 'username role');
}

/* ────────────────────────────────────────────────────────
   GET /api/reviews/:movieSlug
   Returns all non-deleted reviews for a movie, newest first.
   If authenticated, also marks which ones the caller liked.
──────────────────────────────────────────────────────── */
router.get('/:movieSlug', optionalAuth, async (req, res) => {
  try {
    const movie = await findMovie(req.params.movieSlug);
    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });

    const reviews = await populateReview(
      Review.find({ movie: movie._id, isDeleted: false }).sort({ createdAt: -1 })
    );

    // Attach a per-caller "didILike" flag without exposing all liker IDs
    const callerId = req.user?._id?.toString();
    const shaped = reviews.map((r) => {
      const obj       = r.toJSON();
      obj.likeCount   = r.likes.length;
      obj.didILike    = callerId ? r.likes.some((id) => id.toString() === callerId) : false;
      obj.likes       = undefined; // Don't leak the full array
      return obj;
    });

    res.json({ success: true, count: shaped.length, reviews: shaped });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Could not fetch reviews.' });
  }
});

/* ────────────────────────────────────────────────────────
   POST /api/reviews/:movieSlug
   Authenticated user posts a new review.
   One review per user per movie (enforced by unique index).
──────────────────────────────────────────────────────── */
router.post('/:movieSlug', protect, async (req, res) => {
  try {
    const movie = await findMovie(req.params.movieSlug);
    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });

    const { rating, body } = req.body;

    const review = await Review.create({
      movie:        movie._id,
      author:       req.user._id,
      rating,
      body,
      postedAsAdmin: req.user.role === 'admin',
    });

    // Increment user's review count
    await User.findByIdAndUpdate(req.user._id, { $inc: { reviewCount: 1 } });

    const populated = await populateReview(Review.findById(review._id));

    res.status(201).json({ success: true, review: populated });
  } catch (err) {
    // Duplicate review
    if (err.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'You have already reviewed this title.',
      });
    }
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(' · ') });
    }
    res.status(500).json({ success: false, message: 'Could not post review.' });
  }
});

/* ────────────────────────────────────────────────────────
   GET /api/reviews/:movieSlug/:reviewId
   Single review with full thread (review + admin reply).
──────────────────────────────────────────────────────── */
router.get('/:movieSlug/:reviewId', optionalAuth, async (req, res) => {
  try {
    const movie = await findMovie(req.params.movieSlug);
    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });

    const review = await populateReview(
      Review.findOne({ _id: req.params.reviewId, movie: movie._id, isDeleted: false })
    );

    if (!review) return res.status(404).json({ success: false, message: 'Review not found.' });

    const obj         = review.toJSON();
    const callerId    = req.user?._id?.toString();
    obj.likeCount     = review.likes.length;
    obj.didILike      = callerId ? review.likes.some((id) => id.toString() === callerId) : false;
    obj.likes         = undefined;

    res.json({ success: true, review: obj });
  } catch (err) {
    if (err.name === 'CastError') return res.status(400).json({ success: false, message: 'Invalid review ID.' });
    res.status(500).json({ success: false, message: 'Could not fetch review.' });
  }
});

/* ────────────────────────────────────────────────────────
   PATCH /api/reviews/:movieSlug/:reviewId
   Author (or admin) edits rating / body.
──────────────────────────────────────────────────────── */
router.patch('/:movieSlug/:reviewId', protect, async (req, res) => {
  try {
    const movie = await findMovie(req.params.movieSlug);
    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });

    const review = await Review.findOne({
      _id:       req.params.reviewId,
      movie:     movie._id,
      isDeleted: false,
    });

    if (!review) return res.status(404).json({ success: false, message: 'Review not found.' });

    // Only the author or admin may edit
    const isOwner = review.author.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorised to edit this review.' });
    }

    const allowed = ['rating', 'body'];
    allowed.forEach((f) => { if (req.body[f] !== undefined) review[f] = req.body[f]; });

    await review.save();

    const populated = await populateReview(Review.findById(review._id));
    res.json({ success: true, review: populated });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(' · ') });
    }
    res.status(500).json({ success: false, message: 'Could not update review.' });
  }
});

/* ────────────────────────────────────────────────────────
   DELETE /api/reviews/:movieSlug/:reviewId
   Author or admin soft-deletes a review.
──────────────────────────────────────────────────────── */
router.delete('/:movieSlug/:reviewId', protect, async (req, res) => {
  try {
    const movie = await findMovie(req.params.movieSlug);
    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });

    const review = await Review.findOne({
      _id:       req.params.reviewId,
      movie:     movie._id,
      isDeleted: false,
    });

    if (!review) return res.status(404).json({ success: false, message: 'Review not found.' });

    const isOwner = review.author.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorised to delete this review.' });
    }

    // Soft delete
    review.isDeleted = true;
    await review.save();

    // Decrement user's review count
    await User.findByIdAndUpdate(review.author, { $inc: { reviewCount: -1 } });

    res.json({ success: true, message: 'Review removed.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Could not delete review.' });
  }
});

/* ────────────────────────────────────────────────────────
   POST /api/reviews/:movieSlug/:reviewId/like
   Toggle like/unlike for the authenticated user.
──────────────────────────────────────────────────────── */
router.post('/:movieSlug/:reviewId/like', protect, async (req, res) => {
  try {
    const movie = await findMovie(req.params.movieSlug);
    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });

    const review = await Review.findOne({
      _id:       req.params.reviewId,
      movie:     movie._id,
      isDeleted: false,
    });

    if (!review) return res.status(404).json({ success: false, message: 'Review not found.' });

    const userId   = req.user._id;
    const alreadyLiked = review.likes.some((id) => id.toString() === userId.toString());

    if (alreadyLiked) {
      review.likes = review.likes.filter((id) => id.toString() !== userId.toString());
    } else {
      review.likes.push(userId);
    }

    await review.save();

    res.json({
      success:   true,
      liked:     !alreadyLiked,
      likeCount: review.likes.length,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Could not toggle like.' });
  }
});

/* ══════════════════════════════════════════════════════
   THREADED ADMIN REPLIES
   The curator (admin) can post, edit, or delete ONE reply
   per review — forming a clean two-level thread:

     Review (user)
       └─ Admin Reply (curator)
══════════════════════════════════════════════════════ */

/* ────────────────────────────────────────────────────────
   POST /api/reviews/:movieSlug/:reviewId/reply
   Curator posts a reply to a review.
   Only one reply per review — returns 400 if one exists.
──────────────────────────────────────────────────────── */
router.post('/:movieSlug/:reviewId/reply', protect, adminOnly, async (req, res) => {
  try {
    const movie = await findMovie(req.params.movieSlug);
    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });

    const review = await Review.findOne({
      _id:       req.params.reviewId,
      movie:     movie._id,
      isDeleted: false,
    });

    if (!review) return res.status(404).json({ success: false, message: 'Review not found.' });

    if (review.adminReply) {
      return res.status(400).json({
        success: false,
        message: 'A curator reply already exists. Use PATCH to edit it.',
      });
    }

    const { body } = req.body;
    if (!body || !body.trim()) {
      return res.status(400).json({ success: false, message: 'Reply body is required.' });
    }

    review.adminReply = {
      author: req.user._id,
      body:   body.trim(),
    };

    await review.save();

    const populated = await populateReview(Review.findById(review._id));
    res.status(201).json({ success: true, review: populated });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(' · ') });
    }
    res.status(500).json({ success: false, message: 'Could not post reply.' });
  }
});

/* ────────────────────────────────────────────────────────
   PATCH /api/reviews/:movieSlug/:reviewId/reply
   Curator edits their existing reply.
──────────────────────────────────────────────────────── */
router.patch('/:movieSlug/:reviewId/reply', protect, adminOnly, async (req, res) => {
  try {
    const movie = await findMovie(req.params.movieSlug);
    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });

    const review = await Review.findOne({
      _id:       req.params.reviewId,
      movie:     movie._id,
      isDeleted: false,
    });

    if (!review) return res.status(404).json({ success: false, message: 'Review not found.' });
    if (!review.adminReply) return res.status(404).json({ success: false, message: 'No reply to edit.' });

    const { body } = req.body;
    if (!body || !body.trim()) {
      return res.status(400).json({ success: false, message: 'Reply body is required.' });
    }

    review.adminReply.body     = body.trim();
    review.adminReply.editedAt = new Date();

    await review.save();

    const populated = await populateReview(Review.findById(review._id));
    res.json({ success: true, review: populated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Could not edit reply.' });
  }
});

/* ────────────────────────────────────────────────────────
   DELETE /api/reviews/:movieSlug/:reviewId/reply
   Curator removes their reply from a review.
──────────────────────────────────────────────────────── */
router.delete('/:movieSlug/:reviewId/reply', protect, adminOnly, async (req, res) => {
  try {
    const movie = await findMovie(req.params.movieSlug);
    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });

    const review = await Review.findOne({
      _id:       req.params.reviewId,
      movie:     movie._id,
      isDeleted: false,
    });

    if (!review) return res.status(404).json({ success: false, message: 'Review not found.' });
    if (!review.adminReply) return res.status(404).json({ success: false, message: 'No reply to remove.' });

    review.adminReply = null;
    await review.save();

    res.json({ success: true, message: 'Curator reply removed.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Could not remove reply.' });
  }
});

module.exports = router;
