// Flat config (ESLint 9+/10). Run `npm run lint`.

import js from '@eslint/js';

export default [
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        console: 'readonly',
        process: 'readonly',
        Buffer: 'readonly',
        structuredClone: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        AbortController: 'readonly',
        AbortSignal: 'readonly',
        fetch: 'readonly',
        Response: 'readonly',
        Request: 'readonly',
        Headers: 'readonly',
        globalThis: 'readonly',
        crypto: 'readonly',
        Float32Array: 'readonly',
        Uint8Array: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'prefer-const': 'warn',
      'no-var': 'error',
    },
  },
  {
    files: ['frontend/**/*.{js,jsx}'],
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: Object.fromEntries(
        [
          'atob',
          'document',
          'getComputedStyle',
          'history',
          'IntersectionObserver',
          'localStorage',
          'navigator',
          'requestAnimationFrame',
          'ResizeObserver',
          'sessionStorage',
          'TextDecoderStream',
          'TextEncoder',
          'window',
        ].map((name) => [name, 'readonly']),
      ),
    },
  },
  {
    files: ['frontend/**/*.jsx'],
    rules: {
      // ESLint core does not count JSX tags as references to component identifiers.
      'no-unused-vars': ['warn', { varsIgnorePattern: '^(_|[A-Z])', argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['test/**/*.cjs'],
    languageOptions: { globals: { structuredClone: 'readonly' } },
  },
  {
    files: ['src/profile-ai/**/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { require: 'readonly', module: 'readonly', TextDecoder: 'readonly' },
    },
  },
  {
    files: ['src/public-demo.cjs', 'test/public-demo.test.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: Object.fromEntries(
        ['process', 'fetch', 'URL', 'AbortSignal', 'Buffer', 'Response'].map((name) => [
          name,
          'readonly',
        ]),
      ),
    },
  },
  {
    ignores: [
      'node_modules/**',
      '.cache/**',
      'data/**',
      'samples/**',
      'public/assets/**',
      '.git/**',
    ],
  },
];
