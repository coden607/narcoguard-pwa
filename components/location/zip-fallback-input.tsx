"use client"

// Manual ZIP fallback for coarse-area features, for people who deny or cannot
// use device location. Only the 5-digit ZIP is looked up (via OpenStreetMap)
// to find the approximate area; no exact location is sent or stored.

export function ZipFallbackInput({
  id,
  value,
  onChange,
  disabled = false,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm">
        Or enter a ZIP code instead of using device location (optional)
        <input
          id={id}
          className="mt-1 block w-36 rounded border bg-background p-2"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={10}
          placeholder="ZIP code"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value.replace(/[^\d-]/g, ""))}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        If you enter a ZIP, only that ZIP is looked up via OpenStreetMap to find your approximate area —
        your device location is not requested, and no exact location is sent or stored.
      </p>
    </div>
  )
}
