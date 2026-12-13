import type { ReactNode } from "react"

import { BackRow } from "@/kit/components/marks"
import { Figures } from "@/kit/components/story"
import type { LoadedProject } from "@/kit/project/load"
import { MethodsButton, MethodsDialog, type MethodologyParts } from "@/kit/story/methods-dialog"

const REPO = "https://github.com/Jam516/keymetrics/tree/master/projects"

/**
 * The one-thing page, every trend template's shell (after walzr.com's project
 * pages). Top to bottom:
 *
 *   back row ("← Trends · 6 December 2026": the hub, then the date)
 *   → topic → the title (project.json `title`: short, 2–4 words, no number)
 *   → the finding (`hook`: 1–3 plain sentences with the key number, a claim)
 *   → the one visualization or tool (`children`)
 *   → a row with the Methodology button and the one-line source credit
 *     (`card.source`)
 *   → the Methodology dialog (method, caveats, sources, how I built this).
 *
 * No long prose: anything a reader needs to trust the number goes in the
 * dialog (story.tsx `methodology()`), in plain words. The chart under the
 * hook does not repeat the finding as its title (ChartFrame without
 * `title`); it keeps its alt.
 */
export function StoryShell({
  project,
  methodology,
  description = project.hook,
  children,
}: {
  project: LoadedProject
  /** From story.tsx `methodology()`; without it the dialog shows project.json `methods`. */
  methodology?: MethodologyParts
  /** Default: project.json `hook`. `null` leaves it out. */
  description?: ReactNode
  children: ReactNode
}) {
  return (
    // <main>: one main landmark per page (axe/Lighthouse landmark-one-main).
    <main className="k-shell-page">
      <ShellBackRow project={project} />
      <ShellHeader project={project} description={description} />
      <div className="k-os-thing">{children}</div>
      <ShellEnd project={project} methodology={methodology} />
    </main>
  )
}

/**
 * The back row, plus the page theme marker: with project.json `theme: "dark"`
 * an empty [data-k-theme-page="dark"] element that kit/kit.css reads with
 * :has() to give the whole page (site frame and dialog too) the dark tokens.
 * Every template renders ShellBackRow, so every template gets the theme.
 */
export function ShellBackRow({ project }: { project: LoadedProject }) {
  return (
    <>
      {project.theme === "dark" ? <span hidden data-k-theme-page="dark" /> : null}
      <BackRow date={project.published} status={project.status === "draft" ? "Draft" : undefined} />
    </>
  )
}

/** Topic, the title (h1) and the finding (the hook). */
export function ShellHeader({
  project,
  description = project.hook,
}: {
  project: LoadedProject
  description?: ReactNode
}) {
  return (
    <header className="k-os-head">
      <p className="k-kicker">{project.topic}</p>
      <h1 className="k-headline">
        <Figures>{project.title}</Figures>
      </h1>
      {description ? <p className="k-os-desc">{description}</p> : null}
    </header>
  )
}

/** "How I built this", from project.json `tools`, `code` and cost.json. */
export function projectBuild(project: LoadedProject) {
  return {
    tools: project.tools ?? [],
    cost: project.cost,
    code: {
      href: project.code ?? `${REPO}/${project.dir}`,
      label: project.code ? undefined : `projects/${project.dir} on GitHub`,
    },
  }
}

/** The row under the one thing (Methodology, source credit), then the dialog. */
export function ShellEnd({
  project,
  methodology,
}: {
  project: LoadedProject
  methodology?: MethodologyParts
}) {
  return (
    <>
      <div className="k-os-foot">
        <MethodsButton />
        <p className="k-os-credit">Source: {project.card.source}</p>
      </div>
      <MethodsDialog
        method={methodology?.method ?? project.methods}
        caveats={methodology?.caveats}
        sources={project.sources}
        build={projectBuild(project)}
      />
    </>
  )
}
