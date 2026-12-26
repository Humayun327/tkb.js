#!/usr/bin/env node

'use strict';

// ── npx add-security ──────────────────────────────────────────────────────────
// Installs and wires a full security stack into any Tkbjs project:
//
//  ✔ helmet          — HTTP security headers (XSS, clickjacking, MIME sniffing)
//  ✔ express-rate-limit — brute-force & DDoS protection
//  ✔ express-mongo-sanitize — NoSQL injection prevention
//  ✔ xss-clean       — XSS attack sanitization
//  ✔ hpp             — HTTP parameter pollution prevention
//  ✔ cors            — strict CORS policy
//  ✔ bcryptjs        — password hashing
//  ✔ jsonwebtoken    — JWT auth tokens
//  ✔ express-validator — input validation
//  ✔ dotenv-safe     — enforces all required .env variables exist
//  ✔ morgan          — HTTP request logging
//  ✔ compression     — gzip responses
// ─────────────────────────────────────────────────────────────────────────────

const path  = require('path');
const fs    = require('fs-extra');
const chalk = require('chalk');
const ora   = require('ora');
const execa = require('execa');
const boxen = require('boxen');

const SECURITY_DEPS = [
  'helmet',
  'express-rate-limit',
  'express-mongo-sanitize',
  'xss-clean',
  'hpp',
  'cors',
  'bcryptjs',
  'jsonwebtoken',
  'express-validator',
  'dotenv-safe',
  'morgan',
  'compression',
];

