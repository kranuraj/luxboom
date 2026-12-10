// Shown the moment a chart is tapped (phones open charts in the same page), until the chart arrives.
export default function ChartLoading() {
  return (
    <div className="ct-loading" role="status" aria-label="Loading chart">
      <span className="ct-loading-dot" aria-hidden="true" />
    </div>
  );
}
