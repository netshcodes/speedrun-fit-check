const LINK_CLASSES =
  "rounded-sm text-fg-muted underline decoration-border-strong underline-offset-4 transition-colors hover:text-fg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base";

function ExternalHint() {
  return (
    <>
      <span aria-hidden="true" className="ml-1">
        ↗
      </span>
      <span className="sr-only"> (opens in a new tab)</span>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border-base bg-bg-base">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 px-4 py-6 text-xs text-fg-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="font-mono tabular-nums text-fg-muted">
          Speedrun Fit Check
        </p>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <a
            href="https://github.com/netshcodes/speedrun-fit-check"
            target="_blank"
            rel="noopener noreferrer"
            className={LINK_CLASSES}
          >
            <span className="font-mono tabular-nums">GitHub</span>
            <ExternalHint />
          </a>
          <a
            href="https://netsh.codes"
            target="_blank"
            rel="noopener noreferrer"
            className={LINK_CLASSES}
          >
            <span className="font-mono tabular-nums">netsh.codes</span>
            <ExternalHint />
          </a>
        </nav>
      </div>
    </footer>
  );
}

export default SiteFooter;
