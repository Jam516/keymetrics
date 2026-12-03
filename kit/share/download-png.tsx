import "./share.css"

/**
 * Downloads a chart as a PNG with the title, source and credit baked in.
 * `href` points at a route handler that renders it with next/og (for example
 * /kit/share/rent-chart). Same-origin, so the `download` filename applies.
 */
export function DownloadPng({
  href,
  filename,
  label = "Download chart (PNG)",
  size = "1600×900",
}: {
  href: string
  /** Saved file name, e.g. "london-one-bed-rent-keymetrics.png". */
  filename: string
  label?: string
  size?: string
}) {
  return (
    <a className="k-share-btn" href={href} download={filename} type="image/png">
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 2v8.5M4.5 7 8 10.5 11.5 7M2.5 13.5h11" />
      </svg>
      {label}
      <span className="k-share-meta">{size}</span>
    </a>
  )
}
