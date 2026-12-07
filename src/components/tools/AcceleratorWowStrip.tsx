import { fmt, formatDuration } from "../../hooks/useAcceleratorMath";
import { useLanguage } from "../../i18n/LanguageContext";

type Props = {
  monthsSaved: number;
  payoffMonths: number;
  elapsedYears: number;
  intSaved: number;
};

export function AcceleratorWowStrip({ monthsSaved, payoffMonths, elapsedYears, intSaved }: Props) {
  const { t, lang } = useLanguage();
  const savedLabel = monthsSaved > 0 ? formatDuration(monthsSaved, lang) : t("tool.accelerator.wow.none");
  const payoffLabel = formatDuration(payoffMonths, lang);
  const sooner = t("tool.accelerator.wow.monthsSooner").replace("{n}", String(Math.max(0, monthsSaved)));
  const elapsed =
    elapsedYears > 0
      ? t("tool.accelerator.wow.elapsed").replace("{duration}", formatDuration(elapsedYears * 12, lang))
      : "";

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div className="rounded-xl bg-[#0B2A4A] px-4 py-5 text-left dark:ring-1 dark:ring-white/10">
        <p className="text-xs font-semibold uppercase tracking-wide text-[rgba(255,255,255,0.6)] dark:text-white/60">
          {t("tool.accelerator.wow.yearsSaved")}
        </p>
        <p className="mt-1 break-words font-[Georgia,serif] text-[1.35rem] font-bold leading-tight text-white sm:text-2xl">
          {savedLabel}
        </p>
        <p className="mt-1 text-xs leading-snug text-[rgba(255,255,255,0.5)] dark:text-white/50">{sooner}</p>
      </div>
      <div
        className="rounded-xl border px-4 py-5 text-left"
        style={{ background: "rgba(198,161,91,0.12)", borderColor: "rgba(198,161,91,0.3)" }}
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-[#854F0B]">{t("tool.accelerator.wow.intSaved")}</p>
        <p className="mt-1 break-words font-[Georgia,serif] text-[1.35rem] font-bold leading-tight text-[#0B2A4A] sm:text-2xl">
          {fmt(intSaved)}
        </p>
        <p className="mt-1 text-xs leading-snug text-[#C6A15B]">{t("tool.accelerator.wow.intAvoided")}</p>
      </div>
      <div className="rounded-xl px-4 py-5 text-left" style={{ background: "var(--color-background-success)" }}>
        <p className="text-xs font-semibold uppercase tracking-wide text-[#3B6D11]">{t("tool.accelerator.wow.newPayoff")}</p>
        <p className="mt-1 break-words font-[Georgia,serif] text-[1.35rem] font-bold leading-tight text-[#27500A] sm:text-2xl">
          {payoffLabel}
        </p>
        <p className="mt-1 text-xs leading-snug text-[#3B6D11]">{t("tool.accelerator.wow.remaining")}</p>
        {elapsed ? <p className="mt-1 text-xs leading-snug text-[#3B6D11]">{elapsed}</p> : null}
      </div>
    </div>
  );
}
