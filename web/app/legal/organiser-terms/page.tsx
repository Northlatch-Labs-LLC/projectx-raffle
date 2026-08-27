// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import { V3Footer, V3Nav } from '../../v3/Chrome';
import { v3Fonts } from '../../v3/fonts';
import v3s from '../../v3.module.css';
import { LegalNav } from '../../components/LegalNav';
import { LegalMarkdown } from '../../components/LegalMarkdown';
import { readLegalDoc } from '../../lib/legal-doc';

export const metadata: Metadata = {
  title: 'Organiser Terms',
  description: 'The contract between a competition organiser and Northlatch Labs LLC. The organiser is the promoter and operator; Northlatch provides the draw software only.',
};

export default function Page() {
  return (
    <div className={`${v3s.page} ${v3Fonts}`}>
      <V3Nav />
      <main id="main" className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8">
        <LegalNav current="/legal/organiser-terms" />
        <LegalMarkdown source={readLegalDoc('organiser-terms')} />
      </main>
      <V3Footer lastSettlement={null} />
    </div>
  );
}
