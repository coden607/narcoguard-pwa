"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  CURATED_CATEGORY_LABELS,
  CURATED_PACKS,
  curatedCategoriesPresent,
  curatedTelHref,
  curatedVerifiedLabel,
  filterCuratedResources,
  groupCuratedResources,
  type CuratedCategory,
  type CuratedResource,
} from "@/lib/curated-resources"

function CuratedCard({ resource }: { resource: CuratedResource }) {
  const tel = curatedTelHref(resource.phone)
  return (
    <li className="border rounded-lg p-3 space-y-1">
      <p className="font-semibold">
        {resource.name}
        {resource.national && <span className="font-normal text-muted-foreground"> · national</span>}
      </p>
      <p className="text-sm">{resource.services}</p>
      {resource.eligibility && <p className="text-sm text-muted-foreground">Who it is for: {resource.eligibility}</p>}
      {resource.applySteps && resource.applySteps.length > 0 && (
        <div className="text-sm">
          <p className="font-medium">How to apply</p>
          <ol className="list-decimal pl-5 space-y-0.5">
            {resource.applySteps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </div>
      )}
      {resource.address && <p className="text-sm text-muted-foreground">{resource.address}</p>}
      {resource.hours && <p className="text-sm text-muted-foreground">{resource.hours}</p>}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {resource.phone && tel && (
          <a className="underline text-primary inline-flex min-h-6 items-center" href={tel}>Call {resource.phone}</a>
        )}
        {resource.phone && !tel && <span className="inline-flex min-h-6 items-center">{resource.phone}</span>}
        {resource.website && (
          <a className="underline text-primary inline-flex min-h-6 items-center" href={resource.website} target="_blank" rel="noopener noreferrer">Website</a>
        )}
      </div>
    </li>
  )
}

/**
 * Hand-verified local free-services directory. The person picks the region pack themselves;
 * no location is requested, guessed or stored. Listings carry their verification date and a
 * call-first warning because funding and eligibility change.
 */
export function CuratedDirectory() {
  const [packId, setPackId] = useState(CURATED_PACKS[0]?.id ?? "")
  const [category, setCategory] = useState<CuratedCategory | "all">("all")
  const [query, setQuery] = useState("")
  const pack = CURATED_PACKS.find((candidate) => candidate.id === packId) ?? CURATED_PACKS[0]

  const groups = useMemo(
    () => (pack ? groupCuratedResources(filterCuratedResources(pack, { category, query })) : []),
    [pack, category, query],
  )
  const shown = groups.reduce((total, group) => total + group.resources.length, 0)

  if (!pack) return null

  return (
    <section className="space-y-4" aria-labelledby="curated-heading" data-testid="curated-directory">
      <div className="space-y-1">
        <h2 id="curated-heading" className="text-xl font-semibold">{pack.title}</h2>
        <p className="text-sm text-muted-foreground">
          Every free service we could verify in {pack.region}: housing, food, health, benefits, legal help and more.
          {` ${curatedVerifiedLabel(pack)}`} In an emergency call <a className="underline text-primary" href="tel:911">911</a> first.
        </p>
      </div>
      {CURATED_PACKS.length > 1 && (
        <div className="flex items-center gap-2">
          <label htmlFor="curated-pack" className="text-sm font-medium">Region</label>
          <select
            id="curated-pack"
            className="bg-background border rounded p-2"
            value={pack.id}
            onChange={(event) => { setPackId(event.target.value); setCategory("all") }}
          >
            {CURATED_PACKS.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>{candidate.region}</option>
            ))}
          </select>
        </div>
      )}
      <div className="space-y-2">
        <label htmlFor="curated-search" className="font-medium">Search free services</label>
        <input
          id="curated-search"
          type="search"
          className="w-full bg-background border rounded p-2"
          placeholder="For example: rent, food pantry, legal, heating"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by kind of help">
          <Button type="button" size="sm" variant={category === "all" ? "default" : "outline"} aria-pressed={category === "all"} onClick={() => setCategory("all")}>
            Everything ({pack.resources.length})
          </Button>
          {curatedCategoriesPresent(pack).map((candidate) => (
            <Button
              key={candidate}
              type="button"
              size="sm"
              variant={category === candidate ? "default" : "outline"}
              aria-pressed={category === candidate}
              onClick={() => setCategory(category === candidate ? "all" : candidate)}
            >
              {CURATED_CATEGORY_LABELS[candidate]}
            </Button>
          ))}
        </div>
      </div>
      <p className="text-sm text-muted-foreground" role="status">
        {shown === 0 ? "Nothing matches. Try fewer words, or call 211 for local help." : `Showing ${shown} of ${pack.resources.length} listings.`}
      </p>
      {groups.map((group) => (
        <section key={group.category} className="space-y-2" aria-labelledby={`curated-${group.category}`} data-testid={`curated-${group.category}`}>
          <h3 id={`curated-${group.category}`} className="font-semibold">{group.label}</h3>
          <ul className="space-y-2">
            {group.resources.map((resource) => <CuratedCard key={resource.name} resource={resource} />)}
          </ul>
        </section>
      ))}
      <p className="text-xs text-muted-foreground">{pack.note} {curatedVerifiedLabel(pack)}</p>
    </section>
  )
}
