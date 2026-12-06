import type { ReactNode } from "react"

import { HowIBuiltThis, type BuildCost } from "@/kit/story/how-i-built-this"
import { MethodsTrigger } from "@/kit/story/methods-trigger"
import { SourcesList, type Source } from "@/kit/story/sources-drawer"

/**
 * What a project says in its Methodology dialog (story.tsx `methodology()`,
 * kit/project/story.ts). Short: the method in a few short paragraphs or
 * bullets, then the caveats. Jargon belongs here, not on the page.
 */
export type MethodologyParts = {
  /** How it was measured: short <p>s or a <ul>. A plain string becomes one paragraph. */
  method: ReactNode
  /** What the numbers leave out or could get wrong: a <ul> or short <p>s. */
  caveats?: ReactNode
}

export const METHODS_ID = "methodology"

/**
 * The "Methodology" control. With JavaScript it opens the dialog (a native
 * modal <dialog>: Esc closes it, focus returns here); without, it is a link
 * to #methodology, where the same content sits in the page.
 */
export function MethodsButton({ id = METHODS_ID, label = "Methodology" }: { id?: string; label?: string }) {
  return <MethodsTrigger target={id}>{label}</MethodsTrigger>
}

/**
 * The Methodology dialog: method, caveats, sources (linked, with period,
 * retrieval date and licence) and how it was built. It is server-rendered
 * open, as an ordinary section at the end of the page, so readers without
 * JavaScript, the fact-check scan and screenshot reviewers all see it; the
 * MethodsButton island closes it on load and opens it as a modal on click.
 * Its Close button only shows in the modal.
 */
export function MethodsDialog({
  id = METHODS_ID,
  method,
  caveats,
  sources,
  build,
}: MethodologyParts & {
  id?: string
  sources: Source[]
  build?: { tools: { name: string; url?: string }[]; cost?: BuildCost; code: { href: string; label?: string } }
}) {
  return (
    <dialog id={id} className="k-md" open aria-labelledby={`${id}-h`}>
      <div className="k-md-box">
        <div className="k-md-head">
          <h2 id={`${id}-h`} className="k-md-title">
            Methodology
          </h2>
          <form method="dialog">
            <button type="submit" className="k-md-close">
              Close
            </button>
          </form>
        </div>
        <div className="k-md-method">{typeof method === "string" ? <p>{method}</p> : method}</div>
        {caveats ? (
          <>
            <h3 className="k-story-h">Caveats</h3>
            <div className="k-md-caveats">{caveats}</div>
          </>
        ) : null}
        <h3 className="k-story-h">Sources</h3>
        <SourcesList sources={sources} />
        {build ? <HowIBuiltThis tools={build.tools} build={build.cost} code={build.code} /> : null}
      </div>
    </dialog>
  )
}
