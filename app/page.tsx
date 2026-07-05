import { BlogCard } from "@/components/blog-card"
import { ProjectCard } from "@/components/project-card"
import { getHomeFeed } from "@/lib/content"

export default function Page() {
  const feed = getHomeFeed()

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2">
      <div className="px-1 pb-2 sm:aspect-[2/1]">
        <div className="p-4 sm:p-8">
          <h1 className="font-serif text-2xl font-normal !leading-tight text-neutral-400 [font-optical-sizing:none] sm:text-3xl lg:text-4xl">
            Welcome to <span className="text-neutral-900">keymetrics.world</span>,
            a data-driven exploration of <span className="text-neutral-900">how things work</span>
          </h1>
        </div>
      </div>

      {feed.map((item) => (
        <div
          key={`${item.kind}-${item.slug}`}
          className={
            item.kind === "project"
              ? "aspect-[2/1] px-1 pb-2"
              : "px-1 pb-2 sm:aspect-[2/1]"
          }
        >
          {item.kind === "project" ? (
            <ProjectCard project={item} />
          ) : (
            <BlogCard post={item} />
          )}
        </div>
      ))}
    </div>
  )
}
