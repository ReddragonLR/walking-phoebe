import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', 'playwright-report/', 'test-results/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // Determinism guard: no Math.random in any simulation-affecting code (PRD §6).
    // The engine is fully deterministic so replays and tests are exact; jitter
    // (corgi barks, spawn layout) comes from the seeded PRNG in util/prng.
    files: ['src/engine/**', 'src/util/**'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Math.random is forbidden in simulation code. Use util/prng (seeded).',
        },
      ],
    },
  },
);
