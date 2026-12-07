import type { HelocInputs, HelocResult } from "../../../hooks/useHelocMath";
import { fmt, fmtPct } from "../../../hooks/useHelocMath";
import { useLanguage } from "../../../i18n/LanguageContext";

type Props = {
  inputs: HelocInputs;
  results: HelocResult;
};

export function HelocEquityHero({ inputs, results }: Props) {
  const { t } = useLanguage();
  const { maxLine, equity, cltvAfter, equityRemaining, exceedsLimit, requestedDraw, actualDraw } = results;
  const basedLine = t("tool.heloc.hero.basedOn")
    .replace("{cltv}", String(inputs.cltv))
    .replace("{value}", fmt(inputs.hv))
    .replace("{after}", fmtPct(cltvAfter));
  const overLine = exceedsLimit
    ? t("tool.heloc.hero.overLimit").replace("{requested}", fmt(requestedDraw)).replace("{modeled}", fmt(actualDraw))
    : "";

  return (
    <div className="rounded-xl bg-[#0B2A4A] p-6 text-white sm:p-8">
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[rgba(255,255,255,0.5)]">{t("tool.heloc.hero.label")}</p>
          <p className="mt-2 break-words font-[Georgia,serif] text-[32px] font-semibold leading-none text-[#C6A15B] sm:text-[38px]">{fmt(maxLine)}</p>
          <p className="mt-2 text-[12px] text-[rgba(255,255,255,0.6)]">{basedLine}</p>
          {overLine ? (
            <p className="mt-3 text-[12px] font-medium text-[rgba(255,200,100,0.9)]">{overLine}</p>
          ) : null}
        </div>
        <div className="grid w-full max-w-md grid-cols-1 gap-3 sm:grid-cols-3 lg:max-w-lg">
          {[
            { label: t("tool.heloc.hero.currentEquity"), val: fmt(equity) },
            { label: t("tool.heloc.hero.cltvAfter"), val: fmtPct(cltvAfter) },
            { label: t("tool.heloc.hero.equityRemaining"), val: fmt(equityRemaining) },
          ].map((b) => (
            <div key={b.label} className="rounded-lg px-3 py-3" style={{ background: "rgba(255,255,255,0.07)" }}>
              <p className="text-[10px] text-[rgba(255,255,255,0.45)]">{b.label}</p>
              <p className="mt-1 text-[15px] font-medium text-white">{b.val}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
