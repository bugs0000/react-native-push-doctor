import { fixupConfigRules } from '@eslint/compat';
import { FlatCompat } from '@eslint/eslintrc';
import js from '@eslint/js';
import prettier from 'eslint-plugin-prettier';
import { defineConfig } from 'eslint/config';
import * as espree from 'espree';
import globals from 'globals';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

export default defineConfig([
  {
    extends: fixupConfigRules(compat.extends('@react-native', 'prettier')),
    plugins: { prettier },
    rules: {
      'react/react-in-jsx-scope': 'off',
      'prettier/prettier': 'error',
      // `void promise` marks intentional fire-and-forget calls.
      'no-void': ['warn', { allowAsStatement: true }],
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
    },
  },
  {
    // Node tooling scripts: plain modern JS (import attributes, top-level await).
    // espree, not the Babel parser (which needs a Babel config per folder).
    files: [
      '**/*.mjs',
      '**/*.cjs',
      '**/scripts/**/*.js',
      '**/app.plugin.js',
      '**/bin/*.js',
      'example/index.js',
    ],
    languageOptions: {
      parser: espree,
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node },
    },
    // Tooling + dataset sources keep their own wide formatting; real lint rules still apply.
    rules: { 'prettier/prettier': 'off' },
  },
  {
    files: ['**/*.cjs', '**/app.plugin.js', '**/bin/*.js'],
    languageOptions: { sourceType: 'commonjs' },
  },
  {
    // base64 / UTF-8 encoders need bit operations.
    files: ['**/canonical.ts', '**/dataset/base64.ts'],
    rules: { 'no-bitwise': 'off' },
  },
  {
    ignores: [
      '**/node_modules/',
      '**/lib/',
      '**/build/',
      'example/android/',
      'example/ios/',
      'refs/',
      '**/*.config.js',
      '**/.*',
    ],
  },
]);
