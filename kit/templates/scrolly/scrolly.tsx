import {
  Children,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react"

import { ScrollyLive } from "@/kit/templates/scrolly/scrolly-island"

import "./scrolly.css"

/*
 * Scrollytelling template (Days 7, 8, 14, 18).
 *
 * Every graphic state is a server-rendered chart. The island only decides
 * which pre-rendered state is visible (an opacity crossfade), so there is
 * no client-side charting and the client JS is a few hundred bytes.
 *
 * Two layouts, chosen in CSS, never in JS (so there's no flash):
 *  - static (default; JS off, reduced motion, print, old browsers): each step
 *    is followed by its own copy of its graphic state, top to bottom.
 *  - sticky (screen + `scripting: enabled` + no reduced-motion preference):
 *    the inline copies are hidden and one sticky stage holds every state.
 */

export type ScrollyVariant = "side" | "behind"

export type ScrollyGraphicProps = {
  /** State id that steps point at. */
  state: string
  /** Text alternative for this state: states what the graphic shows now. Announced when it becomes active. */
  alt: string
  /** The server-rendered graphic for this state, usually a <ChartFrame>. */
  children: ReactNode
}

/** One graphic state. Pass a list of these to `<Scrolly graphics>`. */
export function ScrollyGraphic({
  state,
  alt,
  children,
  active,
}: ScrollyGraphicProps & { active?: boolean }) {
  return (
    <div className="k-scrolly-state" data-state={state} data-alt={alt} data-active={active ? "" : undefined}>
      <p className="k-sr">{alt}</p>
      {children}
    </div>
  )
}

export type ScrollyStepProps = {
  /** Which graphic state this step shows. Several steps may share one. */
  state: string
  children: ReactNode
  /** Set by <Scrolly>; don't pass. */
  index?: number
  /** Set by <Scrolly>; don't pass. */
  id?: string
  /** Set by <Scrolly>; don't pass. */
  inline?: ReactNode
}

/** A step of text. In the static layout it is followed by its graphic state. */
export function ScrollyStep({ state, children, index = 0, id, inline }: ScrollyStepProps) {
  return (
    <div
      className="k-scrolly-step"
      id={id}
      data-state={state}
      data-active={index === 0 ? "" : undefined}
    >
      <div className="k-scrolly-card">{children}</div>
      {inline ? <div className="k-scrolly-inline">{inline}</div> : null}
    </div>
  )
}

/**
 * Sticky graphic + text steps that scroll past and switch its state.
 *
 * ```tsx
 * <Scrolly id="rent" label="London rents, 2016–2026" graphics={[
 *   <ScrollyGraphic key="all" state="all" alt="…"><ChartFrame …/></ScrollyGraphic>,
 * ]}>
 *   <ScrollyStep state="all"><p>…</p></ScrollyStep>
 * </Scrolly>
 * ```
 */
export function Scrolly({
  id,
  label,
  graphics,
  children,
  variant = "side",
}: {
  /** Unique on the page. Steps get ids `${id}-step-N` (1-based) for links. */
  id: string
  /** Accessible name of the scrollytelling section. */
  label: string
  graphics: ReactElement<ScrollyGraphicProps>[]
  /** <ScrollyStep> elements. */
  children: ReactNode
  /** "side": sticky graphic on the right (desktop). "behind": full-width graphic with the steps over it. Mobile always puts the graphic on top. */
  variant?: ScrollyVariant
}) {
  const byState = new Map(graphics.map((g) => [g.props.state, g.props]))
  const steps = Children.toArray(children).filter(
    (c): c is ReactElement<ScrollyStepProps> => isValidElement(c)
  )
  const first = steps[0]?.props.state
  for (const s of steps)
    if (!byState.has(s.props.state))
      throw new Error(`Scrolly ${id}: step points at unknown state "${s.props.state}"`)

  return (
    <section className="k-scrolly" id={id} data-variant={variant} aria-label={label}>
      <div className="k-scrolly-stage">
        <div className="k-scrolly-states">
          {graphics.map((g) => (
            <ScrollyGraphic key={g.props.state} {...g.props} active={g.props.state === first} />
          ))}
        </div>
      </div>
      <div className="k-scrolly-steps">
        {steps.map((s, i) => {
          const g = byState.get(s.props.state)!
          return cloneElement(s, {
            key: i,
            index: i,
            id: `${id}-step-${i + 1}`,
            inline: (
              <>
                <p className="k-sr">{g.alt}</p>
                {g.children}
              </>
            ),
          })
        })}
      </div>
      <ScrollyLive />
    </section>
  )
}
