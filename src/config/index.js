'use strict';

const path = require('path');
const dotenv = require('dotenv');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
dotenv.config({ path: path.join(ROOT_DIR, '.env') });

function toInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function toPositiveNumber(value, fallback) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const rawEnv = (process.env.NODE_ENV || '').trim().toLowerCase();
const env = rawEnv || 'development';
const jwtSecret = process.env.JWT_SECRET || '';

// A weak session key is a short one, the example's placeholder, the development fallback, or none at all.
const MIN_SECRET_LENGTH = 32;
const weakJwtSecret = jwtSecret.length < MIN_SECRET_LENGTH || /replace-with|change-this|change-me/i.test(jwtSecret);
// Only an environment that says it is for development or tests may run on one. A server that forgot NODE_ENV must
// not fall back to a predictable key: with a predictable key a session token can be forged.
const forDevelopment = rawEnv === 'development' || rawEnv === 'test';

if (!forDevelopment && weakJwtSecret) {
  throw new Error(rawEnv
    ? `FATAL: Set a strong JWT_SECRET (${MIN_SECRET_LENGTH} characters or more, not the example) before running with NODE_ENV=${rawEnv}.`
    : 'FATAL: NODE_ENV is not set. Set NODE_ENV=development for local use, or NODE_ENV=production with a strong JWT_SECRET. Refusing to start on a default or weak session key.');
}

// MySQL 8's password exchange needs the server's public key on a connection without TLS, and mysql2 asks before it
// fetches one: whoever sits on the path could hand over their own. On this machine nobody does; a database reached
// over a network says so itself (DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true, for a private network only).
const dbHost = process.env.DB_HOST || '127.0.0.1';
const dbOnThisMachine = /^(localhost|::1|127(\.\d{1,3}){3})$/i.test(dbHost);

// Payroll's database (src/modules/payroll-source): another server's or this one's, with a login of its own that only
// reads. The public key is fetched on the same terms as above; over a network use TLS (PAYROLL_DB_TLS=true).
const payrollHost = (process.env.PAYROLL_DB_HOST || '').trim();
const payrollOnThisMachine = /^(localhost|::1|127(\.\d{1,3}){3})$/i.test(payrollHost);
const isTrue = (value) => /^(1|true|yes)$/i.test((value || '').trim());

const uploadRoot = process.env.UPLOAD_DIR
  ? path.resolve(ROOT_DIR, process.env.UPLOAD_DIR)
  : path.join(ROOT_DIR, 'storage', 'uploads');

