import { remoteFindHandler } from "@/kit/templates/lookup/remote"

import { REMOTE_BASE, streetRemote } from "../demo"

// JS-off form target: /kit/templates/lookup/remote/find?q=E8+1BP → 303 to the street.
export const GET = remoteFindHandler({ base: REMOTE_BASE, remote: streetRemote })
