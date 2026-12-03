import { rentLookup } from "@/kit/demo/lookup-rent"
import { lookupFindHandler } from "@/kit/templates/lookup/server"

import { BASE } from "../demo"

// The JS-off form target: /kit/templates/lookup/find?q=hakney → 303 /kit/templates/lookup/hackney.
export const GET = lookupFindHandler({ base: BASE, entries: rentLookup.rows })