const config = Object.freeze({
  env,
  isProduction: env === 'production',
  // said to be a development or test machine: the only place demo data may be seeded
  isDevelopment: forDevelopment,
  host: process.env.HOST || '0.0.0.0',
  port: toInt(process.env.PORT, 3000),
  rootDir: ROOT_DIR,
  publicDir: path.join(ROOT_DIR, 'public'),

  db: Object.freeze({
    host: dbHost,
    allowPublicKeyRetrieval: dbOnThisMachine || process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
    port: toInt(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'navy_ledger',
    connectionLimit: toInt(process.env.DB_POOL_LIMIT, 10),
  }),

  // read by src/modules/payroll-source/payroll.db.js alone (npm run check)
  payroll: Object.freeze({
    configured: !!(payrollHost && process.env.PAYROLL_DB_USER && process.env.PAYROLL_DB_NAME),
    host: payrollHost,
    port: toInt(process.env.PAYROLL_DB_PORT, 3306),
    user: (process.env.PAYROLL_DB_USER || '').trim(),
    password: process.env.PAYROLL_DB_PASSWORD || '',
    database: (process.env.PAYROLL_DB_NAME || '').trim(),
    timeoutSeconds: toInt(process.env.PAYROLL_DB_TIMEOUT_SECONDS, 60),
    tls: isTrue(process.env.PAYROLL_DB_TLS),
    tlsCa: process.env.PAYROLL_DB_TLS_CA ? path.resolve(ROOT_DIR, process.env.PAYROLL_DB_TLS_CA) : '',
    allowPublicKeyRetrieval: payrollOnThisMachine || isTrue(process.env.PAYROLL_DB_ALLOW_PUBLIC_KEY_RETRIEVAL),
  }),

  jwt: Object.freeze({
    secret: jwtSecret || 'navy-ledger-local-dev-secret-change-me',
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  }),

  // Session lock: the screen locks after this many minutes without use (decimals allowed, so a
  // test can use a few seconds). The server also locks a session that has made no request for
  // the idle time plus a grace period (a closed or sleeping tab), as a backstop.
  session: Object.freeze({
    idleMinutes: toPositiveNumber(process.env.SESSION_IDLE_MINUTES, 15),
    serverGraceSeconds: toInt(process.env.SESSION_SERVER_GRACE_SECONDS, 120),
  }),

  // The encryption key (two-step sign-in secrets): only src/shared/crypto/key-provider.js reads it.
  // ENCRYPTION_KEY_FILE names a key file (npm run key:generate); ENCRYPTION_KEY_<n> and ENCRYPTION_KEY_CURRENT
  // give keys as variables instead. Production refuses to start without one (src/server.js).
  encryption: Object.freeze({
    keyFile: process.env.ENCRYPTION_KEY_FILE ? path.resolve(ROOT_DIR, process.env.ENCRYPTION_KEY_FILE) : '',
  }),

  // The nightly backup (scripts/cron/backup.js): encrypted with BACKUP_KEY, never the encryption key
  backup: Object.freeze({
    dir: process.env.BACKUP_DIR ? path.resolve(ROOT_DIR, process.env.BACKUP_DIR) : path.join(ROOT_DIR, 'storage', 'backups'),
    keepDays: toInt(process.env.BACKUP_KEEP_DAYS, 14),
  }),

  // Mail (Forgot Password): with no SMTP_HOST, development writes each message to MAIL_DIR instead
  // of sending it, and production logs a warning and sends nothing.
  mail: Object.freeze({
    smtpHost: (process.env.SMTP_HOST || '').trim(),
    smtpPort: toInt(process.env.SMTP_PORT, 587),
    smtpSecure: /^(1|true|yes)$/i.test((process.env.SMTP_SECURE || '').trim()),
    smtpUser: (process.env.SMTP_USER || '').trim(),
    smtpPassword: process.env.SMTP_PASSWORD || '',
    from: (process.env.MAIL_FROM || '').trim() || 'NAVY ACCOUNTING LEDGER <no-reply@ledger.example>',
    dir: process.env.MAIL_DIR ? path.resolve(ROOT_DIR, process.env.MAIL_DIR) : path.join(ROOT_DIR, 'storage', 'mail'),
  }),

  uploads: Object.freeze({
    rootDir: uploadRoot,
    documentsDir: path.join(uploadRoot, 'documents'),
    maxDocBytes: toInt(process.env.MAX_DOC_SIZE_MB, 15) * 1024 * 1024,
    maxExcelBytes: toInt(process.env.MAX_EXCEL_SIZE_MB, 10) * 1024 * 1024,
  }),

  // Printouts: PDFs made by Chromium from the HTML templates (src/shared/printouts). Settings are read at
  // first use; with no PDF_CHROMIUM_PATH the browser comes from @sparticuz/chromium.
  pdf: Object.freeze({
    chromiumPath: (process.env.PDF_CHROMIUM_PATH || '').trim(),
    tabPoolSize: toInt(process.env.PDF_TAB_POOL_SIZE, 2),
    browserIdleMs: toInt(process.env.PDF_BROWSER_IDLE_MS, 60000),
    browserMaxPages: toInt(process.env.PDF_BROWSER_MAX_PAGES, 300),
    timeoutMs: toInt(process.env.PDF_TIMEOUT_MS, 60000),
    fontWaitMs: toInt(process.env.PDF_FONT_WAIT_MS, 5000),
    maxHtmlMb: toPositiveNumber(process.env.PDF_MAX_HTML_MB, 10),
    tempDir: process.env.PDF_TEMP_DIR ? path.resolve(ROOT_DIR, process.env.PDF_TEMP_DIR) : '',
  }),
});

module.exports = config;
