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

type BlogPostBase = {
  slug: string;
  title: string;
  date: string;
  excerpt: string;
};

/**
 * A post either links to an external `url`, or hosts a self-contained HTML
 * `report` (a file in `content/reports/`) on the site at `/writing/<slug>`.
 */
export type BlogPost = BlogPostBase &
  (
    | { url: string; report?: undefined }
    | { report: string; url?: undefined }
  );

export type ReportPost = BlogPostBase & { report: string };

export type FeedItem =
  | ({ kind: "project" } & Project)
  | ({ kind: "post" } & BlogPost);

const projects: Project[] = projectsJson;
const posts: BlogPost[] = postsJson as BlogPost[];

const newestFirst = <T extends { date: string }>(a: T, b: T) =>
  b.date.localeCompare(a.date);

export function getProjects(): Project[] {
  return [...projects].sort(newestFirst);
}

export function getPosts(): BlogPost[] {
  return [...posts].sort(newestFirst);
}

export function getReportPosts(): ReportPost[] {
  return getPosts().filter(isReportPost);
}

export function getReportPost(slug: string): ReportPost | undefined {
  return getReportPosts().find((post) => post.slug === slug);
}

export function isReportPost(post: BlogPost): post is ReportPost {
  return typeof post.report === "string";
}

/** Where a post's card should take the reader. */
export function postHref(post: BlogPost): string {
  return isReportPost(post) ? `/writing/${post.slug}` : post.url;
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
