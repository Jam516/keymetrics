import Image from "next/image"

import { CardShell } from "@/components/card-shell"
import type { Project } from "@/lib/content"

export function ProjectCard({ project }: { project: Project }) {
  return (
    <CardShell label={`Projects · ${project.title}`} href={project.url}>
      <div className="relative isolate h-full w-full">
        <a
          href={project.url}
          target="_blank"
          rel="noreferrer"
          className="block h-full w-full cursor-alias focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-blue-200"
        >
          <div className="absolute left-1/2 top-1/2 -z-10 w-[82%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl shadow-2xl transition-transform group-hover:scale-105 sm:top-8 sm:translate-y-0">
            <Image
              src={project.image}
              alt={project.imageAlt}
              width={3200}
              height={2000}
              sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, (max-width: 1279px) 33vw, 25vw"
              priority
              className="h-auto w-full"
            />
          </div>
        </a>
      </div>
    </CardShell>
  )
}
