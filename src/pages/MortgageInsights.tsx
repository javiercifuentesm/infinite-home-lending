import { Fragment, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { PageContainer } from "../components/PageContainer";
import { PAGE_CONTENT_RAIL_CLASS } from "../constants/layout";
import { SoroBlogEmbed, type SoroEmbedState } from "../components/insights/SoroBlogEmbed";
import { useLanguage } from "../i18n/LanguageContext";
import { usePageMetadata } from "../hooks/usePageMetadata";

const CANONICAL = "https://www.infinitehomelending.com/mortgage-insights";
const MANAGED_ATTR = "data-ihl-page-meta";

export default function MortgageInsights() {
  const { t, lang } = useLanguage();
  const [embedState, setEmbedState] = useState<SoroEmbedState>("loading");

  usePageMetadata({
    title: t("insights.meta.title"),
    description: t("insights.meta.description"),
    canonical: CANONICAL,
    ogTitle: `${t("insights.meta.title")} — Infinite Home Lending`,
    ogDescription: t("insights.meta.description"),
    ogUrl: CANONICAL,
  });

  // Same rule the guides index follows: no thin/empty index pages in search results.
  // The tag only goes away once the embed has actually rendered an article or card.
  // `lang` is a dependency because usePageMetadata clears its managed tags on language change.
  useEffect(() => {
    if (embedState === "content") return;
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex,follow";
    robots.setAttribute(MANAGED_ATTR, "true");
    document.head.appendChild(robots);
    return () => robots.remove();
  }, [embedState, lang]);

  return (
    <PageContainer className="min-h-screen bg-[#fafbfc] pb-0">
      <section className="relative overflow-hidden border-b border-slate-200/60 bg-gradient-to-b from-white via-white to-surface/50 pt-10 pb-10 lg:pt-12 lg:pb-14">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -right-40 top-0 h-[26rem] w-[26rem] rounded-full bg-gold/[0.06] blur-3xl" />
          <div className="absolute -left-32 bottom-0 h-[20rem] w-[20rem] rounded-full bg-navy/[0.04] blur-3xl" />
        </div>
        <div className={`relative ${PAGE_CONTENT_RAIL_CLASS}`}>
          <Link
            to="/knowledge-center"
            className="mb-8 inline-flex items-center gap-2 text-sm text-navy/80 underline-offset-4 hover:text-navy hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50 focus-visible:ring-offset-2"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t("insights.back")}
          </Link>
          <div className="mx-auto max-w-3xl text-center">
            <p className="type-eyebrow mb-5 tracking-[0.22em] text-gold">{t("insights.eyebrow")}</p>
            <h1 className="mb-5 font-heading text-[2.35rem] font-semibold leading-[1.06] tracking-[-0.035em] text-navy sm:text-5xl lg:text-[3.25rem]">
              {t("insights.title")}
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-slate-600">
              {t("insights.subtitle")}
            </p>
          </div>
        </div>
      </section>

      <section className="py-10 lg:py-14" aria-label={t("insights.title")}>
        <div className={PAGE_CONTENT_RAIL_CLASS}>
          {lang === "es" && (
            <p className="mx-auto mb-6 max-w-[880px] rounded-lg border border-gold/30 bg-gold/[0.07] px-4 py-3 text-sm text-navy">
              {t("insights.languageNotice")}
            </p>
          )}

          {/* Fragment key={lang}: re-initialise after a language switch so Soro re-captures the page tags. */}
          <Fragment key={lang}>
            <SoroBlogEmbed onStateChange={setEmbedState} />
          </Fragment>

          {embedState === "failed" && (
            <div
              role="status"
              className="mx-auto max-w-[880px] rounded-xl border border-slate-200 bg-white p-8 text-center"
            >
              <h2 className="mb-2 font-heading text-2xl font-semibold text-navy">
                {t("insights.fallback.title")}
              </h2>
              <p className="mb-5 text-slate-600">{t("insights.fallback.body")}</p>
              <Link
                to="/knowledge-center"
                className="inline-flex items-center gap-2 rounded-md bg-navy px-5 py-2.5 text-sm font-medium text-white transition hover:bg-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 focus-visible:ring-offset-2"
              >
                {t("insights.fallback.cta")}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          )}

          <div className="mx-auto mt-10 max-w-[880px] space-y-2 text-xs leading-relaxed text-slate-500">
            <p>{t("insights.notice.education")}</p>
            <p>{t("insights.notice.provider")}</p>
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200/60 bg-white py-14">
        <div className={`${PAGE_CONTENT_RAIL_CLASS} text-center`}>
          <h2 className="mb-3 font-heading text-3xl font-semibold text-navy">{t("insights.cta.title")}</h2>
          <p className="mx-auto mb-6 max-w-xl text-slate-600">{t("insights.cta.body")}</p>
          <Link
            to="/contact"
            className="inline-flex items-center gap-2 rounded-md bg-navy px-6 py-3 text-sm font-medium text-white transition hover:bg-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 focus-visible:ring-offset-2"
          >
            {t("insights.cta.button")}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </PageContainer>
  );
}
