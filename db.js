// config/db.js
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();
/**
 * Connects to MongoDB using the URI from .env
 * Logs success/failure clearly so you know what's happening.
 */
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      // These are the current recommended options for Mongoose 8+
      // (useNewUrlParser etc. are no longer needed)
    });

    console.log(`\n✅  MongoDB connected: ${conn.connection.host}`);
    console.log(`    Database: ${conn.connection.name}\n`);
  } catch (error) {
    console.error(`\n❌  MongoDB connection failed: ${error.message}\n`);
    process.exit(1); // Exit hard — nothing works without the DB
  }
};

// Helpful connection event listeners for development
mongoose.connection.on('disconnected', () => {
  console.warn('⚠️  MongoDB disconnected');
});

mongoose.connection.on('reconnected', () => {
  console.log('🔄  MongoDB reconnected');
});

module.exports = connectDB;
