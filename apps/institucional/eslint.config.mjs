import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import eslintPluginAstro from 'eslint-plugin-astro';
import tseslint from 'typescript-eslint';
import globals from 'globals';

// Same shape as apps/gestao/eslint.config.mjs (flat config with defineConfig + globalIgnores, `npm run lint` =
// `eslint .`, errors only), with the Astro presets instead of Next's: recommended rules, TypeScript, and the
// jsx-a11y rules on .astro templates (the gestao gets them from eslint-config-next/core-web-vitals).
export default defineConfig([
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...eslintPluginAstro.configs['flat/recommended'],
  ...eslintPluginAstro.configs['flat/jsx-a11y-recommended'],
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
  },
  {
    // TypeScript files and the <script> tags of .astro files (linted as virtual `.astro/*.js` files).
    files: ['**/*.{ts,tsx}', '**/*.astro/*.js'],
    languageOptions: { parser: tseslint.parser },
  },
  {
    rules: {
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
    },
  },
  globalIgnores(['dist/**', '.astro/**', 'node_modules/**', 'public/~partytown/**', 'src/data/prestacao-contas/**']),
]);
