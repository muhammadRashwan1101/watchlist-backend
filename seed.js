// seed/seed.js
/**
 * SEED SCRIPT
 * ─────────────────────────────────────────────────────────
 * Run with:  node seed/seed.js
 *
 * Creates:
 *   1. The admin / curator account (role: 'admin')
 *   2. All 9 curated movies from The Watchlist
 *
 * Safe to run multiple times — uses upsert so it won't
 * create duplicates. It WILL update movie metadata.
 *
 * ⚠️  Change ADMIN_PASSWORD before deploying anywhere real.
 */

require('dotenv').config();

const mongoose = require('mongoose');
const User     = require('./User');
const Movie    = require('./Movie');

/* ── Admin credentials (change these!) ──────────────── */
const ADMIN = {
  username: 'curator',
  email:    'curator@thewatchlist.app',
  password: 'admin@1101',  // ← CHANGE BEFORE PRODUCTION
  role:     'admin',
  bio:      'Your dispised con artist',
};

/* ── The 9 curated titles ─────────────────────────────── */
const MOVIES = [
  // ── SHOWS ──────────────────────────────────────────────
  {
    slug:            'severance',
    title:           'Severance',
    type:            'show',
    year:            2022,
    genre:           'Psychological Thriller',
    platform:        'Apple TV+',
    director:        'Ben Stiller',
    vibeDescription: 'What if your work self and home self literally didn\'t know each other existed? Corporate horror at its most elegant — and somehow also funny???',
    imdbUrl:         'https://www.imdb.com/title/tt11280740/',
    trailerId:       'xEQP4VVuyrY',
    previewId:       'dTqlZkvbNVg',
  },
  {
    slug:            'mindhunter',
    title:           'Mindhunter',
    type:            'show',
    year:            2017,
    genre:           'Crime Drama',
    platform:        'Netflix',
    director:        'David Fincher',
    vibeDescription: 'The FBI agents who invented criminal profiling by sitting across from serial killers and asking "so... why tho?" Fincher produced. You can tell.',
    imdbUrl:         'https://www.imdb.com/title/tt5290382/',
    trailerId:       'oFlKiTwhd38',
    previewId:       'LR3G1lWbnUU',
  },
  {
    slug:            'leftovers',
    title:           'The Leftovers',
    type:            'show',
    year:            2014,
    genre:           'Drama',
    platform:        'HBO',
    director:        'Damon Lindelof',
    vibeDescription: '2% of humanity vanished. No reason given. Now everyone just... has to deal with it. The most emotionally annihilating show ever made. Hug someone after.',
    imdbUrl:         'https://www.imdb.com/title/tt2699128/',
    trailerId:       'FLT3YUALJno',
    previewId:       'FLT3YUALJno',
  },
  {
    slug:            'truedetective',
    title:           'True Detective Season 1',
    type:            'show',
    year:            2014,
    genre:           'Crime Drama',
    platform:        'HBO',
    director:        'Cary Joji Fukunaga',
    vibeDescription: 'McConaughey delivers a 17-year monologue about nihilism while solving murders in Louisiana. Peak television. Just Season 1. Don\'t ask about the others.',
    imdbUrl:         'https://www.imdb.com/title/tt2356777/',
    trailerId:       'fVQUcaO4AvE',
    previewId:       'fVQUcaO4AvE',
  },

  // ── MOVIES ─────────────────────────────────────────────
  {
    slug:            'nightcrawler',
    title:           'Nightcrawler',
    type:            'movie',
    year:            2014,
    genre:           'Thriller',
    platform:        null,
    director:        'Dan Gilroy',
    vibeDescription: 'Jake Gyllenhaal plays a man who reads self-help books then becomes a crime journalist with zero conscience. Terrifying because it\'s basically LinkedIn.',
    letterboxdUrl:   'https://letterboxd.com/film/nightcrawler/',
    trailerId:       'X8kYDQan8bw',
    previewId:       '1lEdwqwOttg',
  },
  {
    slug:            'prisoners',
    title:           'Prisoners',
    type:            'movie',
    year:            2013,
    genre:           'Mystery Thriller',
    platform:        null,
    director:        'Denis Villeneuve',
    vibeDescription: 'A father goes to increasingly disturbing lengths to find his missing daughter. Roger Deakins\' cinematography will make you feel cold even in summer.',
    letterboxdUrl:   'https://letterboxd.com/film/prisoners/',
    trailerId:       'bpXfcTF6iVk',
    previewId:       '2SupordEUpw',
  },
  {
    slug:            'enemy',
    title:           'Enemy',
    type:            'movie',
    year:            2013,
    genre:           'Psychological Mystery',
    platform:        null,
    director:        'Denis Villeneuve',
    vibeDescription: 'Jake Gyllenhaal finds his exact doppelgänger. Also there are spiders. Why are there spiders. Nobody fully agrees on what it means. That\'s fine. It\'s fine.',
    letterboxdUrl:   'https://letterboxd.com/film/enemy-2013/',
    trailerId:       'FJuaAWrgoUY',
    previewId:       'aVvgt3jIUsc',
  },
  {
    slug:            'nocountry',
    title:           'No Country for Old Men',
    type:            'movie',
    year:            2007,
    genre:           'Neo-Western Thriller',
    platform:        null,
    director:        'Joel & Ethan Coen',
    vibeDescription: 'A man finds a suitcase of money. The worst person alive hunts him for it. Philosophy disguised as a Western. The ending will live in your head forever.',
    letterboxdUrl:   'https://letterboxd.com/film/no-country-for-old-men/',
    trailerId:       'ZY0DG8rUnCA',
    previewId:       'ZY0DG8rUnCA',
  },
  {
    slug:            'oldboy',
    title:           'Oldboy',
    type:            'movie',
    year:            2003,
    genre:           'Neo-Noir Thriller',
    platform:        null,
    director:        'Park Chan-wook',
    vibeDescription: '"Oooooh Boy!" — the curator. A man is imprisoned for 15 years with no explanation, then released. Korean cinema at its most devastating. You will not see the ending coming.',
    letterboxdUrl:   'https://letterboxd.com/film/oldboy/',
    trailerId:       'gvQ7Z6ZCxTc',
    previewId:       'gvQ7Z6ZCxTc',
  },
];

