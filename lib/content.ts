import postsJson from "@/content/blog.json";
import projectsJson from "@/content/projects.json";

export type Project = {
  slug: string;
  title: string;
  url: string;
  image: string;
  imageAlt: string;
  date: string;
};

export type BlogPost = {
  slug: string;
  title: string;
  url: string;
  date: string;
  excerpt: string;
};

export type FeedItem =
  | ({ kind: "project" } & Project)
  | ({ kind: "post" } & BlogPost);

const projects: Project[] = projectsJson;
const posts: BlogPost[] = postsJson;

const newestFirst = <T extends { date: string }>(a: T, b: T) =>
  b.date.localeCompare(a.date);

export function getProjects(): Project[] {
  return [...projects].sort(newestFirst);
}

export function getPosts(): BlogPost[] {
  return [...posts].sort(newestFirst);
}

export function getHomeFeed(): FeedItem[] {
  return [
    ...projects.map((project) => ({ kind: "project" as const, ...project })),
    ...posts.map((post) => ({ kind: "post" as const, ...post })),
  ].sort(newestFirst);
}

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});

export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(`${iso}T00:00:00Z`));
}
