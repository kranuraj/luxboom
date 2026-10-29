/** A small, quiet loader for the table area. */
export function TableLoader({ label }: { label: string }) {
  return (
    <div className="table-loader" role="status" aria-live="polite">
      <span className="table-loader-ring" aria-hidden="true" />
      <span>{label}…</span>
    </div>
  );
}
