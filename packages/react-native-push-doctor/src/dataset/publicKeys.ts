/**
 * Trusted ed25519 public keys for the optional signed dataset refresh.
 * Format: { keyId: base64(raw 32-byte public key) }.
 *
 * Release key pd-dataset-2026-12 (generated 2026-12-08). Only the public key
 * lives here; the private key never enters the repository. Apps can add
 * their own trusted keys via `publicKeys`.
 */
export const BUNDLED_PUBLIC_KEYS: Readonly<Record<string, string>> = {
  'pd-dataset-2026-12': '07U1H+Z5QL0/Frwi9+TKAjvrh0XuEM+v7qITNoK4fcU=',
};
