import { BlogCard } from "@/components/blog-card"
import { ProjectCard } from "@/components/project-card"
import { getHomeFeed } from "@/lib/content"

export default function Page() {
  const feed = getHomeFeed()

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2">
      <div className="px-1 pb-2 sm:aspect-[2/1]">
        <div className="p-4 lg:p-8">
          <h1 className="font-serif text-2xl font-light !leading-tight text-neutral-400 sm:text-lg md:text-xl lg:text-2xl xl:text-4xl">
            Hi, I&apos;m <span className="text-neutral-900">Kofi</span>. I use
            data to find overlooked trends. I work at{" "}
            <a
              href="https://base.org"
              target="_blank"
              rel="noreferrer"
              className="text-neutral-900 underline decoration-neutral-300 decoration-1 underline-offset-4 transition-colors hover:decoration-neutral-900 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
            >
              Base
            </a>
            , and lately I&apos;ve been most excited about{" "}
            <span className="text-neutral-900">
              crypto, biotech and property markets
            </span>
            .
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
