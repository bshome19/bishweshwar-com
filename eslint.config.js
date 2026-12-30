import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import astro from 'eslint-plugin-astro';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['dist/', '.astro/']),
  js.configs.recommended,
  tseslint.configs.recommended,
  astro.configs.recommended,
  {
    // TypeScript already reports undefined names, and knows which globals each file has
    files: ['**/*.{js,mjs,ts,astro}'],
    rules: { 'no-undef': 'off' },
  }
);
