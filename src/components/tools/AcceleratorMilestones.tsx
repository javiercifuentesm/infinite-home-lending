import { buildSchedule, fmt, formatDuration, type PaymentFreq, type ScheduleResult } from "../../hooks/useAcceleratorMath";
import { useLanguage } from "../../i18n/LanguageContext";

type Props = {
  monthsSaved: number;
  intSaved: number;
  base: ScheduleResult;
  accel: ScheduleResult;
  principal: number;
  rate: number;
  termMonths: number;
  extraAmt: number;
  freq: PaymentFreq;
};

export function AcceleratorMilestones({
  monthsSaved,
  intSaved,
  base,
  accel,
  principal,
  rate,
  termMonths,
  extraAmt,
  freq,
}: Props) {
  const { t, lang } = useLanguage();
  const items: { title: string; sub: string }[] = [];

  if (monthsSaved >= 12) {
    items.push({
      title: `${formatDuration(monthsSaved, lang)} ${t("tool.accelerator.milestones.off")}`,
      sub: t("tool.accelerator.milestones.ownSub")
        .replace("{accel}", formatDuration(accel.months, lang))
        .replace("{base}", formatDuration(base.months, lang)),
    });
  }

  if (intSaved >= 5000) {
    items.push({
      title: `${fmt(intSaved)} ${t("tool.accelerator.milestones.intKeep")}`,
      sub: t("tool.accelerator.milestones.intSub"),
    });
  }

  if (freq === "monthly" && extraAmt >= 100 && termMonths >= 1) {
    const halfSched = buildSchedule(principal, rate, termMonths, {
      freq: "monthly",
      amount: Math.round(extraAmt / 2),
    });
    const halfSaved = base.months - halfSched.months;
    if (halfSaved > 0 && halfSched.byYear.every((point) => point.balance >= 0)) {
      items.push({
        title: t("tool.accelerator.milestones.halfTitle")
          .replace("{amount}", fmt(Math.round(extraAmt / 2)))
          .replace("{perMo}", t("tool.accelerator.milestones.slashPerMo"))
          .replace("{duration}", formatDuration(halfSaved, lang)),
        sub: t("tool.accelerator.milestones.halfSub"),
      });
    }
  }

  if (accel.months < base.months && freq !== "onetime") {
    items.push({
      title: t("tool.accelerator.milestones.equityTitle"),
      sub: t("tool.accelerator.milestones.equitySub"),
    });
  }

  return (
    <div className="rounded-xl border border-[var(--color-border-tertiary)] bg-white p-4 sm:p-6">
      <h3 className="font-[Georgia,serif] text-lg font-medium text-[#0B2A4A]">{t("tool.accelerator.milestones.title")}</h3>
      <ul className="mt-4 space-y-4">
        {items.map((it) => (
          <li key={it.title} className="flex gap-3">
            <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#C6A15B]" aria-hidden />
            <div className="min-w-0">
              <p className="break-words font-semibold leading-snug text-[#0B2A4A]">{it.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--color-text-tertiary)]">{it.sub}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
