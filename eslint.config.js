// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'image-search/*', '.expo/*'],
  },
  {
    rules: {
      // Product copy contains apostrophes on purpose ("You're offline").
      'react/no-unescaped-entities': 'off',
      // Legitimate prop→state sync patterns (quote insertion, call reset).
      'react-hooks/set-state-in-effect': 'off',
      // Late-bound `require()` used for optional native modules on web builds.
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
]);
