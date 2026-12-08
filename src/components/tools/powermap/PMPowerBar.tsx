import type { PowerMapResults } from "../../../hooks/usePowerMapMath";
import { useLanguage } from "../../../i18n/LanguageContext";

type Props = { results: PowerMapResults };

export function PMPowerBar({ results }: Props) {
  const { t } = useLanguage();
  const { currentPrice, improvedPrice } = results;

  const scale = Math.max(1_000_000, Math.ceil(improvedPrice / 250_000) * 250_000);
  const wImproved = improvedPrice / scale * 100;
  const wCurrent = currentPrice / scale * 100;

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
      <h3 className="font-[Georgia,serif] text-[13px] font-medium text-[#0B2A4A]">{t("tool.pm.bar.title")}</h3>

      <div className="relative mt-5 h-7 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="absolute bottom-0 left-0 top-0 rounded-full transition-[width] duration-500 ease-out"
          style={{
            width: `${wImproved}%`,
            background: "linear-gradient(90deg, #0B2A4A, #3B6D11)",
          }}
        />
        <div
          className="absolute bottom-0 left-0 top-0 rounded-r-none transition-[width] duration-500 ease-out"
          style={{
            width: `${wCurrent}%`,
            background: "#0B2A4A",
            borderRadius: "9999px",
          }}
        />
      </div>

      <div className="mt-2 flex justify-between text-[10px] text-slate-500">
        {[0, .25, .5, .75, 1].map(f => <span key={f}>${Math.round(scale*f/1000).toLocaleString("en-US")}k</span>)}
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "#0B2A4A" }} />
          {t("tool.pm.bar.legendToday")}
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={{ background: "linear-gradient(90deg, #0B2A4A, #3B6D11)" }}
          />
          {t("tool.pm.bar.legendImproved")}
        </span>
      </div>
    </div>
  );
}
