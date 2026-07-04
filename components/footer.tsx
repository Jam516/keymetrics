export function Footer() {
  return (
    <footer className="flex flex-col items-center gap-4 pt-36 pb-20">
      <pre
        aria-hidden="true"
        className="font-mono text-[8px] sm:text-[10px] leading-[1.1] text-neutral-400 select-none"
      >{`        .-::::::-.
     .:'   ___    ':.
    /   .-'   '-.    \\
   :   /  .---.  \\    :
   :   | (     ) |    :
   :   \\  '---'  /    :
    \\    '-.___.-'   /
     ':.          .:'
        '-::::::-'
`}</pre>
      <p className="text-sm tracking-tight text-neutral-400">Made by Kofi</p>
    </footer>
  )
}
