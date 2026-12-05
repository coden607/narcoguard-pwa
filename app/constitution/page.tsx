import Link from "next/link"
import React from "react"
import { readFileSync } from "node:fs"
import { join } from "node:path"

export const metadata = { title: "Founding Constitution — NarcoGuard" }

export default function ConstitutionPage() {
  const text = readFileSync(join(process.cwd(), "docs/governance/CONSTITUTION.md"), "utf8")
  const submissionUrl = "https://github.com/coden607/narcoguard-pwa/issues/new?template=constitution.yml"
  const actions = ["Support", "Object", "Propose Change", "Submit Evidence", "Identify Harm", "Constitutional Challenge"]
  return <main className="max-w-4xl mx-auto p-5 sm:p-10 flex flex-col gap-6">
    <Link href="/" className="self-start underline text-primary">← NarcoGuard dashboard</Link>
    <div className="border rounded-xl p-6 space-y-3">
      <h1 className="text-3xl font-bold">NarcoGuard Founding Constitution</h1>
      <p className="font-semibold">FOUNDING DRAFT — NOT YET RATIFIED</p>
      <p>Version 0.4 draft (proposed December 5, 2026, awaiting human review) · 0.3 proposed October 9, 2026 · 0.2 published October 1, 2026 · Source: approved September 18 community governance design.</p>
      <p>This draft invites criticism and revision. Its proposed commitments are not currently enforceable. It does not grant binding governance authority or change emergency behavior.</p>
      <h2 className="text-xl font-semibold">Take part in the founding discussion</h2>
      <p>These submissions are advisory. The GitHub issue number is the durable public record; comments and linked pull requests show review and revisions. No vote or donation grants additional authority.</p>
      <ul className="grid gap-2 sm:grid-cols-2">{actions.map((action) => <li key={action}><a className="underline text-primary" href={submissionUrl} target="_blank" rel="noopener noreferrer">{action} ↗</a></li>)}</ul>
      <p className="text-sm">GitHub issues are public and require an account. Do not include health records, location, contact details or anyone else&apos;s private information. For feedback that should not be public, email <a className="underline" href="mailto:narcoguard607@gmail.com?subject=NarcoGuard%20Constitution%20feedback">narcoguard607@gmail.com</a>. Email is not a secure emergency channel. Submissions do not change the Constitution automatically.</p>
    </div>
    <div className="border rounded-xl p-6 space-y-3" aria-label="Ratification status">
      <h2 className="text-xl font-semibold">Ratification: not yet ratified</h2>
      <p>Ratification is a decision by the founder and the community through a public process — not by an agent, a vote count alone, or a donation. No vote has taken place.</p>
      <h3 className="font-semibold">How ratification works (proposed)</h3>
      <ol className="list-decimal pl-5 space-y-1">
        <li>Public review of the draft and the process — at least 30 days, through the issue form above or by email.</li>
        <li>The final text is frozen, then a 14-day cooling-off period.</li>
        <li>A vote by Support and Object submissions — one voice per person.</li>
        <li>Independent rights review, published before the result is declared.</li>
        <li>The result is published here with the counts and the record.</li>
      </ol>
      <p>Proposed threshold: at least 25 Support submissions from distinct people, Support outnumbering Object by at least 2 to 1, no unresolved objection identifying a rights-floor harm, and a published independent rights review. The threshold is set before the vote and never changed during it.</p>
      <p>Read the proposed process in full: <a className="underline text-primary" href="https://github.com/coden607/narcoguard-pwa/blob/main/docs/governance/RATIFICATION-PROCESS.md" target="_blank" rel="noopener noreferrer">docs/governance/RATIFICATION-PROCESS.md ↗</a>. Proposed privacy guarantees are in section 2A of the draft below, marked PROPOSED — NOT YET ADOPTED.</p>
    </div>
    <article className="whitespace-pre-wrap wrap-break-word leading-relaxed border rounded-xl p-6">{text}</article>
  </main>
}
