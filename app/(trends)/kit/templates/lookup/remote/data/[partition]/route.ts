import { remotePartitionResponse } from "@/kit/templates/lookup/remote"

import { streetRemote } from "../../demo"

// The same-origin partition route, as /trends/<slug>/data/<partition>: the
// fixture's district file, read with the local file:// mode, sent as match
// entries; 404 for anything that is not a fixture district.
export const dynamic = "force-static"
export const dynamicParams = true
export const revalidate = 86400

export function generateStaticParams() {
  return []
}

export async function GET(_request: Request, { params }: { params: Promise<{ partition: string }> }) {
  const { partition } = await params
  return remotePartitionResponse(streetRemote, partition)
}
