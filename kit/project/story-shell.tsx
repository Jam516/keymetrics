import type { ReactNode } from "react"

import { BackRow, DayMark } from "@/kit/components/marks"
import { StoryHeader } from "@/kit/components/story"
import { getPrevNext, type LoadedProject } from "@/kit/project/load"
import { Byline } from "@/kit/story/byline"
import { HowIBuiltThis } from "@/kit/story/how-i-built-this"
import { PrevNext } from "@/kit/story/prev-next"
import { SourcesDrawer } from "@/kit/story/sources-drawer"

const REPO = "https://github.com/Jam516/keymetrics/tree/master/projects"

/** Byline for a story without a publish date yet (drafts): Day mark, author (the back row shows the status). */
function DraftByline({
  project,
  mark,
}: {
  project: LoadedProject
  mark: boolean
}) {
  return (
    <div className="k-story-byline">
      {mark ? <DayMark day={project.day} /> : null}
      <p className="k-story-byline-meta">
        <span>
          By <b>Kofi Kufuor</b>{" "}
          <a href="https://x.com/0xKofi" rel="author">
            @0xKofi
          </a>
        </span>
        {project.readingMinutes ? (
          <span>{project.readingMinutes} min read</span>
        ) : null}
      </p>
    </div>
  )
}

/**
 * The generic story page, in the writing pages' reading column: the back row
 * ("← 20 Days" and the date), the header (topic, title, dek, byline), the story body, then the methods and sources drawer,
 * how I built this, and prev/next. Templates wrap it and fill `children`;
 * pass `dek={null}` to keep the header short (the hook is then not shown).
 *
 * The Day N/20 mark, once per first screen: a template whose hero is a chart
 * (`markInChart`, chart-story) shows it in that chart's frame, where a
 * screenshot keeps it, and not in the byline; otherwise it is the byline's
 * and chart frames in the body hide theirs. (Lookup does the same: the mark
 * is its context chart's, never above the H1.)
 */
export function StoryShell({
  project,
  dek = project.hook,
  children,
  markInChart = false,
}: {
  project: LoadedProject
  dek?: ReactNode
  children: ReactNode
  /** The hero chart's frame carries the Day mark; the byline leaves it out. */
  markInChart?: boolean
}) {
  const { prev, next } = getPrevNext(project.day)
  const byline =
    project.published && project.readingMinutes ? (
      <Byline
        day={project.day}
        published={project.published}
        updated={project.updated}
        readingMinutes={project.readingMinutes}
        mark={!markInChart}
      />
    ) : (
      <DraftByline project={project} mark={!markInChart} />
    )
  return (
    // <main>: one main landmark per page (axe/Lighthouse landmark-one-main).
    <main className="k-shell-page">
      <BackRow
        date={project.published}
        status={project.status === "draft" ? "Draft" : "Not yet published"}
      />
      <StoryHeader
        topic={project.topic}
        headline={project.title}
        dek={dek ?? undefined}
      >
        {byline}
      </StoryHeader>
      <div className="k-shell-body">{children}</div>
      <div className="k-shell-end">
        <SourcesDrawer sources={project.sources} methods={project.methods} />
        <HowIBuiltThis
          tools={project.tools ?? []}
          build={project.cost}
          code={{
            href: project.code ?? `${REPO}/${project.dir}`,
            label: project.code
              ? undefined
              : `projects/${project.dir} on GitHub`,
          }}
        />
        <PrevNext prev={prev} next={next} />
      </div>
    </main>
  )
}
