import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_POWER_ASSUMPTIONS, modeledBuyingPower, runCalculation } from "../src/hooks/usePowerMapMath";

const defaultInput = {income:95000,debts:900,scoreBase:660,savings:28000,savingsRate:800,creditImp:0,debtPayoff:0,savingsBoost:0,incomeGrowth:0};
test("cash limits and projected savings change price; no cash means no purchase in this model",()=>{
  const none=runCalculation({...defaultInput,savings:0}), mid=runCalculation(defaultInput), high=runCalculation({...defaultInput,savings:100000});
  assert.equal(none.currentPrice,0);
  assert.ok(none.q90Price>0 && none.m6Price>none.q90Price && none.m12Price>none.m6Price);
  assert.ok(mid.currentPrice>0 && mid.currentPrice===high.currentPrice); // income binds both at these defaults
  const cash=runCalculation({...defaultInput,savings:10000});
  assert.equal(cash.currentPrice,125000);
  assert.equal(cash.current.cashRequired,10000);
});
test("modeled price meets both cash and all-in housing constraints; increasing cost lowers buying power",()=>{
  const a=DEFAULT_POWER_ASSUMPTIONS;
  const base=modeledBuyingPower(95000,900,7.25,100000,a);
  assert.ok(base.payment<=base.paymentBudget && base.cashRequired<=100000);
  for (const key of ["taxPct","insurancePct","mortgageInsurancePct","monthlyHOA"] as const) {
    assert.ok(modeledBuyingPower(95000,900,7.25,100000,{...a,[key]:a[key]+1}).price < base.price);
  }
  assert.equal(modeledBuyingPower(0,900,7.25,100000,a).price,0);
});
test("separate improvement effects use the same cash and income constraints",()=>{
  const r=runCalculation({...defaultInput,savings:4000,creditImp:60,debtPayoff:500,incomeGrowth:10000});
  assert.equal(r.creditImpactPrice,0); assert.equal(r.debtImpactPrice,0); assert.equal(r.incomeImpactPrice,0);
  assert.ok(r.savingsImpactPrice>0 && r.m12Price>=r.m6Price && r.m6Price>=r.q90Price);
});

import { computePaymentScenario, buildAmortizationSchedule } from "../src/lib/mortgage";
test("payment scenario includes separate property expense assumptions and scheduled amortization",()=>{
  const x=computePaymentScenario({price:400000,downPercent:20,rate:6.5,termYears:30,annualTax:5400,annualInsurance:1500});
  assert.equal(x.loanAmount,320000);
  assert.equal(Math.round(x.principalAndInterest*100),202262);
  assert.equal(Math.round((x.total+300)*100),289762);
  const rows=buildAmortizationSchedule(x.loanAmount,6.5,360,360);
  assert.equal(rows.length,360);
  assert.equal(Math.round(rows[0].interest*100),173333);
  assert.equal(Math.round(rows[0].principal*100),28928);
  assert.ok(rows.at(-1)!.remainingBalance<.01);
  const zero=computePaymentScenario({price:400000,downPercent:20,rate:0,termYears:30,annualTax:0,annualInsurance:0});
  assert.equal(Math.round(zero.principalAndInterest*100),88889);
  assert.equal(Math.round((zero.principalAndInterest*360-zero.loanAmount)*100),0);
});
