import type { ReactNode } from "react"

import { StoryHero } from "@/kit/components/hero"
import { DayMark, SkinScope } from "@/kit/components/marks"
import { getPrevNext, type LoadedProject } from "@/kit/project/load"
import { Byline } from "@/kit/story/byline"
import { HowIBuiltThis } from "@/kit/story/how-i-built-this"
import { PrevNext } from "@/kit/story/prev-next"
import { SourcesDrawer } from "@/kit/story/sources-drawer"

import "./shell.css"

const REPO = "https://github.com/Jam516/keymetrics/tree/master/projects"

/** Byline for a story without a publish date yet (drafts): Day mark, author, status. */
function DraftByline({ project }: { project: LoadedProject }) {
  return (
    <div className="k-story-byline">
      <DayMark day={project.day} />
      <p className="k-story-byline-meta">
        <span>
          By <b>Kofi Kufuor</b>{" "}
          <a href="https://x.com/0xKofi" rel="author">
            @0xKofi
          </a>
        </span>
        <span>{project.status === "draft" ? "Draft, not yet published" : "Not yet published"}</span>
        {project.readingMinutes ? <span>{project.readingMinutes} min read</span> : null}
      </p>
    </div>
  )
}

/**
 * The generic story page: skin, a slim series link, the hero header (kicker,
 * title, dek, byline), the story body, then the methods and sources drawer,
 * how I built this, and prev/next. Templates wrap it and fill `children`;
 * pass `dek={null}` to keep the header short (the hook is then not shown).
 */
export function StoryShell({
  project,
  dek = project.hook,
  children,
}: {
  project: LoadedProject
  dek?: ReactNode
  children: ReactNode
}) {
  const { prev, next } = getPrevNext(project.day)
  const byline =
    project.published && project.readingMinutes ? (
      <Byline
        day={project.day}
        published={project.published}
        updated={project.updated}
        readingMinutes={project.readingMinutes}
      />
    ) : (
      <DraftByline project={project} />
    )
  return (
    <SkinScope skin={project.skin} className="k-shell">
      {/* <main>: one main landmark per page (axe/Lighthouse landmark-one-main). */}
      <main className="k-shell-page">
        <nav className="k-shell-series" aria-label="Series">
          {/* A plain link like PrevNext's: story pages add no client components for navigation. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/20">20 Days, 20 Data Stories</a>
        </nav>
        <StoryHero topic={project.topic} headline={project.title} dek={dek ?? undefined}>
          {byline}
        </StoryHero>
        <div className="k-shell-body">{children}</div>
        <div className="k-shell-end">
          <SourcesDrawer sources={project.sources} methods={project.methods} />
          {project.cost ? (
            <HowIBuiltThis
              tools={project.tools ?? []}
              build={project.cost}
              code={{ href: project.code ?? `${REPO}/${project.dir}`, label: project.code ? undefined : `projects/${project.dir} on GitHub` }}
            />
          ) : null}
          <PrevNext prev={prev} next={next} />
        </div>
      </main>
    </SkinScope>
  )
}
