import * as fs from 'fs';
import * as path from 'path';

function readVersion(): string {
  // cli/lib/version.js -> ../../package.json (react-native-push-doctor); src/ during tests is one level shallower too.
  for (const rel of ['../../package.json', '../../../package.json']) {
    try {
      const pkg = JSON.parse(
        fs.readFileSync(path.join(__dirname, rel), 'utf8')
      );
      if (pkg.name === 'react-native-push-doctor' && pkg.version)
        return String(pkg.version);
    } catch {
      /* try next */
    }
  }
  return '0.0.0-dev';
}

export const VERSION =
  process.env.PUSH_DOCTOR_VERSION_OVERRIDE || readVersion();
