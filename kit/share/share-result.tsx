import "./share.css"

/** https://x.com/intent/post with prefilled text and url. */
export function xIntent(text: string, url: string) {
  const q = new URLSearchParams({ text, url })
  return `https://x.com/intent/post?${q.toString()}`
}

/**
 * Share one result: an X intent link with prefilled text, and the result's
 * own 1200×630 image (from a route handler such as /kit/share/rent/[slug]),
 * shown as a preview. Set the same image as the page's og:image so the
 * post unfurls with it.
 */
export function ShareResult({
  text,
  url,
  image,
  label = "Post on X",
}: {
  /** Prefilled post text: one sentence with the number. The url is appended by X. */
  text: string
  /** Absolute URL of the result, including its query (?b=hackney). */
  url: string
  /** The result's social card. */
  image: { src: string; alt: string }
  label?: string
}) {
  return (
    <div className="k-share-result">
      {/* A prerendered PNG: next/image would only re-encode it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="k-share-card" src={image.src} alt={image.alt} width={1200} height={630} loading="lazy" />
      <p className="k-share-text">{text}</p>
      <div className="k-share-actions">
        <a className="k-share-btn" href={xIntent(text, url)} target="_blank" rel="noreferrer">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2.5 2.5 13.5 13.5M13.5 2.5 2.5 13.5" />
          </svg>
          {label}
          <span className="k-sr"> (opens X in a new tab)</span>
        </a>
        <a className="k-share-link" href={image.src} download>
          Download card
        </a>
      </div>
    </div>
  )
}
