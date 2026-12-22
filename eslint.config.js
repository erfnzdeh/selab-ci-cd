import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'backend/', 'playwright-report/', 'test-results/'] },
  js.configs.recommended,
  {
    rules: {
      eqeqeq: 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      curly: 'error',
      semi: 'error',
      quotes: ['error', 'single', { avoidEscape: true }],
      // Every view has the same signature (route, refresh), used or not, and
      // some catch blocks only show their own Persian message.
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'preserve-caught-error': 'off',
    },
  },
  { files: ['frontend/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['frontend-tests/unit/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['*.config.js', 'frontend-tests/e2e/**/*.js'], languageOptions: { globals: globals.node } },
];
