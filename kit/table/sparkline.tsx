/**
 * Tiny inline trend line. Server-renderable (no hooks, no client JS).
 * Scaled to its own min and max, so it shows shape, not level. Missing
 * points (null) break the line; a lone point between gaps is a dot. The last
 * point is always marked in the accent; `highlight` draws the line in it too.
 */
export function Sparkline({
  values,
  label,
  width = 96,
  height = 24,
  highlight = false,
}: {
  values: (number | null)[]
  /** Accessible description, e.g. "£450k in 2017 to £520k in 2026". */
  label: string
  width?: number
  height?: number
  highlight?: boolean
}) {
  const pad = 3
  const nums = values.filter((v): v is number => v !== null)
  if (nums.length === 0) {
    return (
      <span className="k-table-spark-none" aria-label={label}>
        –
      </span>
    )
  }
  const min = Math.min(...nums)
  const max = Math.max(...nums)
  const n = values.length
  const x = (i: number) => pad + (n === 1 ? 0 : (i / (n - 1)) * (width - pad * 2))
  const y = (v: number) =>
    max === min ? height / 2 : pad + (1 - (v - min) / (max - min)) * (height - pad * 2)
  const f = (v: number) => Math.round(v * 10) / 10

  let d = ""
  const dots: number[] = []
  let lastIdx = -1
  values.forEach((v, i) => {
    if (v === null) return
    const prev = i > 0 ? values[i - 1] : null
    const next = i < n - 1 ? values[i + 1] : null
    d += `${prev === null ? "M" : "L"}${f(x(i))} ${f(y(v))}`
    if (prev === null && next === null) dots.push(i)
    lastIdx = i
  })

  return (
    <svg
      className="k-table-spark"
      data-hi={highlight ? "" : undefined}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
    >
      {d ? <path d={d} /> : null}
      {dots
        .filter((i) => i !== lastIdx)
        .map((i) => (
          <circle key={i} className="k-table-spark-pt" cx={f(x(i))} cy={f(y(values[i]!))} r={1.5} />
        ))}
      <circle
        className="k-table-spark-last"
        cx={f(x(lastIdx))}
        cy={f(y(values[lastIdx]!))}
        r={2.5}
      />
    </svg>
  )
}
