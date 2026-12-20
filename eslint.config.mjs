import next from 'eslint-config-next';
import stylistic from '@stylistic/eslint-plugin';
import prettier from 'eslint-config-prettier/flat';

// Prettier turns off ESLint rules that conflict with formatting.
// Keep it before the blank-line rule: Prettier preserves those lines, but it
// never inserts them.
const eslintConfig = [
  ...next,
  prettier,
  {
    plugins: {
      '@stylistic': stylistic
    },
    rules: {
      '@stylistic/padding-line-between-statements': [
        'error',
        {
          blankLine: 'always',
          prev: '*',
          next: [
            'return',
            'if',
            'for',
            'while',
            'do',
            'switch',
            'try',
            'throw',
            'multiline-block-like'
          ]
        },
        {
          blankLine: 'always',
          prev: ['if', 'for', 'while', 'do', 'switch', 'try', 'block-like'],
          next: '*'
        },
        { blankLine: 'any', prev: ['case', 'default'], next: '*' },
        { blankLine: 'any', prev: '*', next: ['case', 'default'] },
        { blankLine: 'any', prev: 'import', next: 'import' }
      ]
    }
  }
];

export default eslintConfig;
