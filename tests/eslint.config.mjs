// Configuração mínima do ESLint do portão: só erros reais (variável não declarada, não usada, duplicada, código morto).
// Estilo não entra. O portão compara a contagem por arquivo e regra com testes/portao-base.json (origin/main).
import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.webextensions, ...globals.serviceworker, ...globals.node },
    },
    linterOptions: { reportUnusedDisableDirectives: false },
    rules: {
      ...js.configs.recommended.rules,
      'no-undef': 'error',
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      // `catch { /* nada */ }` é o padrão da casa para "falhar em silêncio de propósito"
      'no-empty': 'off',
      'no-prototype-builtins': 'off',
      'no-useless-escape': 'off',
      'no-control-regex': 'off',
    },
  },
];
