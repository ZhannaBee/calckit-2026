#!/usr/bin/env node
/**
 * 2027 연봉 실수령액 계산기 — 계산 로직 단위 테스트
 *
 * 페이지에 실제로 실려 나가는 계산 엔진을 HTML에서 그대로 추출해 검증합니다.
 * 실행: node tests/salary-2027.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const htmlPath = path.join(__dirname, '..', '2027-salary-take-home-calculator', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const startMark = '/* ===== CALC-ENGINE-START';
const endMark = '/* ===== CALC-ENGINE-END ===== */';
const start = html.indexOf(startMark);
const end = html.indexOf(endMark);
if (start < 0 || end < 0) throw new Error('계산 엔진 마커를 찾지 못했습니다.');

const engineSrc = html.slice(html.indexOf('*/', start) + 2, end);
const S = new Function('module', 'window', engineSrc + '\nreturn Salary2027;')({}, undefined);

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failures.push({ name, e }); console.log('  ✗ ' + name + ' — ' + e.message); }
}
function eq(actual, expected, label) {
  assert.strictEqual(actual, expected, `${label || ''} 기대 ${expected}, 실제 ${actual}`);
}
function near(actual, expected, tolerance, label) {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `${label || ''} 기대 ${expected}±${tolerance}, 실제 ${actual}`);
}

console.log('2027 연봉 실수령액 계산 로직 테스트');

// ── 요율 ────────────────────────────────────────────────────
console.log('\n[2027년 요율]');
test('국민연금 근로자 5.0% (전체 10.0%)', () => { eq(S.RATE.npRate, 0.05); eq(S.RATE.npRate * 2, 0.10); });
test('건강보험 근로자 3.595% (전체 7.19%)', () => { eq(S.RATE.healthRate, 0.03595); eq(S.RATE.healthRate * 2, 0.0719); });
test('장기요양은 건강보험료의 13.90%', () => eq(S.RATE.ltcRate, 0.139));
test('고용보험 0.9%, 정부안 1.0%', () => { eq(S.RATE.empRate, 0.009); eq(S.RATE.empRatePlan, 0.01); });
test('2026년 비교 요율 (4.75%·13.14%)', () => { eq(S.RATE.npRate2026, 0.0475); eq(S.RATE.ltcRate2026, 0.1314); });

// ── 간이세액표 원표 값 ──────────────────────────────────────
console.log('\n[간이세액표 원표 값 (2026.3.1 시행)]');
test('월 200만·가족 1명 19,520원', () => eq(S.tableValue(2000000, 1), 19520));
test('월 300만·가족 1명 74,350원', () => eq(S.tableValue(3000000, 1), 74350));
test('월 350만·가족 4명 49,340원', () => eq(S.tableValue(3500000, 4), 49340));
test('월 500만·가족 1명 335,470원', () => eq(S.tableValue(5000000, 1), 335470));
test('월 700만·가족 2명 684,290원', () => eq(S.tableValue(7000000, 2), 684290));
test('월 1,000만·가족 1명 1,507,400원', () => eq(S.tableValue(10000000, 1), 1507400));
test('월 1,000만·가족 11명 960,840원', () => eq(S.tableValue(10000000, 11), 960840));
test('표 시작점(106만원) 미만은 0원', () => eq(S.tableValue(1050000, 1), 0));

// ── 1,000만원 초과 산식 ─────────────────────────────────────
console.log('\n[월급여 1,000만원 초과 산식]');
test('월 1,200만·가족 1명 2,218,400원', () => eq(S.tableValue(12000000, 1), 2218400));
test('월 3,000만·가족 1명 8,902,000원', () => eq(S.tableValue(30000000, 1), 8902000));
test('월 9,000만·가족 1명 33,892,000원', () => eq(S.tableValue(90000000, 1), 33892000));

