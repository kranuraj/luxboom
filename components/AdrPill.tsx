import { adrBand } from "@/lib/adr";

/** ADR % as a pill coloured by the owner's five bands (lib/adr.ts); "—" when unknown. */
export function AdrPill({ value }: { value: number | null | undefined }) {
  if (value == null) return <>—</>;
  const band = adrBand(value);
  return (
    <span className={`adr-pill adr-${band.band}`} aria-label={`${value.toFixed(2)}%, ${band.label}`}>
      {value.toFixed(2)}%
    </span>
  );
}