async function seed() {
  console.log('\n🎬  The Watchlist — Seed Script\n' + '─'.repeat(40));

  try {
    console.log(process.env.MONGO_URI);
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅  Connected to MongoDB\n');

    /* ── 1. Upsert admin ─────────────────────────────── */
    let admin = await User.findOne({ role: 'admin' });

    if (admin) {
      console.log(`ℹ️   Admin already exists: ${admin.email}`);
    } else {
      admin = await User.create(ADMIN);
      console.log(`✅  Admin created: ${admin.email}`);
    }

    /* ── 2. Upsert movies ────────────────────────────── */
    console.log('\n📽   Seeding movies...\n');

    for (const data of MOVIES) {
      const movie = await Movie.findOneAndUpdate(
        { slug: data.slug },
        { $set: data },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
      );
      console.log(`  ✓  ${movie.title} (${movie.year})`);
    }

    console.log('\n✅  All movies seeded successfully.');
    console.log('\n─'.repeat(40));
    console.log('🎉  Seed complete!\n');
    console.log('   Admin login:');
    console.log(`     Email:    ${ADMIN.email}`);
    console.log(`     Password: ${ADMIN.password}`);
    console.log('\n   ⚠️  Change the admin password before going live!\n');

  } catch (err) {
    console.error('\n❌  Seed failed:', err.message);
    if (err.errors) {
      Object.values(err.errors).forEach((e) => console.error('  ·', e.message));
    }
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('   MongoDB disconnected.\n');
  }
}

seed();
