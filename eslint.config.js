import js from '@eslint/js';
import globals from 'globals';
import jsdoc from 'eslint-plugin-jsdoc';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/** Browser and Node globals that must never appear in code shared by the browser and the Node host. */
const ENVIRONMENT_GLOBALS = ['window', 'document', 'localStorage', 'sessionStorage', 'indexedDB', 'navigator', 'performance', 'requestAnimationFrame', 'setTimeout', 'setInterval', 'process'];

/**
 * Builds a `no-restricted-globals` list with one message per name.
 * @param names Global names to forbid.
 * @param where Short description of the folder, used in the message.
 * @returns Rule entries for `no-restricted-globals`.
 */
const restrictGlobals = (names, where) => names.map((name) => ({ name, message: `${where} must not use the "${name}" global.` }));

export default tseslint.config(
  { ignores: ['dist', 'dist-server', 'node_modules'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },

  // shared/: the simulation, config, protocol and room run in the browser and in Node, so they may use neither.
  {
    files: ['shared/**/*.ts'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-globals': ['error', ...restrictGlobals(ENVIRONMENT_GLOBALS, 'shared/')],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded RNG (shared/engine/rng.ts); the Room receives its random source as an option.' },
        { object: 'Date', property: 'now', message: 'Pass time in as a parameter or option.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react', 'react-dom', 'react/*', 'three', 'three/*', 'howler', 'peerjs', 'ws', 'node:*'], message: 'shared/ must stay free of UI, rendering, audio, network and Node packages.' },
            { group: ['**/src/**', '**/server/**'], message: 'shared/ must not import from src/ or server/.' },
          ],
        },
      ],
    },
  },

  // server/: a thin host. Game rules come from shared/ only.
  {
    files: ['server/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['**/src/**', 'react', 'react-dom', 'three', 'three/*'], message: 'server/ may import only shared/ and Node packages.' }] }],
    },
  },

  // src/: sockets belong to src/net, browser storage to src/storage, Three.js to src/game/rendering.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/storage/**'],
    rules: {
      'no-restricted-globals': ['error', ...restrictGlobals(['localStorage', 'sessionStorage', 'indexedDB'], 'Code outside src/storage/')],
    },
  },
  {
    files: ['src/features/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}', 'src/app/**/*.{ts,tsx}', 'src/hooks/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', ...restrictGlobals(['localStorage', 'sessionStorage', 'indexedDB', 'WebSocket'], 'UI code')],
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['three', 'three/*'], message: 'Three.js belongs in src/game/rendering.' }, { group: ['peerjs', 'ws'], message: 'Sockets belong in src/net.' }] },
      ],
    },
  },

  // Every function gets a JSDoc comment (CLAUDE.md section 8).
  {
    files: ['shared/**/*.ts', 'server/**/*.ts', 'src/**/*.{ts,tsx}'],
    plugins: { jsdoc },
    rules: {
      'jsdoc/require-jsdoc': [
        'error',
        {
          publicOnly: false,
          require: { FunctionDeclaration: true, MethodDefinition: true, ArrowFunctionExpression: false, ClassDeclaration: true },
          contexts: ['VariableDeclarator > ArrowFunctionExpression', 'VariableDeclarator > FunctionExpression'],
          checkConstructors: false,
          checkGetters: false,
          checkSetters: false,
        },
      ],
    },
  },
);
