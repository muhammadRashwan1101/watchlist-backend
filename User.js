// models/User.js
const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');

/**
 * USER SCHEMA
 * ─────────────────────────────────────────────────────────
 * Covers both regular visitors and the single curator/admin.
 * role: 'user' | 'admin'
 *
 * The admin is identified by role:'admin' — there should be
 * exactly one in the DB (created via the seed script).
 */
const userSchema = new mongoose.Schema(
  {
    // Display name shown on reviews (e.g. "Rustam", "Anonymous")
    username: {
      type:      String,
      required:  [true, 'Username is required'],
      unique:    true,
      trim:      true,
      minlength: [2,  'Username must be at least 2 characters'],
      maxlength: [60, 'Username cannot exceed 60 characters'],
    },

    // Email is required for auth; never exposed in review API responses
    email: {
      type:      String,
      required:  [true, 'Email is required'],
      unique:    true,
      lowercase: true,
      trim:      true,
      match: [
        /^\S+@\S+\.\S+$/,
        'Please provide a valid email address',
      ],
    },

    // Hashed with bcrypt (see pre-save hook below)
    password: {
      type:     String,
      required: [true, 'Password is required'],
      minlength: [6,  'Password must be at least 6 characters'],
      select:   false, // Never returned in queries by default
    },

    // 'user'  → regular visitor who can post/like reviews
    // 'admin' → the curator who can reply to and delete any review
    role: {
      type:    String,
      enum:    ['user', 'admin'],
      default: 'user',
    },

    // Optional profile info shown alongside reviews
    bio: {
      type:      String,
      maxlength: [200, 'Bio cannot exceed 200 characters'],
      default:   '',
    },

    // How many reviews this user has posted (denormalised for speed)
    reviewCount: {
      type:    Number,
      default: 0,
    },
  },
  {
    timestamps: true, // createdAt, updatedAt
    toJSON: {
      // Remove password and __v from any JSON output
      transform(_, ret) {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

/* ── Indexes ─────────────────────────────────────────── */
// email and username already indexed via unique:true above
userSchema.index({ role: 1 });

/* ── Pre-save: hash password if changed ─────────────── */
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

/* ── Instance method: compare passwords ──────────────── */
userSchema.methods.comparePassword = async function (candidatePassword) {
  // We need password selected explicitly since select:false
  return bcrypt.compare(candidatePassword, this.password);
};

/* ── Virtual: isAdmin ────────────────────────────────── */
userSchema.virtual('isAdmin').get(function () {
  return this.role === 'admin';
});

module.exports = mongoose.model('User', userSchema);
