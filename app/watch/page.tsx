"use client"

import Image from "next/image"
import { useState } from "react"
import { AlertTriangle, Bell, DollarSign, ExternalLink, HeartPulse, Phone, Shield, Sun, Syringe, Users } from "lucide-react"
import { ParticleField } from "@/components/effects/particle-field"
import { HolographicCard } from "@/components/effects/holographic-card"
import { HoloWatchShowcase } from "@/components/effects/holo-watch-showcase"
import { Button } from "@/components/ui/button"
import { OwnerLock } from "@/components/watch/owner-lock"
import { FUNDING_GOAL } from "@/lib/funding-goal"

// Public concept page. Engineering detail (dimensions, battery capacity, part numbers, parts
// costs, CAD and PCB data) is kept out of this public app on purpose; it lives in the private
// hardware repository. Everything here is a simplified, non-proprietary summary.

const HERO_RENDER = "/images/ng-rev5-hero-titanium.jpg?rev=titanium-solar-2026-11-18"
const FINISHED_REV = "?rev=finished-2026-11-29"
// Finished-product (fully assembled) concept renders. No internals, no part labels, no dimensions.
const FINISHED_RENDERS = [
  { src: `/images/ng-finished-ng46-titanium.jpg${FINISHED_REV}`, title: "NG46 in natural titanium", alt: "Concept render of the fully assembled NarcoGuard NG46 in natural titanium on a titanium link bracelet with solar cells in the band" },
  { src: `/images/ng-finished-ng40-rose.jpg${FINISHED_REV}`, title: "NG40 in rose gold titanium", alt: "Concept render of the fully assembled NarcoGuard NG40 in rose gold titanium on a matching link bracelet with solar cells in the band" },
  { src: `/images/ng-finished-caseback.jpg${FINISHED_REV}`, title: "Case back and sensor window", alt: "Concept render of the back of the fully assembled NG watch, showing the sensor window, skin contacts and wireless charging area" },
] as const

const SIZES = {
  "46": {
    label: "NG46 Rugged",
    fit: "Larger / rugged fit",
    summary: "The larger size concept, shown in silver or natural titanium. Bigger case and display.",
  },
  "40": {
    label: "NG40 Elegant",
    fit: "Smaller-wrist / refined fit",
    summary: "The smaller size concept, shown in rose gold titanium, with a smaller case, display and battery. Anyone can wear either size.",
  },
} as const
type SizeId = keyof typeof SIZES

const GOALS = [
  { icon: HeartPulse, title: "Vital-sign sensing research", text: "Wrist sensing research for heart rate, an oxygen estimate and motion. It does not detect overdose today, and accuracy has not been validated." },
  { icon: Phone, title: "SOS and emergency call", text: "Planned SOS and emergency-call functions, with the overdose response steps on screen." },
  { icon: Bell, title: "Alarm", text: "A planned alarm as part of the safety functions both sizes share." },
  { icon: Users, title: "Hero Network access", text: "Access to the NarcoGuard Hero Network of trained volunteers, live for verified, opted-in Heroes where coverage exists. Always call 911 first." },
  { icon: Sun, title: "Power design", text: "Wireless charging, with solar cells in the band as a research addition. Battery life is a design target and has not been measured." },
  { icon: Shield, title: "Privacy", text: "Any camera stays optional and off by default. A privacy and security review is still required, and no HIPAA claim is made." },
]

