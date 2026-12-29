'use strict';

const app = require('./app');
const config = require('./config');
const db = require('./db');
const { privilegeCatalogue } = require('./modules');
const accessService = require('./modules/access/access.service');
const mail = require('./shared/mail');
const keyProvider = require('./shared/crypto/key-provider');

/** Two-step sign-in needs the encryption key: production does not start without one. */
function checkEncryptionKey() {
  try {
    keyProvider.assertReady();
    const { source, current } = keyProvider.describeSource();
    console.log(`[navy-ledger] Encryption key version ${current} from ${source}.`);
  } catch (err) {
    if (config.isProduction) {
      console.error(`[navy-ledger] FATAL: ${err.message} Refusing to start.`);
      process.exit(1);
    }
    console.warn(`[navy-ledger] ${err.message} Nobody can set up two-step sign-in until it is set.`);
  }
}

async function start() {
  checkEncryptionKey();

  try {
    await db.ping();
  } catch (err) {
    console.error(
      `[navy-ledger] Database connection failed (${config.db.host}:${config.db.port}/${config.db.database}): ${err.message}`
    );
    process.exit(1);
  }

  // the privilege catalogue from the module manifests; the Administrator gets new privileges
  try {
    await accessService.syncCatalogue(privilegeCatalogue());
  } catch (err) {
    console.error(`[navy-ledger] Could not sync the privilege catalogue (run npm run migrate): ${err.message}`);
    process.exit(1);
  }

  const server = app.listen(config.port, config.host, () => {
    console.log(
      `[navy-ledger] Server listening on http://${config.host}:${config.port} (env=${config.env})`
    );
    // Forgot Password sends e-mail: say where it goes (a file in development, a warning in production with no server)
    (config.isProduction && !mail.configured() ? console.warn : console.log)(`[navy-ledger] ${mail.describe()}`);
  });
  // longer than a reverse proxy keeps an idle connection (nginx: 60 s), so it never sends a request into a closed one
  server.keepAliveTimeout = 75000;
  server.headersTimeout = 80000;

  const shutdown = async (signal) => {
    console.log(`[navy-ledger] Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start();
