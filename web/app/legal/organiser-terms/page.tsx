// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import { SiteHeader } from '../../components/SiteHeader';
import { SiteFooter } from '../../components/SiteFooter';
import { LegalNav } from '../../components/LegalNav';
import { LegalMarkdown } from '../../components/LegalMarkdown';
import { readLegalDoc } from '../../lib/legal-doc';

export const metadata: Metadata = {
  title: 'Organiser Terms',
  description: 'The contract between a competition organiser and Northlatch Labs LLC. The organiser is the promoter and operator; Northlatch provides the draw software only.',
};

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8">
        <LegalNav current="/legal/organiser-terms" />
        <LegalMarkdown source={readLegalDoc('organiser-terms')} />
      </main>
      <SiteFooter />
    </>
  );
}
