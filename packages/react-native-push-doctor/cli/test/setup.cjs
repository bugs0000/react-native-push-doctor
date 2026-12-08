// Deterministic output for snapshots.
process.env.PUSH_DOCTOR_VERSION_OVERRIDE = '0.0.0-test';
delete process.env.FORCE_COLOR;
process.env.NO_COLOR = '1';
