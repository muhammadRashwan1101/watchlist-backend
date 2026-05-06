// middleware/auth.js
const jwt  = require('jsonwebtoken');
const User = require('../../../../../User');

/**
 * protect
 * ────────────────────────────────────────────────────────
 * Verifies the Bearer JWT in the Authorization header.
 * Attaches the full User document to req.user on success.
 */
const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authenticated — please log in.',
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Fetch fresh user (catches deleted accounts)
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'The user belonging to this token no longer exists.',
      });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token — please log in again.',
    });
  }
};

/**
 * adminOnly
 * ────────────────────────────────────────────────────────
 * Must be used AFTER protect.
 * Restricts the route to users with role:'admin'.
 */
const adminOnly = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Curator access only.',
    });
  }
  next();
};

/**
 * optionalAuth
 * ────────────────────────────────────────────────────────
 * Like protect but doesn't fail if no token is present.
 * Useful for public routes that behave differently for
 * logged-in users (e.g. marking which reviews you've liked).
 */
const optionalAuth = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) return next(); // Anonymous — that's fine

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user    = await User.findById(decoded.id).select('-password');
    if (user) req.user = user;
  } catch {
    // Expired/invalid token on a public route → just ignore it
  }

  next();
};

module.exports = { protect, adminOnly, optionalAuth };
