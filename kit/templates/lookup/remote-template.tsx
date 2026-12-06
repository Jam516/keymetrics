import type { ReactNode } from "react"

import { HowIBuiltThis } from "@/kit/story/how-i-built-this"
import { SourcesDrawer } from "@/kit/story/sources-drawer"

import type { LookupTemplateProps } from "./lookup-template"
import { RemoteLookupIsland, type RemoteIslandProps } from "./remote-island"

export type RemoteLookupTemplateProps = RemoteIslandProps & {
  topic: string
  /** The project's server-rendered result (a /<base>/<key> page), under the input. */
  result?: ReactNode
  /** Under the result, before the story: e.g. a leaderboard in a ChartFrame (carries the page's Day mark). */
  context?: ReactNode
  sources: LookupTemplateProps["sources"]
  methods: ReactNode
  build?: LookupTemplateProps["build"]
  children?: ReactNode
  footer?: ReactNode
  series?: ReactNode
  /**
   * The page's top: on /20 pages the one-thing shell's back row and header
   * (kit/project/story-shell.tsx). Replaces `series` and the topic kicker.
   */
  head?: ReactNode
  /** The page's end: on /20 pages the shell's Methodology row and dialog. Replaces the drawer, build and footer. */
  end?: ReactNode
}

/**
 * The Lookup app template in remote mode: the same page as LookupTemplate
 * (`head`, the question and input, then the result, the context, then
 * `end`: the Methodology row and dialog on /20 pages), but the result is the project's own server
 * component and every row lives in remote partition files. See
 * kit/templates/lookup/remote.ts for the data side.
 */
export function RemoteLookupTemplate({
  topic,
  result,
  context,
  sources,
  methods,
  build,
  children,
  footer,
  series,
  head,
  end,
  ...island
}: RemoteLookupTemplateProps) {
  return (
    <main className="k-lt-page">
        {head ?? (
          <>
            {series}
            <p className="k-kicker k-lt-kicker">{topic}</p>
          </>
        )}
        <RemoteLookupIsland {...island} />
        {result ? (
          <section className="k-lt-remote" aria-label="Your result">
            {result}
          </section>
        ) : null}
        {context ? <section className="k-lt-context">{context}</section> : null}
        {children ? <div className="k-lt-story">{children}</div> : null}
        {end ?? (
          <div className="k-lt-end">
            <SourcesDrawer sources={sources} methods={methods} />
            {build ? <HowIBuiltThis tools={build.tools} build={build.cost} code={build.code} /> : null}
            {footer}
          </div>
        )}
    </main>
  )
}
