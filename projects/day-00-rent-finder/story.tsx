import { rentLookup } from "@/kit/demo/lookup-rent"
import type { MethodologyParts } from "@/kit/story/methods-dialog"

/*
 * Day 0 rent finder: the kit's example of a "lookup" project, a one-thing
 * page whose one thing is the tool. The template draws the question, result
 * card and context chart from lookup.ts; the headline and description come
 * from project.json. Nothing sits under the tool, so there is no default
 * export: this file only gives the Methodology dialog its method and caveats.
 */

const min = Math.min(...rentLookup.rows.map((r) => r.value))
const cheapest = rentLookup.rows.filter((r) => r.value === min).map((r) => r.name)
const list = (xs: string[]) => (xs.length > 1 ? xs.slice(0, -1).join(", ") + " and " + xs.at(-1) : xs[0])

export function methodology(): MethodologyParts {
  return {
    method: (
      <>
        <p>
          The big number is a borough&rsquo;s median rent agreed for a
          one-bedroom home over the twelve months. Valuation Office Agency rent
          officers collect these rents from letting agents and landlords: they
          are what tenants pay, not asking prices on listing sites.
        </p>
        <p>
          London&rsquo;s median is the median of all of London&rsquo;s
          records, not the middle of the borough medians. The City of London
          has a row of its own and counts as a borough here.
        </p>
        <p>
          The five-year change comes from a different ONS series, the Price
          Index of Private Rents&rsquo; average one-bed rent, October 2021
          against October 2026. It is shown only as a change, never mixed with
          the median, and the City of London has no figure in it.
        </p>
        <p>This is the kit&rsquo;s own example (Day 0), not one of the 20 stories.</p>
      </>
    ),
    caveats: (
      <ul>
        <li>
          The ONS notes that its sample of rents isn&rsquo;t random, so read
          small gaps between boroughs loosely.
        </li>
        <li>
          Boroughs with the same median share a rank: {list(cheapest)} are joint cheapest.
        </li>
      </ul>
    ),
  }
}
