module.exports = {
  preset: '@react-native/jest-preset',
  // Workspace packages resolve from their TypeScript sources.
  testEnvironmentOptions: {
    customExportConditions: ['require', 'react-native', 'source'],
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@noble|android-oem-settings|react-native-push-doctor(-miui)?)/)',
  ],
  // No moduleNameMapper to the official mock on purpose: the real core runs
  // headless here (no native module -> "native-unavailable" report), which
  // is a better integration test of the screens and the automation mode.
};
