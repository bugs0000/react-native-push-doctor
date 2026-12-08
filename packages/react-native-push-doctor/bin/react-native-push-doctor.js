#!/usr/bin/env node
/**
 * react-native-push-doctor CLI entry (`npx react-native-push-doctor`).
 * Dispatches to the standalone
 * Node build in cli/lib (zero runtime dependencies, Node >= 18).
 */
'use strict';

const major = parseInt(process.versions.node.split('.')[0], 10);
if (major < 18) {
  console.error('react-native-push-doctor needs Node.js 18 or newer (found ' + process.version + ').');
  process.exit(2);
}

let cli;
try {
  cli = require('../cli/lib/main.js');
} catch (e) {
  if (process.argv.includes('--version') || process.argv.includes('-v')) {
    console.log(require('../package.json').version);
    process.exit(0);
  }
  console.error(
    'react-native-push-doctor: CLI not built (missing cli/lib). Run `npm run build:cli` in the package.'
  );
  console.error(String(e && e.message ? e.message : e));
  process.exit(3);
}

Promise.resolve(cli.main(process.argv.slice(2)))
  .then((code) => {
    process.exitCode = typeof code === 'number' ? code : 0;
  })
  .catch((err) => {
    console.error(err && err.stack ? err.stack : String(err));
    process.exitCode = 3;
  });
