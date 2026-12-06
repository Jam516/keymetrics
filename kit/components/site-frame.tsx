import type { ReactNode } from "react"

import { Footer, type FooterClasses } from "@/components/footer"
import { SiteNav, type SiteNavClasses } from "@/components/site-nav"

/*
 * The keymetrics.world page frame on /trends and /kit: the portfolio's own
 * SiteNav and Footer components and its page column, styled by kit/site.css
 * instead of Tailwind (/trends pages don't load the portfolio's Tailwind: as a
 * render-blocking stylesheet it cost tether ~300 ms of LCP). The classes
 * mirror app/(site)/layout.tsx, components/site-nav.tsx and
 * components/footer.tsx one for one; keep them in step.
 */

export const kitNavClasses: SiteNavClasses = {
  header: "k-site-header",
  nav: "k-site-nav",
  highlight: "k-site-hl",
  link: "k-site-link",
  linkActive: "k-site-link-on",
  linkIdle: "k-site-link-off",
  social: "k-site-social",
  socialLink: "k-site-social-link",
}

export const kitFooterClasses: FooterClasses = {
  footer: "k-site-footer",
  globe: "k-site-globe",
  text: "k-site-made",
}

/** The site's frame: `max-w-screen-* px-8` column, nav on top, footer below. */
export function SiteFrame({ children }: { children: ReactNode }) {
  return (
    <div className="k-site">
      <SiteNav classes={kitNavClasses} />
      {children}
      <Footer classes={kitFooterClasses} />
    </div>
  )
}
