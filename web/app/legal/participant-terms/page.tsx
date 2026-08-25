// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import { SiteHeader } from '../../components/SiteHeader';
import { SiteFooter } from '../../components/SiteFooter';
import { LegalNav } from '../../components/LegalNav';
import { LegalMarkdown } from '../../components/LegalMarkdown';
import { readLegalDoc } from '../../lib/legal-doc';

export const metadata: Metadata = {
  title: 'Participant Terms',
  description: 'The competition terms template used when an organiser has not supplied its own.',
};

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8">
        <LegalNav current="/legal/participant-terms" />
        <LegalMarkdown source={readLegalDoc('participant-terms')} />
      </main>
      <SiteFooter />
    </>
  );
}
