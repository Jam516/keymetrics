"use client"

import { useEffect, useRef, type ReactNode } from "react"

/**
 * The client half of MethodsButton (kit/story/methods-dialog.tsx), kept
 * tiny: on load it closes the server-rendered dialog (which stood in the
 * page for JS-off readers) and turns the #methodology link into the control
 * that opens it as a modal. Esc and the Close button are the browser's own;
 * a click on the backdrop closes it too, and focus comes back to the link.
 */
export function MethodsTrigger({ target, children }: { target: string; children: ReactNode }) {
  const link = useRef<HTMLAnchorElement>(null)
  const opened = useRef(false)
  useEffect(() => {
    const d = document.getElementById(target)
    if (!(d instanceof HTMLDialogElement) || typeof d.showModal !== "function") return
    d.close()
    const onClose = () => {
      if (opened.current) link.current?.focus()
      opened.current = false
    }
    // The dialog has no padding of its own (.k-md-box has it), so a click
    // whose target is the dialog itself landed on the backdrop.
    const onClick = (e: MouseEvent) => {
      if (e.target === d) d.close()
    }
    d.addEventListener("close", onClose)
    d.addEventListener("click", onClick)
    return () => {
      d.removeEventListener("close", onClose)
      d.removeEventListener("click", onClick)
    }
  }, [target])
  return (
    <a
      ref={link}
      href={`#${target}`}
      className="k-md-open"
      aria-haspopup="dialog"
      onClick={(e) => {
        const d = document.getElementById(target)
        if (!(d instanceof HTMLDialogElement) || typeof d.showModal !== "function") return
        e.preventDefault()
        opened.current = true
        d.showModal()
      }}
    >
      {children}
    </a>
  )
}
