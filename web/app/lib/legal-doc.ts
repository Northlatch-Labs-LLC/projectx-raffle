// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Read a published legal document from `content/`.
 *
 * Called from server components at build time, so the page that a visitor reads *is* the file in
 * the repository — not a transcription of it. That is the property the whole legal migration
 * depends on: the geoblock reads `excluded-jurisdictions.md`, the page publishes the same file,
 * and there is no third copy to fall out of step.
 *
 * `process.cwd()` is the app root under both `next build` and `next start`. This deliberately
 * throws rather than returning a placeholder if a document is missing: a legal page that silently
 * renders empty is worse than a build that stops.
 */
export type LegalDocName =
  | 'organiser-terms'
  | 'participant-terms'
  | 'privacy'
  | 'excluded-jurisdictions';

export function readLegalDoc(name: LegalDocName): string {
  const path = join(process.cwd(), 'content', `${name}.md`);
  const text = readFileSync(path, 'utf8');
  if (!text.trim()) throw new Error(`legal document is empty: ${path}`);
  return text;
}
