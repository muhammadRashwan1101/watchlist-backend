// routes/auth.js
const express = require('express');
const jwt     = require('jsonwebtoken');
const User    = require('./User');
const { protect } = require('./mnt/user-data/outputs/watchlist-db/middleware/auth');

const router = express.Router();

/* ── Helper: sign a JWT ──────────────────────────────── */
const signToken = (userId) =>
  jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

/* ── Helper: send token response ────────────────────── */
const sendToken = (user, statusCode, res) => {
  const token = signToken(user._id);
  res.status(statusCode).json({
    success: true,
    token,
    user,
  });
};

/* ────────────────────────────────────────────────────────
   POST /api/auth/register
   Body: { username, email, password }
   Creates a new regular user account.
   (Admin is created only via the seed script — never via API)
──────────────────────────────────────────────────────── */
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // Prevent anyone from self-assigning admin role
    const user = await User.create({
      username,
      email,
      password,
      role: 'user', // Always forced to 'user'
    });

    sendToken(user, 201, res);
  } catch (err) {
    // Handle duplicate key errors nicely
    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern)[0];
      return res.status(400).json({
        success: false,
        message: `That ${field} is already taken.`,
      });
    }

    // Validation errors
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(' · ') });
    }

    res.status(500).json({ success: false, message: 'Server error during registration.' });
  }
});

/* ────────────────────────────────────────────────────────
   POST /api/auth/login
   Body: { email, password }
──────────────────────────────────────────────────────── */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.',
      });
    }

    // Explicitly select password (it's excluded by default)
    const user = await User.findOne({ email }).select('+password');

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    sendToken(user, 200, res);
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error during login.' });
  }
});

/* ────────────────────────────────────────────────────────
   GET /api/auth/me
   Returns the currently authenticated user's profile.
──────────────────────────────────────────────────────── */
router.get('/me', protect, async (req, res) => {
  res.json({ success: true, user: req.user });
});

/* ────────────────────────────────────────────────────────
   PATCH /api/auth/me
   Body: { username?, bio? }
   Lets a user update their own display name / bio.
──────────────────────────────────────────────────────── */
router.patch('/me', protect, async (req, res) => {
  try {
    const allowed = ['username', 'bio'];
    const updates = {};
    allowed.forEach((field) => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    const user = await User.findByIdAndUpdate(
      req.user._id,
      updates,
      { new: true, runValidators: true }
    );

    res.json({ success: true, user });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(' · ') });
    }
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

module.exports = router;
