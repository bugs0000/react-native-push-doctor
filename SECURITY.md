# Security policy

## Supported versions

| Package | Supported |
|---|---|
| `react-native-push-doctor` | latest 0.x minor |
| `android-oem-settings` | latest 0.x minor |
| `react-native-push-doctor-miui` | latest 0.x minor |

## Reporting a vulnerability

**Please do not open a public issue.** Report it privately through GitHub:

1. Go to <https://github.com/farisbasha/react-native-push-doctor/security/advisories/new>
   (Security tab → "Report a vulnerability").
2. Describe the issue, the affected package and version, and how to reproduce it.

You should get a first reply within 7 days. We will agree on a fix and a disclosure date with you and credit you
in the advisory unless you prefer otherwise.

## Scope

Especially interesting:

- The signed remote refresh of the OEM dataset and of the CLI policy data (ed25519 signature checks, downgrade,
  expiry and size checks).
- The CLI: reading project files, running the local Expo CLI (`--no-exec` turns it off), loading rule plugins,
  and `--fix` writing files.
- The config plugin's manifest changes.
- The MIUI add-on's non-SDK calls.

Out of scope: a maker settings screen that opens the wrong page (please use the OEM screen report form instead).
