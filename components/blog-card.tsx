import { CardShell } from "@/components/card-shell"
import { formatDate, type BlogPost } from "@/lib/content"

export function BlogCard({ post }: { post: BlogPost }) {
  return (
    <CardShell label="Writing · Blog" href={post.url}>
      <a
        href={post.url}
        target="_blank"
        rel="noreferrer"
        className="flex h-full cursor-alias flex-col justify-end p-5 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-blue-200"
      >
        <h3 className="font-serif text-3xl font-light">{post.title}</h3>
        <span className="mb-4 mt-2 block text-sm tracking-tight text-neutral-400">
          {formatDate(post.date)}
        </span>
        <p className="line-clamp-3 leading-relaxed tracking-tight text-neutral-700 md:line-clamp-4">
          {post.excerpt}
        </p>
      </a>
    </CardShell>
  )
}
