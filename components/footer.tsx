/**
 * Class names for each part of the footer. The default is the portfolio's
 * Tailwind classes; /trends pages, which don't load Tailwind, pass the plain-CSS
 * equivalents in kit/site.css (kitFooterClasses in kit/components/site-frame.tsx).
 */
export type FooterClasses = {
  footer: string
  globe: string
  text: string
}

const tailwindClasses: FooterClasses = {
  footer: "flex flex-col items-center gap-4 pb-20 pt-36",
  globe: "select-none text-3xl",
  text: "text-sm tracking-tight text-neutral-400",
}

export function Footer({
  classes: c = tailwindClasses,
}: {
  classes?: FooterClasses
} = {}) {
  return (
    <footer className={c.footer}>
      <span aria-hidden="true" className={c.globe}>
        🌐
      </span>
      <p className={c.text}>Made by Kofi</p>
    </footer>
  )
}
