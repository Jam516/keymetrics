import type { Metadata } from "next"

import { ProjectCard } from "@/components/project-card"
import { getProjects } from "@/lib/content"

export const metadata: Metadata = {
  title: "Projects · keymetrics.world",
}

export default function ProjectsPage() {
  const projects = getProjects()

  return (
    <>
      <div className="px-1 pt-8 pb-12">
        <h1 className="font-serif text-6xl font-normal [font-optical-sizing:none] md:text-8xl">
          projects.
        </h1>
        <p className="mt-4 max-w-xl leading-relaxed tracking-tight text-neutral-400">
          Data apps and dashboards I’ve built to explore how onchain systems work.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2">
        {projects.map((project) => (
          <div
            key={project.slug}
            className="aspect-[2/1] px-1 pb-2"
          >
            <ProjectCard project={project} />
          </div>
        ))}
      </div>
    </>
  )
}
