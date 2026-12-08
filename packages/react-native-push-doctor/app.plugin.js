// Expo config plugin entry. Build output of plugin/src (tsc -p plugin).
const plugin = require('./plugin/build/index.js');
module.exports = plugin.default ?? plugin;