async function main() {
  const cwd = process.cwd();

  const pkgPath = path.join(cwd, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    console.error(chalk.red('\n  ✖  No package.json found. Run this inside a Tkbjs project.\n'));
    process.exit(1);
  }

  console.log('\n' + chalk.bold.cyan('  ⚡ Tkbjs — Adding Full Security Layer') + '\n');

  // ── Step 1: Install packages ───────────────────────────────────────────────
  const s1 = ora({ text: 'Installing security packages...', color: 'cyan' }).start();
  try {
    await execa('npm', ['install', ...SECURITY_DEPS], { cwd });
    s1.succeed(chalk.green(`${SECURITY_DEPS.length} security packages installed`));
  } catch (err) {
    s1.fail(chalk.red('npm install failed'));
    console.error(err.stderr || err.message);
    process.exit(1);
  }

  // ── Step 2: Write security middleware ──────────────────────────────────────
  const s2 = ora({ text: 'Writing security middleware...', color: 'cyan' }).start();
  const middlewareDir = path.join(cwd, 'src', 'middleware');
  fs.mkdirSync(middlewareDir, { recursive: true });
  fs.writeFileSync(path.join(middlewareDir, 'security.js'), securityMiddleware());
  fs.writeFileSync(path.join(middlewareDir, 'auth.js'),     authMiddleware());
  fs.writeFileSync(path.join(middlewareDir, 'validate.js'), validateMiddleware());
  fs.writeFileSync(path.join(middlewareDir, 'errorHandler.js'), errorHandlerMiddleware());
  s2.succeed(chalk.green('Security middleware files created'));

  // ── Step 3: Write auth utils ───────────────────────────────────────────────
  const s3 = ora({ text: 'Writing auth utilities...', color: 'cyan' }).start();
  const utilsDir = path.join(cwd, 'src', 'utils');
  fs.mkdirSync(utilsDir, { recursive: true });
  fs.writeFileSync(path.join(utilsDir, 'hash.js'),  hashUtils());
  fs.writeFileSync(path.join(utilsDir, 'token.js'), tokenUtils());
  fs.writeFileSync(path.join(utilsDir, 'sanitize.js'), sanitizeUtils());
  s3.succeed(chalk.green('Auth utilities created'));

  // ── Step 4: Write secure .env.example ─────────────────────────────────────
  const s4 = ora({ text: 'Writing .env.example...', color: 'cyan' }).start();
  const envExamplePath = path.join(cwd, '.env.example');
  fs.writeFileSync(envExamplePath, envExample());

  // Add JWT_SECRET + security vars to existing .env if not present
  const envPath = path.join(cwd, '.env');
  if (fs.existsSync(envPath)) {
    let env = fs.readFileSync(envPath, 'utf8');
    if (!env.includes('JWT_SECRET')) {
      fs.appendFileSync(envPath, securityEnvVars());
    }
  } else {
    fs.writeFileSync(envPath, securityEnvVars());
  }
  s4.succeed(chalk.green('.env updated with security variables'));

  // ── Step 5: Patch src/index.js ────────────────────────────────────────────
  const s5 = ora({ text: 'Patching src/index.js with security middleware...', color: 'cyan' }).start();
  const indexPath = path.join(cwd, 'src', 'index.js');

  if (fs.existsSync(indexPath)) {
    let src = fs.readFileSync(indexPath, 'utf8');

    if (!src.includes('middleware/security')) {
      // Add security require after dotenv
      const secRequire = `const security = require('./middleware/security');\nconst errorHandler = require('./middleware/errorHandler');`;
      if (src.includes("require('dotenv').config()")) {
        src = src.replace(
          "require('dotenv').config();",
          `require('dotenv').config();\n${secRequire}`
        );
      }

      // Remove the template's permissive app.use(cors()) — security.js installs a strict CORS policy.
      // If it stays, it runs first and allows every origin.
      src = src.replace(/^[ \t]*app\.use\(cors\(\)\);?[ \t]*\r?\n/m, '');

      // Add security middleware before the body parsers / routes
      if (/app\.use\(express\.json\([^)]*\)\);?/.test(src)) {
        src = src.replace(
          /app\.use\(express\.json\([^)]*\)\);?/,
          `// ── Security middleware (helmet, CORS, rate limits, sanitizing) ──\nsecurity(app);\n\napp.use(express.json({ limit: '10kb' }));`
        );
      } else {
        src = src.replace(
          /(const app\s*=\s*express\(\);?[^\n]*\n)/,
          `$1\n// ── Security middleware (helmet, CORS, rate limits, sanitizing) ──\nsecurity(app);\n`
        );
      }

      // Mount the new routes folder (health + /api/auth/*) in place of the old single-file router
      src = src.replace(/require\((['"])\.\/router\1\)/, "require('./routes')");

      // Add error handler right before listen. Test for the *mount call*, not the word
      // "errorHandler", which the require line above has already added.
      if (src.includes('app.listen') && !src.includes('app.use(errorHandler)')) {
        src = src.replace(
          /app\.listen/,
          `// ── Global error handler (must be last) ──\napp.use(errorHandler);\n\napp.listen`
        );
      }

      fs.writeFileSync(indexPath, src);
      s5.succeed(chalk.green('src/index.js patched with full security stack'));
    } else {
      s5.succeed(chalk.green('src/index.js already secured'));
    }
  } else {
    // Create a secure index.js from scratch
    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(indexPath, secureIndexJs());
    s5.succeed(chalk.green('src/index.js created with full security stack'));
  }

  // ── Step 6: Write secure router with examples ──────────────────────────────
  const s6 = ora({ text: 'Writing secure API routes...', color: 'cyan' }).start();
  const routesDir = path.join(cwd, 'src', 'routes');
  fs.mkdirSync(routesDir, { recursive: true });
  fs.writeFileSync(path.join(routesDir, 'auth.js'),  authRoutes());
  fs.writeFileSync(path.join(routesDir, 'index.js'), routesIndex());
  s6.succeed(chalk.green('Secure auth routes created'));

  // ── Step 7: Update .gitignore ──────────────────────────────────────────────
  const gitignorePath = path.join(cwd, '.gitignore');
  const gitignoreAdditions = `\n# Security — never commit these\n.env\n.env.*\n!.env.example\n*.pem\n*.key\n*.cert\n`;
  if (fs.existsSync(gitignorePath)) {
    const existing = fs.readFileSync(gitignorePath, 'utf8');
    if (!existing.includes('*.pem')) fs.appendFileSync(gitignorePath, gitignoreAdditions);
  } else {
    fs.writeFileSync(gitignorePath, gitignoreAdditions);
  }

  // ── Step 8: Update package.json ───────────────────────────────────────────
  const pkg = fs.readJsonSync(pkgPath);
  if (!pkg.tkbjs) pkg.tkbjs = {};
  pkg.tkbjs.security = true;
  fs.writeJsonSync(pkgPath, pkg, { spaces: 2 });

  // ── Done ──────────────────────────────────────────────────────────────────
  console.log(
    '\n' +
    boxen(
      chalk.bold.green('✔  Full Security Stack Added!\n\n') +
      chalk.bold.white('  Protection layers:\n') +
      chalk.green('  ✔ ') + chalk.white('Helmet        ') + chalk.gray('— XSS, clickjacking, MIME headers\n') +
      chalk.green('  ✔ ') + chalk.white('Rate Limiting ') + chalk.gray('— 100 req/15min per IP (brute force)\n') +
      chalk.green('  ✔ ') + chalk.white('NoSQL Inject  ') + chalk.gray('— MongoDB injection prevention\n') +
      chalk.green('  ✔ ') + chalk.white('XSS Clean     ') + chalk.gray('— sanitizes all user input\n') +
      chalk.green('  ✔ ') + chalk.white('HPP           ') + chalk.gray('— HTTP parameter pollution blocked\n') +
      chalk.green('  ✔ ') + chalk.white('CORS          ') + chalk.gray('— strict origin policy\n') +
      chalk.green('  ✔ ') + chalk.white('JWT Auth      ') + chalk.gray('— token-based authentication\n') +
      chalk.green('  ✔ ') + chalk.white('Bcrypt        ') + chalk.gray('— passwords hashed (salt 12)\n') +
      chalk.green('  ✔ ') + chalk.white('Input Valid.  ') + chalk.gray('— all inputs validated & sanitized\n') +
      chalk.green('  ✔ ') + chalk.white('Body Limit    ') + chalk.gray('— 10kb max payload (DDoS guard)\n') +
      chalk.green('  ✔ ') + chalk.white('Morgan Logs   ') + chalk.gray('— all requests logged\n') +
      chalk.green('  ✔ ') + chalk.white('Compression   ') + chalk.gray('— gzip responses\n\n') +
      chalk.bold.white('  New files:\n') +
      chalk.cyan('  src/middleware/security.js   ') + chalk.gray('← all security middleware\n') +
      chalk.cyan('  src/middleware/auth.js       ') + chalk.gray('← JWT protect() function\n') +
      chalk.cyan('  src/middleware/validate.js   ') + chalk.gray('← input validation rules\n') +
      chalk.cyan('  src/middleware/errorHandler.js ') + chalk.gray('← global error handler\n') +
      chalk.cyan('  src/utils/hash.js            ') + chalk.gray('← bcrypt password hashing\n') +
      chalk.cyan('  src/utils/token.js           ') + chalk.gray('← JWT sign & verify\n') +
      chalk.cyan('  src/utils/sanitize.js        ') + chalk.gray('← input sanitization\n') +
      chalk.cyan('  src/routes/auth.js           ') + chalk.gray('← /api/auth/register & /login\n\n') +
      chalk.gray('  Run:\n') +
      chalk.cyan('  npm start tkbjs'),
      { padding: 1, margin: { top: 1, bottom: 1 }, borderStyle: 'round', borderColor: 'green' }
    )
  );
}

// ─── Security middleware ──────────────────────────────────────────────────────
function securityMiddleware() {
  return `'use strict';

const helmet      = require('helmet');
const rateLimit   = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const xss         = require('xss-clean');
const hpp         = require('hpp');
const cors        = require('cors');
const compression = require('compression');
const morgan      = require('morgan');

module.exports = function applySecurity(app) {

  // ── 1. Gzip compression ────────────────────────────────────────────────────
  app.use(compression());

  // ── 2. HTTP request logger ─────────────────────────────────────────────────
  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  }

  // ── 3. Security headers (helmet) ───────────────────────────────────────────
  // Protects against: XSS, clickjacking, MIME sniffing, content injection
  const isProd = process.env.NODE_ENV === 'production';
  app.use(helmet({
    // HSTS and upgrade-insecure-requests only make sense over HTTPS — on http://localhost
    // they can make some browsers refuse to load the page's own CSS/JS.
    hsts: isProd,
    contentSecurityPolicy: {
      directives: {
        upgradeInsecureRequests: isProd ? [] : null,
        defaultSrc:  ["'self'"],
        styleSrc:    ["'self'", "'unsafe-inline'", 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'cdn.tailwindcss.com'],
        fontSrc:     ["'self'", 'fonts.gstatic.com', 'cdn.jsdelivr.net'],
        scriptSrc:   ["'self'", "'unsafe-inline'", 'cdn.jsdelivr.net', 'cdn.tailwindcss.com'],
        imgSrc:      ["'self'", 'data:', 'blob:'],
        connectSrc:  ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }));

  // ── 4. CORS — strict origin policy ────────────────────────────────────────
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000')
    .split(',').map(o => o.trim());

  // Allowed: no Origin header (curl, server-to-server, same-origin GET), origins listed in
  // ALLOWED_ORIGINS, and this server's own origin (so the bundled frontend works on any PORT).
  // Everything else is rejected — in development too.
  app.use(cors((req, cb) => {
    const origin     = req.header('Origin');
    const ownOrigin  = \`\${req.protocol}://\${req.get('host')}\`;
    const allowed    = !origin || origin === ownOrigin || allowedOrigins.includes(origin);

    if (!allowed) return cb(new Error(\`CORS: Origin "\${origin}" not allowed\`));

    cb(null, {
      origin:         true,
      methods:        ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials:    true,
      maxAge:         86400, // preflight cache 24h
    });
  }));

  // ── 5. Body limit — prevent large payload DDoS ────────────────────────────
  const express = require('express');
  app.use(express.json({ limit: '10kb' }));
  app.use(express.urlencoded({ extended: true, limit: '10kb' }));

  // ── 6. Rate limiting — brute force & DDoS protection ──────────────────────
  const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max:      100,             // 100 requests per IP per window
    message:  { success: false, message: 'Too many requests. Please try again in 15 minutes.' },
    standardHeaders: true,
    legacyHeaders:   false,
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max:      10,  // only 10 login attempts per 15 min
    message:  { success: false, message: 'Too many login attempts. Please try again in 15 minutes.' },
    standardHeaders: true,
    legacyHeaders:   false,
  });

  app.use('/api', globalLimiter);
  app.use('/api/auth/login',    authLimiter);
  app.use('/api/auth/register', authLimiter);

  // ── 7. NoSQL injection prevention ─────────────────────────────────────────
  // Strips $ and . from request body, query, params
  app.use(mongoSanitize({ replaceWith: '_' }));

  // ── 8. XSS attack prevention ───────────────────────────────────────────────
  // Sanitizes all input — strips <script> tags etc.
  app.use(xss());

  // ── 9. HTTP Parameter Pollution prevention ─────────────────────────────────
  app.use(hpp({
    whitelist: ['sort', 'fields', 'page', 'limit', 'filter'],
  }));

  // ── 10. Hide server fingerprint ────────────────────────────────────────────
  app.disable('x-powered-by');
};
`;
}

// ─── Auth middleware (JWT protect) ────────────────────────────────────────────
function authMiddleware() {
  return `'use strict';

const jwt = require('jsonwebtoken');

/**
 * protect — middleware to guard private routes
 * Usage:  router.get('/profile', protect, handler)
 */
exports.protect = (req, res, next) => {
  let token;

  // Accept token from Authorization header OR cookie
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.jwt) {
    token = req.cookies.jwt;
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authenticated. Please log in.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ success: false, message: 'Invalid token. Please log in.' });
  }
};

/**
 * restrictTo — role-based access control
 * Usage:  router.delete('/users/:id', protect, restrictTo('admin'), handler)
 */
exports.restrictTo = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
  }
  next();
};
`;
}

// ─── Validate middleware ──────────────────────────────────────────────────────
function validateMiddleware() {
  return `'use strict';

const { body, param, query, validationResult } = require('express-validator');

/**
 * handleValidation — call at end of every validation chain
 * Usage:  router.post('/register', [...rules], handleValidation, handler)
 */
exports.handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors:  errors.array().map(e => ({ field: e.path, message: e.msg })),
    });
  }
  next();
};

// ── Reusable validation rule sets ────────────────────────────────────────────

exports.registerRules = [
  body('name')
    .trim().notEmpty().withMessage('Name is required')
    .isLength({ min: 2, max: 50 }).withMessage('Name must be 2–50 characters')
    .escape(),

  body('email')
    .trim().notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email')
    .normalizeEmail(),

  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)/)
    .withMessage('Password must contain uppercase, lowercase and a number'),
];

exports.loginRules = [
  body('email')
    .trim().notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email')
    .normalizeEmail(),

  body('password')
    .notEmpty().withMessage('Password is required'),
];

exports.idRules = [
  param('id')
    .notEmpty().withMessage('ID is required')
    .isAlphanumeric().withMessage('Invalid ID format')
    .escape(),
];
`;
}

// ─── Error handler middleware ─────────────────────────────────────────────────
function errorHandlerMiddleware() {
  return `'use strict';

module.exports = (err, req, res, next) => {
  // Log in dev, not in prod
  if (process.env.NODE_ENV === 'development') {
    console.error('\\n[ERROR]', err.stack);
  } else {
    console.error('[ERROR]', err.message);
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return res.status(400).json({ success: false, message: \`\${field} already in use\` });
  }

  // Mongoose validation
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map(e => e.message);
    return res.status(400).json({ success: false, message: messages.join('. ') });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError')  return res.status(401).json({ success: false, message: 'Invalid token' });
  if (err.name === 'TokenExpiredError')  return res.status(401).json({ success: false, message: 'Token expired' });

  // CORS error
  if (err.message && err.message.startsWith('CORS')) {
    return res.status(403).json({ success: false, message: err.message });
  }

  // Default
  const status  = err.statusCode || err.status || 500;
  const message = err.message    || 'Internal server error';

  res.status(status).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};
`;
}

// ─── Hash utils ───────────────────────────────────────────────────────────────
function hashUtils() {
  return `'use strict';

const bcrypt = require('bcryptjs');

const SALT_ROUNDS = 12;

/**
 * Hash a plain-text password
 * @param {string} password
 * @returns {Promise<string>} hashed password
 */
exports.hashPassword = async (password) => {
  return bcrypt.hash(password, SALT_ROUNDS);
};

/**
 * Compare a plain-text password with a hash
 * @param {string} password   — plain text
 * @param {string} hash       — stored hash
 * @returns {Promise<boolean>}
 */
exports.comparePassword = async (password, hash) => {
  return bcrypt.compare(password, hash);
};
`;
}

// ─── Token utils ──────────────────────────────────────────────────────────────
function tokenUtils() {
  return `'use strict';

const jwt = require('jsonwebtoken');

/**
 * Sign a JWT token
 * @param {object} payload — data to embed (e.g. { id, role })
 * @param {string} expiresIn — e.g. '7d', '1h'
 * @returns {string} signed token
 */
exports.signToken = (payload, expiresIn = process.env.JWT_EXPIRES_IN || '7d') => {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn });
};

/**
 * Verify a JWT token
 * @param {string} token
 * @returns {object} decoded payload
 */
exports.verifyToken = (token) => {
  return jwt.verify(token, process.env.JWT_SECRET);
};

/**
 * Send token as JSON response + set cookie
 */
exports.sendToken = (res, statusCode, user, token) => {
  const cookieOptions = {
    expires:  new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    httpOnly: true,  // not accessible via JS
    secure:   process.env.NODE_ENV === 'production', // HTTPS only in prod
    sameSite: 'strict',
  };

  res.cookie('jwt', token, cookieOptions);

  // Remove password from output
  user.password = undefined;

  res.status(statusCode).json({
    success: true,
    token,
    user,
  });
};
`;
}

// ─── Sanitize utils ───────────────────────────────────────────────────────────
function sanitizeUtils() {
  return `'use strict';

/**
 * Strip HTML tags from a string
 */
exports.stripHtml = (str) => {
  if (typeof str !== 'string') return str;
  return str.replace(/<[^>]*>/g, '').trim();
};

/**
 * Sanitize an entire object recursively
 */
exports.sanitizeObject = (obj) => {
  if (typeof obj === 'string') return exports.stripHtml(obj);
  if (Array.isArray(obj))     return obj.map(exports.sanitizeObject);
  if (obj && typeof obj === 'object') {
    return Object.fromEntries(
      Object.entries(obj).map(([k, v]) => [k, exports.sanitizeObject(v)])
    );
  }
  return obj;
};

/**
 * Check if a string looks like a NoSQL injection attempt
 */
exports.isSuspicious = (str) => {
  const patterns = [/\\$where/i, /\\$ne/i, /\\$gt/i, /\\$lt/i, /\\$regex/i, /<script/i, /javascript:/i];
  return patterns.some(p => p.test(str));
};
`;
}

// ─── Auth routes ─────────────────────────────────────────────────────────────
function authRoutes() {
  return `'use strict';

const router   = require('express').Router();
const crypto   = require('crypto');
const { hashPassword, comparePassword } = require('../utils/hash');
const { signToken, sendToken }           = require('../utils/token');
const { protect }                        = require('../middleware/auth');
const { registerRules, loginRules, handleValidation } = require('../middleware/validate');

// ── Demo user store (in memory) ───────────────────────────────────────────────
// Works out of the box and is safe (passwords are bcrypt-hashed, logins are verified),
// but users disappear when the server restarts.
// TODO: replace the three helpers below with real queries to your database.
const users = new Map(); // email -> { id, name, email, password(hash), role }

const findUserByEmail = async (email) => users.get(email) || null;
const createUser      = async (data)  => { users.set(data.email, data); return data; };

// A fixed dummy hash: comparing against it when the email is unknown keeps login timing
// the same either way, so attackers can't discover which emails are registered.
const DUMMY_HASH = '$2a$12$C6UzMDM.H6dfI/f/IKcEeO5nHq9VQy1oVhX9mN9b0Y1m1m1m1m1m1';

const publicUser = ({ id, name, email, role }) => ({ id, name, email, role });

// ── POST /api/auth/register ───────────────────────────────────────────────────
router.post('/register', registerRules, handleValidation, async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    if (await findUserByEmail(email)) {
      return res.status(409).json({ success: false, message: 'Email already registered' });
    }

    // role is ALWAYS 'user' here — never read it from the request body (privilege escalation).
    const user = await createUser({
      id: crypto.randomUUID(),
      name,
      email,
      password: await hashPassword(password),
      role: 'user',
    });

    const token = signToken({ id: user.id, role: user.role });
    sendToken(res, 201, publicUser(user), token);
  } catch (err) { next(err); }
});

// ── POST /api/auth/login ──────────────────────────────────────────────────────
router.post('/login', loginRules, handleValidation, async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user  = await findUserByEmail(email);
    const valid = await comparePassword(password, user ? user.password : DUMMY_HASH);

    if (!user || !valid) {
      // Same message for "no such user" and "wrong password"
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const token = signToken({ id: user.id, role: user.role });
    sendToken(res, 200, publicUser(user), token);
  } catch (err) { next(err); }
});

// ── GET /api/auth/me — protected route example ────────────────────────────────
router.get('/me', protect, (req, res) => {
  res.json({ success: true, user: req.user });
});

// ── POST /api/auth/logout ─────────────────────────────────────────────────────
router.post('/logout', (req, res) => {
  res.cookie('jwt', 'logged_out', { httpOnly: true, expires: new Date(0) });
  res.json({ success: true, message: 'Logged out successfully' });
});

module.exports = router;
`;
}

// ─── Routes index ─────────────────────────────────────────────────────────────
function routesIndex() {
  return `'use strict';

const router = require('express').Router();

router.get('/health',  (req, res) => res.json({ status: 'ok', framework: 'tkbjs', secure: true }));
router.get('/version', (req, res) => res.json({ version: '1.0.0', security: 'enabled' }));

router.use('/auth', require('./auth'));

// Add your own routes below:
// router.use('/users',    require('./users'));
// router.use('/products', require('./products'));

module.exports = router;
`;
}

// ─── Secure index.js (created from scratch if not exists) ────────────────────
function secureIndexJs() {
  return `require('dotenv').config();
const express      = require('express');
const path         = require('path');
const security     = require('./middleware/security');
const errorHandler = require('./middleware/errorHandler');
const routes       = require('./routes');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Security middleware ──────────────────────────────────────────────────────
security(app);

// ── Static frontend ──────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, '..', 'public')));

// ── API routes ───────────────────────────────────────────────────────────────
app.use('/api', routes);

// ── SPA fallback ─────────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ── Global error handler (must be last) ──────────────────────────────────────
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(\`\\n  ⚡  Tkbjs  running at http://localhost:\${PORT}\`);
  console.log(\`  🔒  Security: ENABLED\\n\`);
});
`;
}

// ─── .env.example ─────────────────────────────────────────────────────────────
function envExample() {
  return `# Server
PORT=3000
NODE_ENV=development

# Security — CHANGE THESE IN PRODUCTION
JWT_SECRET=your-super-secret-jwt-key-min-32-chars-long
JWT_EXPIRES_IN=7d

# CORS — comma separated list of allowed origins
ALLOWED_ORIGINS=http://localhost:3000,https://yourdomain.com

# Database (fill in your actual values)
# MONGO_URI=mongodb://localhost:27017/myapp
# MYSQL_HOST=localhost
# MYSQL_PORT=3306
# MYSQL_USER=root
# MYSQL_PASS=
# MYSQL_DB=myapp
# PG_HOST=localhost
# PG_PORT=5432
# PG_USER=postgres
# PG_PASS=
# PG_DB=myapp
`;
}

function securityEnvVars() {
  const secret = require('crypto').randomBytes(32).toString('hex');
  return `
# ── Security ──
JWT_SECRET=${secret}
JWT_EXPIRES_IN=7d
ALLOWED_ORIGINS=http://localhost:3000
`;
}

main().catch(err => {
  console.error(chalk.red('\n  ✖  Error:'), err.message);
  process.exit(1);
});
