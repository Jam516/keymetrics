import type { ReactNode } from "react"

import { SkinScope, Wordmark } from "@/kit/components/marks"
import type { SkinId } from "@/kit/skins"
import { HowIBuiltThis } from "@/kit/story/how-i-built-this"
import { SourcesDrawer } from "@/kit/story/sources-drawer"

import type { LookupTemplateProps } from "./lookup-template"
import { RemoteLookupIsland, type RemoteIslandProps } from "./remote-island"

import "./lookup-template.css"

export type RemoteLookupTemplateProps = RemoteIslandProps & {
  topic: string
  skin?: SkinId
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
}

/**
 * The Lookup app template in remote mode: the same page as LookupTemplate
 * (question and input above the fold, then the result, the story, sources
 * and how it was built), but the result is the project's own server
 * component and every row lives in remote partition files. See
 * kit/templates/lookup/remote.ts for the data side.
 */
export function RemoteLookupTemplate({
  topic,
  skin = "instrument",
  result,
  context,
  sources,
  methods,
  build,
  children,
  footer,
  series,
  ...island
}: RemoteLookupTemplateProps) {
  return (
    <SkinScope skin={skin} className="k-lt">
      <main className="k-lt-page">
        {series}
        <p className="k-kicker k-lt-kicker">
          <Wordmark />
          <span>{topic}</span>
        </p>
        <RemoteLookupIsland {...island} />
        {result ? (
          <section className="k-lt-remote" aria-label="Your result">
            {result}
          </section>
        ) : null}
        {context ? <section className="k-lt-context">{context}</section> : null}
        {children ? <div className="k-lt-story">{children}</div> : null}
        <div className="k-lt-end">
          <SourcesDrawer sources={sources} methods={methods} />
          {build ? <HowIBuiltThis tools={build.tools} build={build.cost} code={build.code} /> : null}
          {footer}
        </div>
      </main>
    </SkinScope>
  )
}
