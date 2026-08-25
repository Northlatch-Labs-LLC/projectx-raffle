// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * Tailwind v4 is a PostCSS plugin rather than a config file — there is no tailwind.config.ts.
 * The theme lives in `app/globals.css` under `@theme`, which is where its tokens are declared.
 */
const config = {
  plugins: {
    '@tailwindcss/postcss': {},
  },
};

export default config;
