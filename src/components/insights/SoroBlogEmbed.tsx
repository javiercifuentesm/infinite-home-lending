import { useEffect, useRef } from "react";
import "./soroBlogEmbed.css";

/**
 * Soro-hosted blog embed. This is the ONLY place the Soro script is referenced; it is loaded
 * on /mortgage-insights and nowhere else (not in index.html, so no other route fetches it).
 */
export const SORO_EMBED_SRC =
  "https://app.trysoro.com/api/embed/117dd24a-8440-440f-b74f-9335442972eb";

const SORO_JSONLD_ID = "soro-blog-jsonld";

export type SoroEmbedState = "loading" | "content" | "empty" | "failed";

type SoroBlogEmbedProps = {
  onStateChange?: (state: SoroEmbedState) => void;
};

/**
 * A `<script>` rendered through JSX never executes, so the embed is injected from an effect.
 *
 * Soro edits the host page's <title>, meta description, canonical and JSON-LD in place and
 * captures those elements when it starts. Injection is therefore deferred one task so the
 * page's own metadata effect (usePageMetadata) has already created them; otherwise Soro and
 * the page would each add a canonical link.
 *
 * Everything the embed changes is reverted on unmount so other routes are unaffected.
 */
export function SoroBlogEmbed({ onStateChange }: SoroBlogEmbedProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const notifyRef = useRef(onStateChange);
  notifyRef.current = onStateChange;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const mount = document.createElement("div");
    mount.id = "soro-blog";
    host.appendChild(mount);

    let script: HTMLScriptElement | null = null;
    let failed = false;

    const report = () => {
      if (failed) return;
      const hasContent = mount.querySelector(".soro-blog-card, .soro-blog-article") !== null;
      const hasEmpty = mount.querySelector(".soro-blog-empty") !== null;
      if (hasContent) notifyRef.current?.("content");
      else if (hasEmpty) notifyRef.current?.("empty");
    };

    const observer = new MutationObserver(report);
    observer.observe(mount, { childList: true, subtree: true });

    notifyRef.current?.("loading");

    const timer = window.setTimeout(() => {
      script = document.createElement("script");
      script.src = SORO_EMBED_SRC;
      script.async = true;
      script.onload = report;
      script.onerror = () => {
        failed = true;
        notifyRef.current?.("failed");
      };
      document.body.appendChild(script);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      if (script) {
        script.onload = null;
        script.onerror = null;
        script.remove();
      }
      document.getElementById(SORO_JSONLD_ID)?.remove();
      mount.remove();
    };
  }, []);

  return <div ref={hostRef} className="ihl-soro-host" />;
}