// ── 자녀 공제 ───────────────────────────────────────────────
console.log('\n[8~20세 자녀 공제]');
test('1명 20,830원 / 2명 45,830원', () => { eq(S.childDeduction(1), 20830); eq(S.childDeduction(2), 45830); });
test('3명 79,160원 / 4명 112,490원', () => { eq(S.childDeduction(3), 79160); eq(S.childDeduction(4), 112490); });
test('자녀 0명이면 공제 없음', () => eq(S.childDeduction(0), 0));
test('월 500만·가족 4명·자녀 2명 → 173,270원', () => eq(S.withholdingTax(5000000, 4, 2), 173270));
test('자녀 공제가 세액보다 크면 0원', () => eq(S.withholdingTax(3000000, 4, 2), 0));

// ── 4대보험 ─────────────────────────────────────────────────
console.log('\n[2027년 4대보험료]');
test('과세 월급 3,966,666원 기준 4대보험 396,450원', () => {
  const ins = S.insurance(3966666);
  eq(ins.np, 198330, '국민연금');
  eq(ins.health, 142600, '건강보험');
  eq(ins.ltc, 19820, '장기요양');
  eq(ins.employment, 35700, '고용보험');
  eq(ins.total, 396450, '합계');
});
test('국민연금 상한 659만원 적용', () => {
  const atCap = S.insurance(6590000).np;
  const over = S.insurance(10000000).np;
  eq(over, atCap, '상한 초과분은 보험료가 늘지 않아야 함');
  eq(atCap, 329500);
});
test('국민연금 하한 41만원 적용', () => {
  const low = S.insurance(300000);
  eq(low.npBase, 410000);
  eq(low.np, 20500);
});
test('2026년 요율로 계산하면 국민연금·장기요양이 적다', () => {
  const y26 = S.insurance(3966666, { npRate: 0.0475, ltcRate: 0.1314 });
  eq(y26.np, 188410);
  eq(y26.ltc, 18730);
  eq(y26.total, 385440);
});

// ── 종합 계산 ───────────────────────────────────────────────
console.log('\n[종합 시나리오]');
test('연봉 5,000만·식대 20만·본인 1명', () => {
  const r = S.calc({ annualSalary: 50000000, monthlyNonTaxable: 200000, family: 1 });
  eq(r.monthlyGross, 4166666, '월급여');
  eq(r.monthlyTaxable, 3966666, '과세 대상');
  eq(r.incomeTax, 190880, '소득세');
  eq(r.localTax, 19080, '지방소득세');
  eq(r.deductions, 606410, '공제 합계');
  eq(r.takeHomeMonthly, 3560256, '월 실수령');
  eq(r.takeHomeAnnual, 42723072, '연 실수령');
});
test('공개 계산기 값(3,560,576원)과 1,000원 이내', () => {
  const r = S.calc({ annualSalary: 50000000, monthlyNonTaxable: 200000, family: 1 });
  near(r.takeHomeMonthly, 3560576, 1000);
});
test('2026년 같은 조건 3,571,266원, 월 -11,010원', () => {
  const r = S.calc({ annualSalary: 50000000, monthlyNonTaxable: 200000, family: 1 });
  eq(r.takeHomeMonthly2026, 3571266);
  eq(r.monthlyDiff, -11010);
});
test('고용보험 정부안(1.0%)을 켜면 3,960원 더 빠진다', () => {
  const base = S.calc({ annualSalary: 50000000, monthlyNonTaxable: 200000, family: 1 });
  const plan = S.calc({ annualSalary: 50000000, monthlyNonTaxable: 200000, family: 1, employmentPlan: true });
  eq(plan.insurance.employment, 39660);
  eq(base.takeHomeMonthly - plan.takeHomeMonthly, 3960);
});
test('원천징수 80%·120%는 소득세만 바꾼다', () => {
  const r80 = S.calc({ annualSalary: 50000000, monthlyNonTaxable: 200000, family: 1, withholdingRate: 0.8 });
  const r120 = S.calc({ annualSalary: 50000000, monthlyNonTaxable: 200000, family: 1, withholdingRate: 1.2 });
  eq(r80.incomeTax, 152700);
  eq(r120.incomeTax, 229050);
  eq(r80.insurance.total, r120.insurance.total);
});
test('비과세 0원이면 과세 대상이 월급여와 같다', () => {
  const r = S.calc({ annualSalary: 50000000, monthlyNonTaxable: 0, family: 1 });
  eq(r.monthlyTaxable, 4166666);
  eq(r.incomeTax, 218460);
});
test('연봉 3,000만·가족 4명·자녀 2명은 소득세 0원', () => {
  const r = S.calc({ annualSalary: 30000000, monthlyNonTaxable: 200000, family: 4, children: 2 });
  eq(r.incomeTax, 0);
  eq(r.localTax, 0);
  eq(r.takeHomeMonthly, 2270130);
});
test('연봉 1억·본인 1명 월 실수령 6,508,483원', () => {
  const r = S.calc({ annualSalary: 100000000, monthlyNonTaxable: 200000, family: 1 });
  eq(r.insurance.total, 735730);
  eq(r.takeHomeMonthly, 6508483);
});

