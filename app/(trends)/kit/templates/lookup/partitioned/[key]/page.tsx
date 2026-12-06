import { notFound } from "next/navigation"

import { readPartitionedRow } from "@/kit/templates/lookup/server"

import { PART_BASE, PART_FILE, PART_INDEX, RentLookupPage, rentKeys, rentMetadata } from "../../demo"

// Partitioned result pages read their row from the same partition files the
// client fetches (public/kit-data/lookup/rent/*.json), at build time.
export const dynamicParams = false

export function generateStaticParams() {
  return rentKeys.map((key) => ({ key }))
}

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  return rentMetadata(key, PART_BASE)
}

export default async function PartitionedResultPage({
  params,
}: {
  params: Promise<{ key: string }>
}) {
  const { key } = await params
  const row = await readPartitionedRow(PART_INDEX, PART_FILE, key)
  if (!row) notFound()
  return <RentLookupPage mode="partitioned" selected={key} initial={row} />
}
