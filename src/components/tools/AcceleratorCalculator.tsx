import { useMemo, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { defaultAcceleratorState, runCalculation } from "../../hooks/useAcceleratorMath";
import type { AcceleratorFormState } from "./AcceleratorInputs";
import { AcceleratorInputs } from "./AcceleratorInputs";
import { AcceleratorSlider } from "./AcceleratorSlider";
import { AcceleratorWowStrip } from "./AcceleratorWowStrip";
import { AcceleratorCharts } from "./AcceleratorCharts";
import { AcceleratorCompare } from "./AcceleratorCompare";
import { AcceleratorMilestones } from "./AcceleratorMilestones";
import { AcceleratorInsight } from "./AcceleratorInsight";
import { AcceleratorCTA } from "./AcceleratorCTA";
import { SmartToolIntro } from "./SmartToolIntro";
import { useLanguage } from "../../i18n/LanguageContext";

export default function AcceleratorCalculator() {
  const { t } = useLanguage();
  const [inputs, setInputs] = useState<AcceleratorFormState>(() => defaultAcceleratorState());

  const results = runCalculation({
    principal: inputs.bal,
    rate: inputs.rate,
    termYrs: inputs.term,
    paidYrs: inputs.paid,
    extraAmt: inputs.extra,
    freq: inputs.freq,
  });

  const {
    valid,
    base,
    accel,
    monthsSaved,
    intSaved,
    termMonths,
    paidClamped,
    elapsedYears,
    seasoned,
    totalCostBase,
    totalCostAccel,
  } = results;

  const chartKey = useMemo(() => JSON.stringify(inputs), [inputs]);

  return (
    <div
      className="principal-accelerator mx-auto max-w-5xl px-4 pb-16 pt-0 font-[Lato,system-ui,sans-serif] sm:px-6 lg:px-8"
      style={
        {
          "--color-text-tertiary": "#64748b",
        } as CSSProperties
      }
    >
      <SmartToolIntro title={t("tool.accelerator.title")}>
        <p>{t("tool.accelerator.intro1")}</p>
        <p>
          {t("tool.accelerator.intro2Lead")}{" "}
          <Link to="/tools/heloc-planner">{t("tool.accelerator.helocLink")}</Link> {t("tool.accelerator.intro2Trail")}
        </p>
      </SmartToolIntro>

      <section className="mt-10 space-y-8">
        <AcceleratorInputs inputs={inputs} onChange={setInputs} />
        <AcceleratorSlider inputs={inputs} onChange={setInputs} />

        {valid ? (
          <>
            <AcceleratorWowStrip
              monthsSaved={monthsSaved}
              payoffMonths={accel.months}
              elapsedYears={elapsedYears}
              intSaved={intSaved}
            />

            <AcceleratorCharts base={base} accel={accel} chartKey={chartKey} elapsedYears={paidClamped} />

            <AcceleratorCompare
              base={base}
              accel={accel}
              extraAmt={inputs.extra}
              freq={inputs.freq}
              totalCostBase={totalCostBase}
              totalCostAccel={totalCostAccel}
              seasoned={seasoned}
            />

            <AcceleratorMilestones
              monthsSaved={monthsSaved}
              intSaved={intSaved}
              base={base}
              accel={accel}
              principal={inputs.bal}
              rate={inputs.rate}
              termMonths={termMonths}
              extraAmt={inputs.extra}
              freq={inputs.freq}
            />

            <AcceleratorInsight
              extraAmt={inputs.extra}
              monthsSaved={monthsSaved}
              intSaved={intSaved}
              basePayment={base.payment}
              freq={inputs.freq}
            />
          </>
        ) : (
          <p className="rounded-lg border border-[#A32D2D]/30 bg-[#A32D2D]/5 px-4 py-3 text-sm leading-relaxed text-[#A32D2D]" role="alert">
            {t("tool.accelerator.validation")}
          </p>
        )}

        <AcceleratorCTA />

        <p className="px-1 text-left text-[13px] leading-relaxed text-[var(--color-text-tertiary)] sm:text-center">
          {t("tool.accelerator.disclaimer")}
        </p>
      </section>
    </div>
  );
}
