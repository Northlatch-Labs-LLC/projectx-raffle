// Correctness lint, not style lint. This repository's stance (scripts/guardrails.py) is that generic
// style checks train people to skim the output — so this config is the Next.js correctness set
// (rules-of-hooks, no-html-link-for-pages, alt-text, the TypeScript recommendations) and nothing
// cosmetic. A rule that fires here is a defect shape, not a formatting opinion.
import { FlatCompat } from '@eslint/eslintrc'

const compat = new FlatCompat({ baseDirectory: import.meta.dirname })

const config = [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    // next-env.d.ts is Next-generated and gains a triple-slash routes reference once a dev
    // server or build has run — lint on a machine that ran one would fail while CI's fresh
    // checkout passed. Generated files are not ours to lint.
    //
    // `.vercel` is the same story one step later: `vercel build` (or a pull-preview) leaves a
    // compiled output tree on the machine that ran it — minified bundles, generated launchers
    // full of `require()` — and linting it fails the local gate exactly the way next-env.d.ts
    // did, for exactly the same reason. CI's fresh checkout does not have it.
    ignores: ['node_modules/**', '.next/**', '.vercel/**', 'tsconfig.tsbuildinfo', 'next-env.d.ts'],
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
