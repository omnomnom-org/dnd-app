// @ts-check
const eslint = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

module.exports = defineConfig([
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
    },
  },
  {
    // Sample data stays out of the production build, which follows every import(), used or not.
    files: ['src/**/*.ts'],
    ignores: ['src/**/*.spec.ts', 'src/dev/**', 'src/environments/environment.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            ':matches(ImportExpression, ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration)[source.value=/fixture$/]',
          message: 'Only environment.ts may import sample data; a production build would carry it.',
        },
      ],
    },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {
      // app-search-box holds an input, so a <label> around it names one.
      '@angular-eslint/template/label-has-associated-control': [
        'error',
        { controlComponents: ['app-search-box'] },
      ],
    },
  },
]);
