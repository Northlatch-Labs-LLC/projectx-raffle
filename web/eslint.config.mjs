// Correctness lint, not style lint. This estate's stance (scripts/guardrails.py) is that generic
// style checks train people to skim the output — so this config is the Next.js correctness set
// (rules-of-hooks, no-html-link-for-pages, alt-text, the TypeScript recommendations) and nothing
// cosmetic. A rule that fires here is a defect shape, not a formatting opinion.
import { FlatCompat } from '@eslint/eslintrc'

const compat = new FlatCompat({ baseDirectory: import.meta.dirname })

const config = [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    ignores: ['node_modules/**', '.next/**', 'tsconfig.tsbuildinfo'],
  },
  {
    rules: {
      // A leading underscore is this codebase's marker for a deliberate discard — e.g. stripping a
      // field via `const { registrationNumber: _withheld, ...rest }`. Flagging those would push
      // people toward less explicit ways of dropping data.
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
    },
  },
]

export default config
