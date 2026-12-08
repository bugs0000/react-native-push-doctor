// Android-only TurboModule. iOS is deliberately not autolinked: the JS layer
// returns `not_applicable` on iOS without touching any native code.
// https://github.com/react-native-community/cli/blob/main/docs/dependencies.md
module.exports = {
  dependency: {
    platforms: {
      ios: null,
    },
  },
};
