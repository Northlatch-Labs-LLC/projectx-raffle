// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
// Ported from the Readdy commercial design. Shell lives in app/(commercial)/layout.tsx.
'use client';

import { useState, FormEvent } from "react";
import PageHeader from '../components/PageHeader';

type Status = "idle" | "submitting" | "success" | "error";

export default function Contact() {
  const [status, setStatus] = useState<Status>("idle");
  const [formError, setFormError] = useState<string>("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError("");
    const form = e.currentTarget;
    const data = new FormData(form);

    const honeypot = String(data.get("company_alt") || "").trim();
    if (honeypot) {
      setStatus("success");
      form.reset();
      return;
    }
    data.delete("company_alt");

    const body = new URLSearchParams();
    data.forEach((v, k) => body.append(k, String(v)));

    setStatus("submitting");
    // The endpoint is configuration, and it has no default on purpose.
    //
    // The design shipped with a hardcoded https://readdy.ai/api/form/... URL,
    // which would have sent this company's sales enquiries to the site
    // generator's servers. An unset variable must not silently fall back to
    // somebody else's inbox, so with nothing configured the form refuses and
    // points at the address instead — which works today, with no server.
    const endpoint = process.env.NEXT_PUBLIC_CONTACT_FORM_ENDPOINT;
    if (!endpoint) {
      setStatus("error");
      setFormError(
        "The form is not connected yet. Email hello@projectxprotocol.dev and it reaches the same person.",
      );
      return;
    }

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      });
      const text = await res.text();
      let parsed: { code?: string; message?: string; meta?: { message?: string; detail?: string } } | null = null;
      try { parsed = JSON.parse(text); } catch { /* non-json */ }
      const code = parsed?.code;
      const msg = parsed?.meta?.message || parsed?.message || parsed?.meta?.detail || "";
      const looksLikeSpam = /spam/i.test(text) || /spam/i.test(msg);

      if (res.ok && code === "OK" && !looksLikeSpam) {
        setStatus("success");
        form.reset();
      } else {
        setStatus("error");
        setFormError(msg || "Something went wrong. Please try again.");
      }
    } catch {
      setStatus("error");
      setFormError("Network error. Please try again.");
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title="Tell us about the promotion."
        lede="A short note is fine. It reaches one person, and they answer."
      />

      <section className="mx-auto max-w-7xl px-6 lg:px-10 py-20 md:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-6">
          <Info icon="ri-mail-line" label="Email" value="hello@projectxprotocol.dev" />
          <Info icon="ri-map-pin-line" label="Company" value="Northlatch Labs LLC" />
          <Info icon="ri-time-line" label="Who answers" value="A person, not a queue" />
          <div className="mt-8 p-6 rounded-lg border border-background-200/60 bg-background-50">
            <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">A note on scope</div>
            <p className="mt-3 text-sm text-foreground-700 leading-relaxed">
              We take a look at the promotion, walk you through settlement end to end, and are honest
              if ProtocolX isn&rsquo;t the right fit.
            </p>
          </div>
        </div>

        <div className="lg:col-span-7">
          <form
            id="protocolx-contact-form"
            data-readdy-form
            onSubmit={onSubmit}
            className="rounded-xl border border-background-200/70 bg-background-50 p-8 md:p-10 space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Field label="Your name" name="name" required />
              <Field label="Work email" name="email" type="email" required />
              <Field label="Company" name="company" required />
              <Field label="Role" name="role" placeholder="Marketing Director" />
            </div>

            <div>
              <label className="text-sm text-foreground-700">What kind of promotion?</label>
              <select
                name="promotion_type"
                required
                defaultValue=""
                className="mt-2 w-full text-sm px-4 py-3 rounded-md bg-background-100 border border-background-200 text-foreground-950 focus:outline-none focus:border-primary-500"
              >
                <option value="" disabled>Choose one</option>
                <option value="giveaway">Giveaway</option>
                <option value="paid-competition">Paid competition</option>
                <option value="both">Both</option>
                <option value="exploring">Just exploring</option>
              </select>
            </div>

            <div>
              <label className="text-sm text-foreground-700">Tell us more</label>
              <textarea
                name="message"
                required
                maxLength={500}
                rows={5}
                placeholder="Prize, expected entrants, timing, anything else useful."
                className="mt-2 w-full text-sm px-4 py-3 rounded-md bg-background-100 border border-background-200 text-foreground-950 focus:outline-none focus:border-primary-500 resize-y"
              />
              <p className="mt-1 text-xs text-foreground-500">Up to 500 characters.</p>
            </div>

            {/* honeypot */}
            <div className="px-hp" aria-hidden="true">
              <label>Do not fill this in
                <input
                  type="text"
                  name="company_alt"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  readOnly
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-2">
              <p className="text-xs text-foreground-500 max-w-xs">
                By submitting you agree to our privacy notice. We reply from a real person.
              </p>
              <button
                type="submit"
                disabled={status === "submitting"}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-primary-500 text-background-950 hover:bg-primary-400 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {status === "submitting" ? "Sending…" : "Send"}
              </button>
            </div>

            {status === "success" && (
              <div className="p-4 rounded-md bg-primary-500/10 text-primary-200 text-sm">
                Thanks &mdash; that reached us.
              </div>
            )}
            {status === "error" && (
              <div className="p-4 rounded-md bg-accent-500/10 text-accent-200 text-sm">
                {formError || "Something went wrong. Please try again."}
              </div>
            )}
          </form>
        </div>
      </section>
    </>
  );
}

function Field({
  label, name, type = "text", required, placeholder,
}: { label: string; name: string; type?: string; required?: boolean; placeholder?: string }) {
  return (
    <label className="block">
      <span className="text-sm text-foreground-700">{label}{required && <span className="text-accent-400"> *</span>}</span>
      <input
        type={type}
        name={name}
        required={required}
        placeholder={placeholder}
        className="mt-2 w-full text-sm px-4 py-3 rounded-md bg-background-100 border border-background-200 text-foreground-950 placeholder:text-foreground-500 focus:outline-none focus:border-primary-500"
      />
    </label>
  );
}

function Info({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="flex items-start gap-4 p-5 rounded-lg border border-background-200/60 bg-background-50">
      <span className="w-9 h-9 flex items-center justify-center rounded-md bg-primary-500/15 text-primary-300">
        <i className={`${icon} text-lg`}></i>
      </span>
      <div>
        <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">{label}</div>
        <div className="mt-1 text-foreground-950">{value}</div>
      </div>
    </div>
  );
}