export default function NGWatchPage() {
  const goFundMeUrl = process.env.NEXT_PUBLIC_GOFUNDME_URL || "https://www.gofundme.com/f/save-lives-with-narcoguard-ng2pro-watches"
  const investorUrl = process.env.NEXT_PUBLIC_INVESTOR_CONTACT_URL || "mailto:narcoguard607@gmail.com?subject=NarcoGuard%20investment%20inquiry"
  const [sizeId, setSizeId] = useState<SizeId>("46")
  const size = SIZES[sizeId]

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      <ParticleField count={80} />
      <div className="absolute inset-0 bg-linear-to-br from-primary/5 via-background to-secondary/5" />

      <div className="relative z-10 container mx-auto px-4 py-6">
        <header className="flex flex-wrap items-center justify-between gap-3 mb-8">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold glow-text">NarcoGuard NG Watch Concept</h1>
            <p className="text-sm text-muted-foreground mt-1">An overdose-response wearable in development. Not a medical device, and none has shipped.</p>
          </div>
          <a href={goFundMeUrl} target="_blank" rel="noopener noreferrer">
            <Button className="bg-green-500 hover:bg-green-600 text-black font-bold whitespace-nowrap">
              <DollarSign className="w-4 h-4 mr-2" />
              Fund This
            </Button>
          </a>
        </header>

        <HoloWatchShowcase className="mb-8" title="NG concept hologram" />

        <section className="mb-8 rounded-2xl neon-border bg-background/40 p-4" aria-labelledby="size-heading" data-testid="watch-size">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 id="size-heading" className="text-lg font-bold">Two size concepts</h2>
              <p className="text-sm text-muted-foreground">
                Both sizes are planned to run the same safety functions: SOS, emergency call, overdose steps and the alarm.
              </p>
            </div>
            <div className="flex shrink-0 gap-2" role="group" aria-label="Watch size">
              {(Object.keys(SIZES) as SizeId[]).map((id) => (
                <Button
                  key={id}
                  type="button"
                  variant={sizeId === id ? "default" : "outline"}
                  aria-pressed={sizeId === id}
                  onClick={() => setSizeId(id)}
                  className="flex h-auto flex-col items-start px-4 py-2"
                >
                  <span className="font-bold">{SIZES[id].label}</span>
                  <span className="text-[11px] font-normal">{SIZES[id].fit}</span>
                </Button>
              ))}
            </div>
          </div>
          <p className="mt-3 text-sm" aria-live="polite">{size.summary}</p>

          <figure className="mt-4" data-testid="rev5-primary-visuals">
            <div className="overflow-hidden rounded-2xl border border-primary/30 bg-background/40">
              <Image
                src={HERO_RENDER}
                alt="Concept render of NarcoGuard NG46 in natural titanium and NG40 in rose gold titanium, both on titanium link bracelets with integrated solar cells"
                width={1280}
                height={720}
                sizes="(min-width: 1152px) 1100px, 100vw"
                className="block h-auto w-full object-contain"
              />
            </div>
            <a href={HERO_RENDER} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Open full-size concept render</a>
            <figcaption className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-muted-foreground">
              <strong className="text-foreground">Concept render.</strong> The design direction is a premium solid metal titanium link bracelet with solar cells integrated into the band, in silver, natural titanium or rose gold titanium finishes. These are generated design visuals, not photographs of a built watch. Final size, materials and internal layout are not settled.
            </figcaption>
          </figure>
        </section>

        <section className="mb-8 grid gap-6 lg:grid-cols-[1fr_.8fr]" aria-labelledby="inside-heading">
          <HolographicCard className="p-6" glowIntensity="high">
            <h2 id="inside-heading" className="text-2xl font-bold">What it is designed to do</h2>
            <p className="text-sm text-muted-foreground mt-1">Design goals, not working features. Each one needs prototyping, testing and clinical validation.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {GOALS.map(({ icon: Icon, title, text }) => (
                <div key={title} className="rounded-lg border border-border/60 bg-background/40 p-4">
                  <h3 className="flex items-center gap-2 font-semibold"><Icon className="h-4 w-4 text-primary" aria-hidden="true" />{title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{text}</p>
                </div>
              ))}
            </div>
          </HolographicCard>
          <figure className="rounded-2xl border border-border/60 bg-background/40 p-4" data-testid="watch-finished-renders">
            <h2 className="text-lg font-bold">The finished watch</h2>
            <div className="mt-3 grid gap-3">
              {FINISHED_RENDERS.map(({ src, title, alt }) => (
                <div key={src} className="overflow-hidden rounded-xl border border-primary/20 bg-black">
                  <Image src={src} alt={alt} width={1152} height={864} sizes="(min-width: 1024px) 40vw, 100vw" className="block h-auto w-full" />
                  <p className="px-3 py-2 text-xs text-muted-foreground"><strong className="text-foreground">Concept render:</strong> {title}</p>
                </div>
              ))}
            </div>
            <figcaption className="mt-3 text-xs text-muted-foreground">
              Concept renders of the fully assembled watch. They are generated design visuals, not photographs of a built watch.
            </figcaption>
          </figure>
        </section>

        <section className="mb-8 rounded-2xl border border-red-500/30 bg-red-500/5 p-5" data-testid="modular-auto-injector">
          <p className="text-xs uppercase tracking-[0.18em] text-red-300">Research module</p>
          <h2 className="mt-1 text-2xl font-bold flex items-center gap-2"><Syringe className="h-5 w-5" aria-hidden="true" />Modular auto-injector research pod</h2>
          <p className="mt-3 text-sm text-muted-foreground">
            Medication delivery is being explored as a separate, removable research module, not part of the base watch. It would need clinical, pharmaceutical, human-factors and FDA combination-product work before any human-use claim.
          </p>
          <p className="mt-3 font-semibold text-red-200">
            No NarcoGuard watch currently injects naloxone. Dose, delivery mechanism and activation logic are not finalized.
          </p>
        </section>

        <section className="mb-8 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm" aria-labelledby="status-heading">
          <h2 id="status-heading" className="font-semibold text-amber-300 flex items-center gap-2"><AlertTriangle className="h-4 w-4" aria-hidden="true" />Development status</h2>
          <p className="text-muted-foreground mt-1">
            The NG watch is a concept: it is not a finished product and none has shipped. Nothing on this page is a measurement from hardware. Detailed engineering files are kept private and are not published on this site.
          </p>
          <a href={investorUrl} target="_blank" rel="noopener noreferrer" className="inline-flex mt-3 text-primary font-semibold hover:underline">
            Request the investor technical package <ExternalLink className="w-4 h-4 ml-1" />
          </a>
        </section>

        <section className="mb-8">
          <OwnerLock />
        </section>

        <section className="mb-8 p-6 rounded-2xl neon-border bg-linear-to-r from-green-500/20 via-primary/10 to-green-500/20">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-balance">Fund NG engineering and validation</h2>
              <p className="text-muted-foreground mt-1">Current planning goal: <span className="text-green-400 font-bold">${FUNDING_GOAL.toLocaleString("en-US")}</span>. This supports design, electronics, safety, human-factors, regulatory and prototype work. It is not a preorder or a promise of a fixed number of watches.</p>
            </div>
            <div className="flex gap-3">
              <a href={goFundMeUrl} target="_blank" rel="noopener noreferrer">
                <Button size="lg" className="bg-green-500 hover:bg-green-600 text-black font-bold">
                  <DollarSign className="w-5 h-5 mr-2" />
                  Donate Now
                </Button>
              </a>
              <a href={investorUrl} target="_blank" rel="noopener noreferrer">
                <Button size="lg" variant="outline" className="neon-border bg-transparent">
                  Partner With Us
                </Button>
              </a>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
