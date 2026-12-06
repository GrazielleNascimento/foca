import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/node_modules/', '**/build/', '**/dist/', '**/.docusaurus/', '**/generated/'],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  prettier,
);
