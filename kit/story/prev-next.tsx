import "./story.css"

export type DayEntry = {
  day: number
  title: string
  /** One-line hook, ideally with the number. */
  hook: string
  href: string
}

/** Links to the previous and next days. Either end may be missing (Day 1, Day 20). */
export function PrevNext({ prev, next }: { prev?: DayEntry; next?: DayEntry }) {
  if (!prev && !next) return null
  return (
    <nav className="k-story-pn" aria-label="More stories in the series">
      {prev ? <Item entry={prev} dir="prev" /> : <span />}
      {next ? <Item entry={next} dir="next" /> : <span />}
    </nav>
  )
}

function Item({ entry, dir }: { entry: DayEntry; dir: "prev" | "next" }) {
  return (
    <a className="k-story-pn-item" href={entry.href} rel={dir} data-dir={dir}>
      <span className="k-story-pn-day">
        {dir === "prev" ? "← " : null}
        {dir === "prev" ? "Previous" : "Next"} · Day {entry.day}/20
        {dir === "next" ? " →" : null}
      </span>
      <span className="k-story-pn-title">{entry.title}</span>
      <span className="k-story-pn-hook">{entry.hook}</span>
    </a>
  )
}
