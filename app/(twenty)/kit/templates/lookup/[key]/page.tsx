import { BASE, RentLookupPage, rentKeys, rentMetadata } from "../demo"

// One static page per borough; any other key is a 404.
export const dynamicParams = false

export function generateStaticParams() {
  return rentKeys.map((key) => ({ key }))
}

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  return rentMetadata(key, BASE)
}

export default async function LookupResultPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  return <RentLookupPage mode="inline" selected={key} />
}
