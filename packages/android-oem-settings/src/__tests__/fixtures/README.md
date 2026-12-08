# TEST-ONLY signing keypair

This ed25519 keypair exists only so the jest tests can sign and verify a
bundle. It is public by design and is NOT trusted by any runtime. Never use
it for a real bundle. The production key lives outside the repository and is
read from PUSH_DOCTOR_SIGNING_KEY.
