import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist', 'dist-yt', 'node_modules', 'android', 'ios', 'public', 'assets-src', 'mockups', 'tools'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['src/**/*.ts', 'tests/**/*.ts'],
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // src/core is pure, deterministic TypeScript: no engine, DOM, platform or wall-clock/random access.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['phaser', 'phaser/*'], message: 'src/core must not import Phaser.' },
            {
              group: ['**/game/**', '**/platform/**', '**/data/**'],
              message: 'src/core must not import game, platform or data modules; pass them in.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...[
          'window',
          'document',
          'localStorage',
          'sessionStorage',
          'navigator',
          'requestAnimationFrame',
          'setTimeout',
          'setInterval',
          'performance',
          'fetch',
        ].map((name) => ({
          name,
          message: 'src/core must not touch browser APIs.',
        })),
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded Rng from src/core/rng.ts.' },
        { object: 'Date', property: 'now', message: 'Pass time in; core stays deterministic.' },
      ],
    },
  },
);
