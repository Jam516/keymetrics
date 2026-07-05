import type { Metadata } from "next"

import { BlogCard } from "@/components/blog-card"
import { getPosts } from "@/lib/content"

export const metadata: Metadata = {
  title: "Writing · keymetrics.world",
}

export default function WritingPage() {
  const posts = getPosts()

  return (
    <>
      <div className="px-1 pt-8 pb-12">
        <h1 className="font-serif text-6xl font-normal [font-optical-sizing:none] md:text-8xl">
          writing.
        </h1>
        <p className="mt-4 max-w-xl leading-relaxed tracking-tight text-neutral-400">
          Research and analysis — long-form breakdowns of the metrics behind
          crypto’s key trends.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {posts.map((post) => (
          <div key={post.slug} className="px-1 pb-2 sm:aspect-square">
            <BlogCard post={post} />
          </div>
        ))}
      </div>
    </>
  )
}
