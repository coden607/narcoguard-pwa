import type { Metadata } from "next"
import { CheckOnMeTimer } from "@/components/harm-reduction/check-on-me-timer"

export const metadata: Metadata = {
  title: "Never-use-alone check-on-me session | NarcoGuard",
  description: "Start a session and tap I'm okay at each check-in. Miss one and your phone sounds a loud alarm showing anyone nearby how to call 911 and give naloxone. Works offline; contacts no one automatically.",
}

export default function CheckOnMePage() {
  return (
    <main className="mx-auto max-w-xl space-y-6 p-4 sm:p-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">Never-use-alone session</h1>
        <p className="text-muted-foreground">For when you might use alone. Everything stays on this phone. Having someone with you, and naloxone in reach, is still safer. In an emergency, call 911.</p>
      </header>
      <CheckOnMeTimer />
      <p className="text-xs text-muted-foreground">General information, not medical advice. In an emergency, call 911.</p>
    </main>
  )
}
