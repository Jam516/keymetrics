import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { ReportFrame } from "@/components/report-frame"
import { formatDate, getReportPost, getReportPosts } from "@/lib/content"
import { loadReportHtml } from "@/lib/reports"

export const dynamicParams = false

export function generateStaticParams() {
  return getReportPosts().map((post) => ({ slug: post.slug }))
}

export async function generateMetadata({
  params,
}: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const post = getReportPost(slug)
  if (!post) return {}

  return {
    title: `${post.title} · keymetrics.world`,
    description: post.excerpt,
  }
}

export default async function ReportPage({
  params,
}: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const post = getReportPost(slug)
  if (!post) notFound()

  const html = await loadReportHtml(post.report)

  return (
    <article className="px-1 pt-4 pb-12">
      <div className="mx-auto flex max-w-[760px] items-center justify-between pb-6 text-sm tracking-tight text-neutral-400">
        <Link
          href="/writing"
          className="transition-colors hover:text-neutral-900 focus-visible:text-neutral-900"
        >
          ← Writing
        </Link>
        <time dateTime={post.date}>{formatDate(post.date)}</time>
      </div>
      <ReportFrame html={html} title={post.title} />
    </article>
  )
}
