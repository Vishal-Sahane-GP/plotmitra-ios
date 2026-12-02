// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    rules: {
      // These React Compiler rules matter only with experiments.reactCompiler, which this app
      // does not enable. Kept visible as warnings for a later compiler migration.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/immutability': 'warn',
      // HTML-entity rule; apostrophes and quotes in React Native <Text> render as written
      'react/no-unescaped-entities': 'off',
    },
  },
]);
