/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  transform: { '^.+\\.[jt]sx?$': 'babel-jest' },
  // Resolve workspace packages to their TS sources (exports "source" condition).
  testEnvironmentOptions: { customExportConditions: ['source', 'require', 'node', 'default'] },
};
