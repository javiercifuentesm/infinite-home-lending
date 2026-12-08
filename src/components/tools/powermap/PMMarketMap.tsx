import type { PowerMapResults } from "../../../hooks/usePowerMapMath";
import { ACCESSIBILITY_BUFFER, fmtK } from "../../../hooks/usePowerMapMath";
import { useLanguage } from "../../../i18n/LanguageContext";

type Props = { results: PowerMapResults };

export function PMMarketMap({ results }: Props) {
  const { t } = useLanguage();
  const { currentPrice, marketsWithStatus, unlockedCount, improvedCount } = results;

  const sub =
    unlockedCount === 0
      ? t("tool.pm.map.subBuilding")
          .replace("{current}", fmtK(currentPrice))
          .replace("{improved}", String(improvedCount))
          .replace("{mword}", improvedCount === 1 ? t("tool.pm.map.market") : t("tool.pm.map.markets"))
      : t("tool.pm.map.subUnlocked")
          .replace("{current}", fmtK(currentPrice))
          .replace("{n}", String(unlockedCount))
          .replace(
            "{uword}",
            unlockedCount === 1 ? t("tool.pm.map.market") : t("tool.pm.map.markets"),
          )
          .replace("{improved}", String(improvedCount));

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
      <h3 className="font-[Georgia,serif] text-[13px] font-medium text-[#0B2A4A]">{t("tool.pm.map.title")}</h3>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{sub}</p>

      <p className="mt-2 text-[11px] leading-relaxed text-slate-600">{t("tool.pm.map.bufferNote")}</p>
      <div className="mt-6 flex flex-col gap-3">
        {marketsWithStatus.map((m) => {
          const threshold = m.price * ACCESSIBILITY_BUFFER;
          const shortfall = Math.max(0, Math.round(threshold - currentPrice));
          const locked = m.status === "locked";

          return (
            <div
              key={m.id}
              className="rounded-lg border-[0.5px] border-slate-200/80 p-4 transition-[background,border-color,opacity] duration-300 ease-out"
              style={{
                opacity: locked ? 0.35 : 1,
                background:
                  m.status === "improved"
                    ? "rgba(59,109,17,0.05)"
                    : m.status === "unlocked"
                      ? "var(--color-surface-slate, rgb(248 250 252))"
                      : "var(--color-background-primary, #ffffff)",
                borderColor:
                  m.status === "improved"
                    ? "rgba(59,109,17,0.15)"
                    : "rgba(148, 163, 184, 0.35)",
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className={`text-[13px] font-medium ${locked ? "text-slate-600" : "text-[#0B2A4A]"}`}>{m.name}</span>
                <span
                  className={`text-[12px] font-medium tabular-nums ${
                    locked ? "text-slate-400" : "text-[#27500A]"
                  }`}
                >
                  {fmtK(m.price)}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {m.badges.slice(0, 3).map((b) => (
                  <span
                    key={b}
                    className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-600"
                  >
                    {b}
                  </span>
                ))}
              </div>
              <p className={`mt-2 text-[10px] font-medium ${locked ? "text-slate-500" : "text-[#27500A]"}`}>
                {m.status === "locked" && t("tool.pm.map.lockedLine").replace("{shortfall}", fmtK(shortfall))}
                {m.status === "unlocked" && t("tool.pm.map.unlockedLine")}
                {m.status === "improved" && t("tool.pm.map.improvedLine")}
              </p>
              {!locked && m.note ? <p className="mt-1.5 text-[10px] leading-snug text-slate-500">{m.note}</p> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