// ── 경계·예외 ───────────────────────────────────────────────
console.log('\n[경계·예외 처리]');
test('연봉 0이면 모든 값 0, NaN 없음', () => {
  const r = S.calc({ annualSalary: 0 });
  eq(r.monthlyGross, 0);
  eq(r.takeHomeMonthly, 0);
  eq(r.incomeTax, 0);
  Object.keys(r).forEach((k) => {
    if (typeof r[k] === 'number') assert.ok(isFinite(r[k]), k + ' 값이 유한하지 않음');
  });
});
test('자녀 수는 가족 수를 넘지 않는다', () => {
  const r = S.calc({ annualSalary: 40000000, family: 1, children: 3 });
  eq(r.children, 1);
});
test('가족 수는 1~11로 제한', () => {
  eq(S.calc({ annualSalary: 40000000, family: 0 }).family, 1);
  eq(S.calc({ annualSalary: 40000000, family: 30 }).family, 11);
});
test('비과세가 월급여보다 크면 과세 대상 0', () => {
  const r = S.calc({ annualSalary: 12000000, monthlyNonTaxable: 2000000, family: 1 });
  eq(r.monthlyTaxable, 0);
  eq(r.incomeTax, 0);
});
test('실수령률이 0~1 사이', () => {
  const r = S.calc({ annualSalary: 40000000, monthlyNonTaxable: 200000, family: 1 });
  assert.ok(r.takeHomeRate > 0.8 && r.takeHomeRate < 1);
});

// ── 페이지 표 검증 ─────────────────────────────────────────
console.log('\n[페이지 연봉별 표 — 엔진 값과 일치]');
test('연봉별 실수령액 표 10줄이 엔진 계산과 같다', () => {
  const tableSection = html.slice(html.indexOf('연봉별 2027년 월 실수령액 표'), html.indexOf('국민연금이 월 10%에서'));
  const rowRe = /<tr><td[^>]*>([\d,]+만원|1억원)<\/td><td[^>]*>([\d,]+)<\/td><td[^>]*>([\d,]+)<\/td><td[^>]*>([\d,]+)<\/td><td[^>]*>([\d,]+)<\/td><td[^>]*>(-[\d,]+)<\/td><\/tr>/g;
  let m, count = 0;
  while ((m = rowRe.exec(tableSection)) !== null) {
    const label = m[1];
    const salary = label === '1억원' ? 100000000 : Number(label.replace(/[,만원]/g, '')) * 10000;
    const num = (t) => Number(t.replace(/,/g, ''));
    const r = S.calc({ annualSalary: salary, monthlyNonTaxable: 200000, family: 1 });
    eq(num(m[2]), r.monthlyGross, label + ' 월급여');
    eq(num(m[3]), r.insurance.total, label + ' 4대보험');
    eq(num(m[4]), r.incomeTax + r.localTax, label + ' 소득세+지방세');
    eq(num(m[5]), r.takeHomeMonthly, label + ' 월 실수령');
    eq(num(m[6]), r.monthlyDiff, label + ' 2026년 대비');
    count++;
  }
  eq(count, 10, '표 줄 수');
});

console.log(`\n결과: ${passed} 통과, ${failures.length} 실패`);
if (failures.length) {
  failures.forEach((f) => console.log(' - ' + f.name + ': ' + f.e.stack));
  process.exit(1);
}
