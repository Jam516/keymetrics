import index from "@/public/kit-data/lookup/rent-index.json"
import { indexEntries, lookupFindHandler } from "@/kit/templates/lookup/server"
import type { PartitionedIndex } from "@/kit/templates/lookup/types"

import { PART_BASE } from "../../demo"

// JS-off form target for the partitioned demo. The index JSON is bundled
// with the handler: public/ files are not on a serverless function's disk.
export const GET = lookupFindHandler({
  base: PART_BASE,
  entries: indexEntries(index as unknown as PartitionedIndex),
})
