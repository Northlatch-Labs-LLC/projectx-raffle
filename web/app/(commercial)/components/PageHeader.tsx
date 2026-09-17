// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
// Ported from the Readdy commercial design.

type Props = { eyebrow: string; title: string; lede?: string };

export default function PageHeader({ eyebrow, title, lede }: Props) {
  return (
    <section className="relative border-b border-background-200/60 overflow-hidden">
      <div className="absolute inset-0 px-grid pointer-events-none" aria-hidden="true" />
      <div className="relative mx-auto max-w-7xl px-6 lg:px-10 pt-24 md:pt-32 pb-16 md:pb-20">
        <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">{eyebrow}</div>
        <h1 className="serif-display mt-4 text-5xl md:text-7xl text-foreground-950 leading-[1.02] max-w-4xl">
          {title}
        </h1>
        {lede && (
          <p className="mt-6 text-lg md:text-xl text-foreground-700 max-w-2xl leading-relaxed">{lede}</p>
        )}
      </div>
    </section>
  );
}
