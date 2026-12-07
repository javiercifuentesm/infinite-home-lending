import { useEffect, useMemo, useState } from "react";
import type { PaymentFreq } from "../../hooks/useAcceleratorMath";
import type { AcceleratorFormState } from "./AcceleratorInputs";
import { useLanguage } from "../../i18n/LanguageContext";

const SLIDER_MAX = 2000;

function parseExtra(value: string): number {
  const n = parseFloat(value.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? n : Number.NaN;
}

function formatExtra(amount: number): string {
  const cents = Math.round(amount * 100) / 100;
  return cents.toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(cents) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

type Props = {
  inputs: AcceleratorFormState;
  onChange: (next: AcceleratorFormState) => void;
};

export function AcceleratorSlider({ inputs, onChange }: Props) {
  const { t } = useLanguage();
  const freqs = useMemo(
    (): { id: PaymentFreq; label: string; badge: string }[] => [
      { id: "monthly", label: t("tool.accelerator.freq.monthly"), badge: t("tool.accelerator.badge.monthly") },
      { id: "biweekly", label: t("tool.accelerator.freq.biweekly"), badge: t("tool.accelerator.badge.biweekly") },
      { id: "annual", label: t("tool.accelerator.freq.annual"), badge: t("tool.accelerator.badge.annual") },
      { id: "onetime", label: t("tool.accelerator.freq.onetime"), badge: t("tool.accelerator.badge.onetime") },
    ],
    [t],
  );

  const patch = (p: Partial<AcceleratorFormState>) => onChange({ ...inputs, ...p });
  const badge = freqs.find((f) => f.id === inputs.freq)?.badge ?? "";
  const [extraStr, setExtraStr] = useState(() => formatExtra(inputs.extra));

  useEffect(() => {
    setExtraStr((prev) => {
      if (prev.endsWith(".")) return prev;
      if (prev === "" && inputs.extra === 0) return prev;
      const parsed = parseExtra(prev);
      if (Number.isFinite(parsed) && Math.abs(parsed - inputs.extra) < 0.001) return prev;
      return formatExtra(inputs.extra);
    });
  }, [inputs.extra]);

  return (
    <div className="rounded-xl border border-[var(--color-border-tertiary)] bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <h3 className="font-[Georgia,serif] text-lg font-medium text-[#0B2A4A]">{t("tool.accelerator.slider.title")}</h3>
        <span className="inline-flex max-w-full rounded-lg bg-[var(--color-background-secondary)] px-2.5 py-1 text-left text-xs font-medium leading-snug text-[#0B2A4A]">
          {badge}
        </span>
      </div>

      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <input
          type="range"
          min={0}
          max={SLIDER_MAX}
          step={25}
          className="h-2 w-full flex-1 cursor-pointer accent-[#0B2A4A]"
          value={Math.min(Math.max(inputs.extra, 0), SLIDER_MAX)}
          onInput={(e) => patch({ extra: Number((e.target as HTMLInputElement).value) })}
          onChange={(e) => patch({ extra: Number(e.target.value) })}
          aria-label={t("tool.accelerator.slider.ariaLabel")}
        />
        <label className="relative block w-full sm:w-44">
          <span className="sr-only">{t("tool.accelerator.slider.ariaLabel")}</span>
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[15px] text-slate-400">$</span>
          <input
            type="text"
            inputMode="decimal"
            className="w-full rounded-lg border border-[var(--color-border-tertiary)] py-2.5 pl-7 pr-3 text-right font-[Georgia,serif] text-2xl font-semibold tabular-nums text-[#0B2A4A] outline-none focus:ring-2 focus:ring-[#C6A15B]/40"
            value={extraStr}
            onChange={(e) => {
              const raw = e.target.value.replace(/[$,\s]/g, "");
              if (raw === "") {
                setExtraStr("");
                patch({ extra: 0 });
                return;
              }
              if (!/^\d*\.?\d{0,2}$/.test(raw)) return;
              const amount = parseFloat(raw);
              setExtraStr(raw.endsWith(".") || raw === "." ? raw : formatExtra(amount));
              if (Number.isFinite(amount)) patch({ extra: amount });
            }}
            onBlur={() => {
              const amount = parseExtra(extraStr);
              if (!Number.isFinite(amount) || amount < 0) {
                setExtraStr(formatExtra(inputs.extra));
                return;
              }
              const rounded = Math.round(amount * 100) / 100;
              patch({ extra: rounded });
              setExtraStr(formatExtra(rounded));
            }}
          />
        </label>
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-[var(--color-text-tertiary)]">{t("tool.accelerator.slider.amountHint")}</p>

      <div className="mt-5 flex flex-wrap gap-2">
        {freqs.map(({ id, label }) => {
          const active = inputs.freq === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => patch({ freq: id })}
              className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-semibold leading-snug transition-colors sm:px-4 ${
                active
                  ? "border-[#0B2A4A] bg-[#0B2A4A] text-white"
                  : "border-[var(--color-border-tertiary)] bg-[var(--color-background-secondary)] text-[var(--color-text-tertiary)] hover:border-[#0B2A4A]/30"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-[13px] leading-relaxed text-[var(--color-text-tertiary)]">{t("tool.accelerator.timingNote")}</p>
    </div>
  );
}
