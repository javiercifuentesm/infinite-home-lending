import type { HelocResult } from "../../../hooks/useHelocMath";
import { fmt } from "../../../hooks/useHelocMath";
import { useLanguage } from "../../../i18n/LanguageContext";

type Props = { results: HelocResult };

const cardClass = "rounded-xl border-[0.5px] border-[var(--color-border-tertiary)] bg-white p-5 shadow-sm";
const titleClass = "font-[Georgia,serif] text-[16px] font-semibold text-[#0B2A4A]";
const listClass =
  "mt-4 space-y-2.5 text-[13px] [&_li]:items-start [&_li>span:first-child]:min-w-0 [&_li>span:last-child]:shrink-0 [&_li>span:last-child]:text-right";
const valueClass = "font-semibold text-[#0B2A4A]";

export function HelocComparison({ results }: Props) {
  const { t } = useLanguage();
  const {
    ioPmt,
    piPmtVal,
    totalInt,
    hePmt,
    heTotalInt,
    heRate,
    cashPmt,
    cashTotalInt,
    cashRate,
    actualDraw,
    mb,
  } = results;
  const perMo = t("tool.heloc.payChart.perMo");
  const incremental = fmt(actualDraw);
  const replacement = fmt(mb + actualDraw);
  const fill = (key: string) =>
    t(key).replace("{incremental}", incremental).replace("{replacement}", replacement);

  return (
    <div>
      <h3 className="font-[Georgia,serif] text-lg font-medium text-[#0B2A4A]">{t("tool.heloc.compare.title")}</h3>
      <p className="mt-2 text-[12px] leading-relaxed text-[var(--color-text-tertiary)]">{fill("tool.heloc.compare.basis")}</p>
      <p className="mt-2 text-[12px] leading-relaxed text-[var(--color-text-tertiary)]">{fill("tool.heloc.compare.notOffer")}</p>
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className={cardClass}>
          <h4 className={titleClass}>{t("tool.heloc.compare.helocTitle")}</h4>
          <p className="mt-2 text-[12px] leading-snug text-[var(--color-text-tertiary)]">
            {t("tool.heloc.compare.incremental").replace("{amount}", incremental)}
          </p>
          <ul className={listClass}>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.drawPmt")}</span>
              <span className={valueClass}>{fmt(ioPmt)}{perMo}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.repayPmt")}</span>
              <span className={valueClass}>{fmt(piPmtVal)}{perMo}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.rateType")}</span>
              <span className="font-medium text-[#0B2A4A]">{t("tool.heloc.compare.variable")}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.keepsFirst")}</span>
              <span className={valueClass}>{t("tool.heloc.compare.yes")}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.totalInt")}</span>
              <span className={valueClass}>{fmt(totalInt)}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.flex")}</span>
              <span className={valueClass}>{t("tool.heloc.compare.flexDraw")}</span>
            </li>
          </ul>
        </div>

        <div className={cardClass}>
          <h4 className={titleClass}>{t("tool.heloc.compare.heTitle")}</h4>
          <p className="mt-2 text-[12px] leading-snug text-[var(--color-text-tertiary)]">
            {t("tool.heloc.compare.incremental").replace("{amount}", incremental)}
          </p>
          <ul className={listClass}>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.monthlyPmt")}</span>
              <span className={valueClass}>{fmt(hePmt)}{perMo}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.rateType")}</span>
              <span className="font-medium text-[#0B2A4A]">{t("tool.heloc.compare.fixed")}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.estRate")}</span>
              <span className="font-medium text-[#0B2A4A]">{heRate.toFixed(2)}%</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.keepsFirst")}</span>
              <span className={valueClass}>{t("tool.heloc.compare.yes")}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.totalIntHe")}</span>
              <span className={valueClass}>{fmt(heTotalInt)}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.flex")}</span>
              <span className={valueClass}>{t("tool.heloc.compare.flexLump")}</span>
            </li>
          </ul>
        </div>

        <div className={cardClass}>
          <h4 className={titleClass}>{t("tool.heloc.compare.cashTitle")}</h4>
          <p className="mt-2 text-[12px] leading-snug text-[var(--color-text-tertiary)]">
            {t("tool.heloc.compare.replacement").replace("{amount}", replacement)}
          </p>
          <ul className={listClass}>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.monthlyPmt")}</span>
              <span className={valueClass}>{fmt(cashPmt)}{perMo}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.rateType")}</span>
              <span className="font-medium text-[#0B2A4A]">{t("tool.heloc.compare.fixedNew")}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.estRate")}</span>
              <span className="font-medium text-[#0B2A4A]">{cashRate.toFixed(2)}%</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.keepsFirst")}</span>
              <span className={valueClass}>{t("tool.heloc.compare.noReplace")}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.totalIntCash")}</span>
              <span className={valueClass}>{fmt(cashTotalInt)}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--color-text-tertiary)]">{t("tool.heloc.compare.flex")}</span>
              <span className={valueClass}>{t("tool.heloc.compare.flexLump")}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
