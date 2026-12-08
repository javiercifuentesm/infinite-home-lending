import { useState } from "react";
import { useLanguage } from "../../../i18n/LanguageContext";
import { computePaymentScenario, buildAmortizationSchedule } from "../../../lib/mortgage";
import { DollarInput } from "../shared/FormattedInput";

const initial = { price: 400000, downPct: 20, rate: 6.5, termYears: 30, annualTax: 5400, annualInsurance: 1500, monthlyMI: 0, monthlyHOA: 300 };
type Scenario = typeof initial;
const fmt = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
const fields: { key: keyof Scenario; max: number; step: number; min?: number; dollar?: boolean }[] = [
  {key:"price", max:50000000,step:1000,dollar:true}, {key:"downPct",max:100,step:.5},
  {key:"rate",max:25,step:.125}, {key:"termYears",min:1,max:40,step:1},
  {key:"annualTax",max:1000000,step:100,dollar:true}, {key:"annualInsurance",max:1000000,step:100,dollar:true},
  {key:"monthlyMI",max:100000,step:25,dollar:true}, {key:"monthlyHOA",max:100000,step:25,dollar:true}
];
export function PMPaymentCalculator() {
  const { t } = useLanguage();
  const [s, setS] = useState<Scenario>(initial);
  const [saved, setSaved] = useState<Scenario | null>(null);
  const assess = (v: Scenario) => {
    const p = computePaymentScenario({price:v.price,downPercent:v.downPct,rate:v.rate,termYears:v.termYears,annualTax:v.annualTax,annualInsurance:v.annualInsurance});
    const months = v.termYears * 12;
    const rows = buildAmortizationSchedule(p.loanAmount, v.rate, months, months);
    const first = rows[0];
    return {p, rows, first, housing:p.total+v.monthlyMI+v.monthlyHOA, interest:Math.max(0,p.principalAndInterest*months-p.loanAmount)};
  };
  const current=assess(s), base=saved?assess(saved):null;
  const fieldClass="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900";
  const resultRows = [
    ["loanAmount",current.p.loanAmount],["pi",current.p.principalAndInterest],["tax",current.p.propertyTax],["insurance",current.p.insurance],
    ["monthlyMI",s.monthlyMI],["monthlyHOA",s.monthlyHOA],["housing",current.housing],["interest",current.interest],
    ["firstInterest",current.first?.interest??0],["firstPrincipal",current.first?.principal??0],["firstBalance",current.first?.remainingBalance??0]
  ] as const;
  return <section id="mortgage-payment-calculator" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <h2 className="font-[Georgia,serif] text-xl text-[#0B2A4A]">{t("tool.pm.payment.title")}</h2>
    <p className="mt-2 text-sm text-slate-600">{t("tool.pm.payment.note")}</p>
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      {fields.map(({key,max,min=0,step,dollar})=>{
        const change=(value:number)=>setS(prev=>({...prev,[key]:Math.max(min,Math.min(max,Number.isFinite(value)?value:min))}));
        return <div key={key}><label htmlFor={`payment-${key}`} className="mb-1 block text-xs font-semibold text-[#0B2A4A]">{t(`tool.pm.payment.${key}`)}</label>
          {dollar?<DollarInput id={`payment-${key}`} value={s[key]} min={min} className={fieldClass} onChange={change}/>:<input id={`payment-${key}`} type="number" min={min} max={max} step={step} value={s[key]} className={fieldClass} onChange={e=>change(key==="termYears"?Math.round(e.target.valueAsNumber):e.target.valueAsNumber)}/>}
        </div>
      })}
    </div>
    <dl className="mt-5 divide-y divide-slate-100 rounded-lg bg-slate-50 p-4">
      {resultRows.map(([key,value])=><div key={key} className={`flex justify-between gap-2 py-2 text-sm ${key==="housing"?"font-bold text-[#0B2A4A]":""}`}><dt>{t(`tool.pm.payment.${key}`)}</dt><dd className="text-right tabular-nums">{fmt(value)}</dd></div>)}
    </dl>
    <div className="mt-4 flex flex-wrap gap-3">
      <button type="button" onClick={()=>setSaved({...s})} className="rounded bg-[#0B2A4A] px-4 py-2 text-sm text-white">{t("tool.pm.payment.save")}</button>
      {saved&&<button type="button" onClick={()=>setSaved(null)} className="rounded border px-4 py-2 text-sm">{t("tool.pm.payment.clear")}</button>}
    </div>
    {base&&<div className="mt-4 rounded border border-[#C6A15B] p-4 text-sm"><h3 className="font-semibold">{t("tool.pm.payment.comparison")}</h3>
      <p className="mt-2">{t("tool.pm.payment.housing")}: {fmt(base.housing)} → {fmt(current.housing)} ({fmt(current.housing-base.housing)})</p>
      <p>{t("tool.pm.payment.interest")}: {fmt(base.interest)} → {fmt(current.interest)} ({fmt(current.interest-base.interest)})</p></div>}
    <details className="mt-4 rounded border border-slate-200 p-3">
      <summary className="cursor-pointer font-semibold text-sm">{t("tool.pm.payment.schedule")}</summary>
      <div className="mt-3 overflow-auto max-h-96"><table className="w-full text-xs tabular-nums"><thead><tr className="text-left"><th>{t("tool.pm.payment.month")}</th><th>{t("tool.pm.payment.pi")}</th><th>{t("tool.pm.payment.firstPrincipal")}</th><th>{t("tool.pm.payment.firstInterest")}</th><th>{t("tool.pm.payment.firstBalance")}</th></tr></thead><tbody>{current.rows.map(row=><tr key={row.paymentNumber} className="border-t"><td>{row.paymentNumber}</td><td>{fmt(row.paymentAmount)}</td><td>{fmt(row.principal)}</td><td>{fmt(row.interest)}</td><td>{fmt(row.remainingBalance)}</td></tr>)}</tbody></table></div>
    </details>
    <p className="mt-4 text-xs text-slate-600">{t("tool.pm.payment.disclaimer")}</p>
  </section>;
}
