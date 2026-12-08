/**
 * Jest config for the CLI (Node environment, plain TypeScript transpile, no Babel/RN preset).
 * Run: npx jest -c cli/jest.config.js   (from packages/react-native-push-doctor)
 */
module.exports = {
  rootDir: __dirname,
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  testMatch: ['**/*.test.ts'],
  transform: { '^.+\\.ts$': '<rootDir>/test/ts-transform.cjs' },
  moduleFileExtensions: ['ts', 'js', 'json'],
  modulePathIgnorePatterns: ['<rootDir>/lib/'],
  testTimeout: 30000,
  setupFiles: ['<rootDir>/test/setup.cjs'],
};
