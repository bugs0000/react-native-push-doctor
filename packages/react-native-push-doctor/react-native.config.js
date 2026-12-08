/**
 * @type {import('@react-native-community/cli-types').UserDependencyConfig}
 */
module.exports = {
  dependency: {
    platforms: {
      android: {},
      ios: {},
    },
  },
  // "Push notifications" section in `npx react-native doctor`. Lazy and
  // fail-safe: an unbuilt CLI never breaks the RN CLI.
  healthChecks: (() => {
    try {
      return require('./cli/lib/healthcheck').healthChecks;
    } catch {
      return [];
    }
  })(),
};
