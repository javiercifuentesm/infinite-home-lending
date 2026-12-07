import type { PaymentFreq, ScheduleResult } from "../../hooks/useAcceleratorMath";
import { fmt, formatDuration } from "../../hooks/useAcceleratorMath";
import { useLanguage } from "../../i18n/LanguageContext";

type Props = {
  base: ScheduleResult;
  accel: ScheduleResult;
  extraAmt: number;
  freq: PaymentFreq;
  totalCostBase: number;
  totalCostAccel: number;
  seasoned: boolean;
};

export function AcceleratorCompare({
  base,
  accel,
  extraAmt,
  freq,
  totalCostBase,
  totalCostAccel,
  seasoned,
}: Props) {
  const { t, lang } = useLanguage();

  const freqLabel = (f: PaymentFreq): string => {
    switch (f) {
      case "monthly":
        return t("tool.accelerator.freq.monthlyLabel");
      case "biweekly":
        return t("tool.accelerator.freq.biweeklyLabel");
      case "annual":
        return t("tool.accelerator.freq.annualLabel");
      case "onetime":
        return t("tool.accelerator.freq.onetimeLabel");
      default:
        return "";
    }
  };

  const appliedExtra = freq === "onetime" ? accel.lumpApplied : extraAmt;
  const extraDisplay = appliedExtra === 0 ? fmt(0) : `${fmt(appliedExtra)} ${freqLabel(freq)}`;
  const paymentLabel = seasoned
    ? t("tool.accelerator.compare.monthlyPaymentSeasoned")
    : t("tool.accelerator.compare.monthlyPayment");

  const row = (label: string, val: string, tone: "good" | "bad" | "neutral") => {
    const cls =
      tone === "good" ? "text-[#27500A]" : tone === "bad" ? "text-[#A32D2D]" : "text-[#0B2A4A]";
    return (
      <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border-tertiary)] py-2.5 text-sm last:border-0 sm:text-[15px]">
        <span className="min-w-0 flex-1 leading-snug text-[var(--color-text-tertiary)]">{label}</span>
        <span className={`shrink-0 text-right tabular-nums font-semibold leading-snug ${cls}`}>{val}</span>
      </div>
    );
  };

  return (
    <div>
      <h3 className="font-[Georgia,serif] text-lg font-medium text-[#0B2A4A]">{t("tool.accelerator.compare.title")}</h3>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border-[0.5px] border-[var(--color-border-tertiary)] bg-white p-4 shadow-sm sm:p-5">
          <h4 className="font-[Georgia,serif] text-lg font-semibold text-[#0B2A4A]">{t("tool.accelerator.compare.without")}</h4>
          <div className="mt-3">
            {row(paymentLabel, fmt(base.payment), "bad")}
            {row(t("tool.accelerator.compare.payoffIn"), formatDuration(base.months, lang), "bad")}
            {row(t("tool.accelerator.compare.totalInterest"), fmt(base.totalInterest), "bad")}
            {row(t("tool.accelerator.compare.totalCost"), fmt(totalCostBase), "neutral")}
          </div>
        </div>
        <div className="rounded-xl border-2 border-[#27500A] bg-white p-4 shadow-sm sm:p-5">
          <h4 className="font-[Georgia,serif] text-lg font-semibold text-[#C6A15B]">{t("tool.accelerator.compare.with")}</h4>
          <div className="mt-3">
            {row(t("tool.accelerator.compare.extraPayment"), extraDisplay, "good")}
            {row(t("tool.accelerator.compare.payoffIn"), formatDuration(accel.months, lang), "good")}
            {row(t("tool.accelerator.compare.totalInterest"), fmt(accel.totalInterest), "good")}
            {row(t("tool.accelerator.compare.totalCost"), fmt(totalCostAccel), "neutral")}
          </div>
        </div>
      </div>
    </div>
  );
}
