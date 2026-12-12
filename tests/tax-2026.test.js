#!/usr/bin/env node
/**
 * 2026년 귀속 연말정산 계산기 — 계산 로직 단위 테스트
 *
 * 페이지에 실제로 실려 나가는 계산 엔진을 HTML에서 그대로 추출해 검증합니다.
 * 실행: node tests/tax-2026.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const htmlPath = path.join(__dirname, '..', '2026-year-end-tax-calculator', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const startMark = '/* ===== CALC-ENGINE-START';
const endMark = '/* ===== CALC-ENGINE-END ===== */';
const start = html.indexOf(startMark);
const end = html.indexOf(endMark);
if (start < 0 || end < 0) throw new Error('계산 엔진 마커를 찾지 못했습니다.');

const engineSrc = html.slice(html.indexOf('*/', start) + 2, end);
const Tax2026 = new Function('module', 'window', engineSrc + '\nreturn Tax2026;')({}, undefined);

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failures.push({ name, e }); console.log('  ✗ ' + name + ' — ' + e.message); }
}
function eq(actual, expected, label) {
  assert.strictEqual(actual, expected, `${label || ''} 기대 ${expected}, 실제 ${actual}`);
}

console.log('2026년 귀속 연말정산 계산 로직 테스트');

// ── 근로소득공제 ─────────────────────────────────────────────
console.log('\n[근로소득공제 구간]');
test('500만원 이하 70%', () => eq(Math.round(Tax2026.laborDeduction(4000000)), 2800000));
test('1,000만원 = 350만 + 500만×40%', () => eq(Math.round(Tax2026.laborDeduction(10000000)), 5500000));
test('3,000만원 = 750만 + 1,500만×15%', () => eq(Math.round(Tax2026.laborDeduction(30000000)), 9750000));
test('5,000만원 = 1,200만 + 500만×5%', () => eq(Math.round(Tax2026.laborDeduction(50000000)), 12250000));
test('1억원 = 1,475만 + 0원', () => eq(Math.round(Tax2026.laborDeduction(100000000)), 14750000));
test('한도 2,000만원 (총급여 5억)', () => eq(Math.round(Tax2026.laborDeduction(500000000)), 20000000));

// ── 누진세율 ────────────────────────────────────────────────
console.log('\n[소득세율 누진계산]');
test('과세표준 1,400만원 = 84만원', () => eq(Math.round(Tax2026.progressiveTax(14000000)), 840000));
test('과세표준 5,000만원 = 840만 + 3,600만×15% = 624만원', () => eq(Math.round(Tax2026.progressiveTax(50000000)), 6240000));
test('과세표준 8,800만원 = 1,536만원(누진공제 576만 검산)', () => eq(Math.round(Tax2026.progressiveTax(88000000)), 15360000));
test('과세표준 3억원 = 9,406만원', () => eq(Math.round(Tax2026.progressiveTax(300000000)), 94060000));
test('과세표준 10억원 = 3억 8,406만원', () => eq(Math.round(Tax2026.progressiveTax(1000000000)), 384060000));
test('누진공제 방식과 일치 (5,000만×15%−126만)', () => eq(Math.round(Tax2026.progressiveTax(50000000)), Math.round(50000000 * 0.15 - 1260000)));

// ── 4대보험료 추정 ───────────────────────────────────────────
console.log('\n[2026년 4대보험료 추정]');
test('총급여 2,400만원 → 국민연금 4.75%·건강 3.595%·장기요양 13.14%·고용 0.9%', () => {
  const ins = Tax2026.estimateInsurance(24000000);
  eq(ins.nationalPension, 1140000, '국민연금');
  eq(ins.health, 862800, '건강보험');
  eq(ins.longTermCare, Math.round(862800 * 0.1314), '장기요양');
  eq(ins.employment, 216000, '고용보험');
  eq(ins.total, 1140000 + 862800 + Math.round(862800 * 0.1314) + 216000, '합계');
});
test('국민연금 기준소득월액 상한(월 659만원) 적용', () => {
  const atCap = Tax2026.estimateInsurance(6590000 * 12).nationalPension;
  const overCap = Tax2026.estimateInsurance(120000000).nationalPension;
  eq(overCap, atCap, '월 659만원 초과분은 보험료가 늘지 않아야 함');
  eq(atCap, Math.round(6590000 * 0.0475 * 12), '상한 기준 4.75%');
});
test('국민연금 기준소득월액 하한(월 41만원) 적용', () => {
  const low = Tax2026.estimateInsurance(3000000); // 월 25만원
  eq(low.baseMonthly, 410000, '기준소득월액 하한');
  eq(low.nationalPension, Math.round(410000 * 0.0475 * 12), '하한 기준 4.75% = 233,700원');
  eq(Tax2026.estimateInsurance(1200000).nationalPension, Math.round(410000 * 0.0475 * 12), '월 10만원도 하한 적용');
});
test('4대보험료는 연금보험료(국민연금)와 특별소득공제(건강·장기요양·고용)로 나뉜다', () => {
  const ins = Tax2026.estimateInsurance(50000000);
  eq(ins.special, ins.total - ins.nationalPension, '특별소득공제 = 총액 − 국민연금');
  eq(ins.special, Math.round(ins.health + ins.longTermCare + ins.employment), '건강+장기+고용');
});

// ── 근로소득세액공제 한도 ────────────────────────────────
console.log('\n[근로소득세액공제 한도 — 슬라이딩]');
test('총급여 3,300만원 이하 74만원', () => eq(Tax2026.laborCreditCap(33000000), 740000));
test('3,300만 초과 7,000만 이하: 74만 − (총급여−3,300만)×0.8%, 하한 66만', () => {
  eq(Tax2026.laborCreditCap(35000000), 724000);
  eq(Tax2026.laborCreditCap(40000000), 684000);
  eq(Tax2026.laborCreditCap(50000000), 660000, '하한 66만 적용');
  eq(Tax2026.laborCreditCap(70000000), 660000);
});
test('7,000만 초과 1.2억 이하: 66만 − (총급여−7,000만)×50%, 하한 50만', () => {
  eq(Tax2026.laborCreditCap(70100000), 610000);
  eq(Tax2026.laborCreditCap(120000000), 500000);
});
test('1.2억 초과: 50만 − (총급여−1.2억)×50%, 하한 20만', () => {
  eq(Tax2026.laborCreditCap(130000000), 200000);
  eq(Tax2026.laborCreditCap(200000000), 200000);
});
test('총급여 3,500만원은 한도 724,000원이 그대로 적용된다', () => {
  const r = Tax2026.calc({ gross: 35000000, dependents: 1 });
  eq(r.laborCreditCap, 724000);
  eq(r.laborCredit, 724000);
});

// ── 신용카드 소득공제 ────────────────────────────────────────
console.log('\n[신용카드 등 소득공제]');
test('총급여 25% 이하면 공제 0', () => {
  const r = Tax2026.cardDeduction(50000000, { credit: 12000000 }, 0);
  eq(r.deduction, 0);
});
test('총급여 5,000만·신용카드 1,500만 → 초과 250만×15% = 375,000원', () => {
  const r = Tax2026.cardDeduction(50000000, { credit: 15000000 }, 0);
  eq(r.deduction, 375000);
});
test('전통시장 500만 중 250만만 초과분 → 100만원', () => {
  const r = Tax2026.cardDeduction(50000000, { credit: 10000000, trad: 5000000 }, 0);
  eq(r.deduction, 1000000);
});
test('2026년 기본한도: 총급여 5,000만·자녀 2명 = 400만원', () => {
  const r = Tax2026.cardDeduction(50000000, { credit: 40000000 }, 2);
  eq(r.baseLimit, 4000000);
  eq(r.deduction, 4000000, '한도 적용');
});
test('2026년 기본한도: 총급여 8,000만·자녀 1명 = 275만원', () => {
  const r = Tax2026.cardDeduction(80000000, { credit: 40000000 }, 1);
  eq(r.baseLimit, 2750000);
});
test('문화체육 사용분: 총급여 7,000만 이하 30%, 초과 15%', () => {
  // 총급여 6,000만: 최저사용 1,500만, 문화 2,000만 → 초과 500만×30% = 150만
  eq(Tax2026.cardDeduction(60000000, { culture: 20000000 }, 0).deduction, 1500000);
  // 총급여 9,000만: 최저사용 2,250만, 문화 3,000만 → 초과 750만×15% = 112.5만
  eq(Tax2026.cardDeduction(90000000, { culture: 30000000 }, 0).deduction, 1125000);
});
test('추가한도: 전통시장·대중교통 공제액 범위 안에서만', () => {
  // 총급여 5,000만, 신용 3,000만 + 전통시장 2,000만 → 기본한도 300만 + 추가(최대 300만)
  const r = Tax2026.cardDeduction(50000000, { credit: 30000000, trad: 20000000 }, 0);
  assert.ok(r.deduction <= 6000000, '기본+추가 최대 600만원');
  assert.ok(r.deduction >= 3000000, '기본한도는 채워야 함');
});

// ── 자녀·기부금 ─────────────────────────────────────────────
console.log('\n[자녀세액공제·기부금]');
test('자녀세액공제 1/2/3/4명', () => {
  eq(Tax2026.childCredit(1), 250000);
  eq(Tax2026.childCredit(2), 550000);
  eq(Tax2026.childCredit(3), 950000);
  eq(Tax2026.childCredit(4), 1350000);
});
test('고향사랑 20만원 = 10만×100/110 + 10만×40% = 130,909원', () => {
  const d = Tax2026.donationCredit(0, 200000);
  eq(d.hometown, 130909);
});
test('일반기부 1,500만원 = 1,000만×15% + 500만×30%', () => {
  const d = Tax2026.donationCredit(15000000, 0);
  eq(d.general, 3000000);
});
test('기부금은 근로소득금액의 30%까지만 공제된다', () => {
  // 총급여 5,000만 → 근로소득금액 37,750,000 → 한도 11,325,000
  const r = Tax2026.calc({ gross: 50000000, dependents: 1, donation: 20000000 });
  eq(r.donationLimit, 11325000, '한도');
  eq(r.donationBase, 11325000, '한도 적용 후 기부금');
  eq(r.donationCredit, 10000000 * 0.15 + 1325000 * 0.30, '15%·30% 구간 적용');
  eq(r.specialSum, 1897500);
  eq(r.donationCapped, true);
});
test('한도 이하 기부금은 그대로 공제', () => {
  const r = Tax2026.calc({ gross: 50000000, dependents: 1, donation: 1000000 });
  eq(r.donationCredit, 150000);
  eq(r.donationCapped, false);
});

// ── 종합 시나리오 ───────────────────────────────────────────
console.log('\n[종합 시나리오]');
test('총급여 5,000만·1인 가구: 단계별 값', () => {
  const r = Tax2026.calc({ gross: 50000000, dependents: 1 });
  eq(r.laborDeduction, 12250000, '근로소득공제');
  eq(r.personalDeduction, 1500000, '인적공제');
  eq(r.insurance.total, 4858692, '4대보험');
  eq(r.totalDeduction, 1500000 + 4858692, '소득공제 합계');
  eq(r.taxBase, 31391308, '과세표준');
  eq(r.calcTax, 3448696, '산출세액');
  eq(r.laborCredit, 660000, '근로소득세액공제 한도');
  eq(r.standardApplied, false, '특별소득공제 경로가 유리');
  eq(r.specialOrStandard, 0, '표준세액공제 13만원 미적용');
  eq(r.creditsTotal, 660000, '세액공제는 근로소득세액공제뿐');
  eq(r.decisionTax, 2788696, '결정세액');
  eq(r.localTax, 278870, '지방소득세');
  eq(r.refund, null, '기납부 미입력 시 환급 없음');
});

test('표준세액공제 13만원은 특별소득공제·특별세액공제와 중복되지 않는다', () => {
  // 총급여 3,000만·건보 150만+고용 27만(수동) → 특별소득공제 경로 579,150원이 유리
  const r = Tax2026.calc({ gross: 30000000, dependents: 1, insMode: 'manual', insuranceManual: 1770000 });
  eq(r.taxBase, 16980000, '과세표준');
  eq(r.pathA.decisionTax, 579150, '특별소득공제 경로');
  eq(r.pathB.decisionTax, 682500, '표준세액공제 경로');
  eq(r.standardApplied, false);
  eq(r.decisionTax, 579150, '결정세액');
  eq(r.localTax, 57915, '지방소득세');
});

test('표준세액공제 경로가 유리하면 그 경로를 쓴다 (저소득)', () => {
  const r = Tax2026.calc({ gross: 20000000, dependents: 1 });
  eq(r.standardApplied, true);
  eq(r.specialOrStandard, 130000);
  eq(r.specialIncomeDeduction, 0, '건강·장기·고용보험료 공제 포기');
  eq(r.pensionDeduction, r.insurance.nationalPension, '국민연금은 유지');
  eq(r.decisionTax, r.pathB.decisionTax);
  assert.ok(r.pathB.decisionTax < r.pathA.decisionTax);
  eq(r.decisionTax, 121100);
});

test('의료비 일반 700만원 한도 적용', () => {
  const r = Tax2026.calc({ gross: 50000000, dependents: 1, medical: 20000000 });
  eq(r.medicalOver, 18500000, '3% 초과분');
  eq(r.medicalBase, 7000000, '700만원 한도');
  eq(r.medicalCredit, 1050000);
  eq(r.medicalCapped, true);
  eq(r.decisionTax, 1738696, '결정세액');
  // 1,000만원 의료비도 3% 초과분 850만이 700만을 넘어 한도가 걸린다
  eq(Tax2026.calc({ gross: 50000000, dependents: 1, medical: 10000000 }).medicalCredit, 1050000);
  // 한도 이하(500만)는 그대로
  eq(Tax2026.calc({ gross: 50000000, dependents: 1, medical: 5000000 }).medicalCredit, Math.round(3500000 * 0.15));
});

test('환급·지방세 정산: 기납부 지방세 미입력 시 소득세의 10%로 계산', () => {
  const r = Tax2026.calc({ gross: 50000000, dependents: 1, prepaid: 3000000 });
  eq(r.decisionTax, 2788696);
  eq(r.localTax, 278870);
  eq(r.localPrepaid, 300000, '자동 10%');
  eq(r.refund, 211304, '소득세 환급');
  eq(r.refundLocal, 21130, '지방소득세 환급');
  eq(r.refundTotal, 232434, '총 환급');
});

test('기납부 지방소득세를 직접 넣으면 그 값으로 정산', () => {
  const r = Tax2026.calc({ gross: 50000000, dependents: 1, prepaid: 3000000, prepaidLocal: 200000 });
  eq(r.localPrepaid, 200000);
  eq(r.refundLocal, 200000 - 278870);
  eq(r.refundTotal, 211304 + (200000 - 278870));
});

test('기납부가 결정세액보다 적으면 추가납부', () => {
  const r = Tax2026.calc({ gross: 50000000, dependents: 1, prepaid: 1000000 });
  eq(r.refund, 1000000 - r.decisionTax);
  assert.ok(r.refundTotal < 0, '총액도 추가납부');
  eq(r.refundTotal, (1000000 - r.decisionTax) + (100000 - r.localTax));
});

test('결정세액은 0원 미만이 되지 않는다', () => {
  const r = Tax2026.calc({
    gross: 20000000, dependents: 1, pensionSavings: 6000000, irp: 3000000,
    medical: 5000000, married: true, prepaid: 500000
  });
  assert.ok(r.decisionTax >= 0);
  assert.strictEqual(r.decisionTax, 0);
  eq(r.refund, 500000, '전액 환급');
});

test('환급액 = 기납부세액 − 결정세액', () => {
  const r = Tax2026.calc({ gross: 50000000, dependents: 2, prepaid: 3000000 });
  eq(r.refund, 3000000 - r.decisionTax);
});

test('연금계좌 한도: 연금저축 600만 + IRP 300만까지만 공제', () => {
  const r = Tax2026.calc({ gross: 50000000, dependents: 1, pensionSavings: 8000000, irp: 5000000 });
  eq(r.pensionBase, 9000000);
  eq(r.pensionCredit, Math.round(9000000 * 0.15));
  eq(r.pensionRemain, 0);
});
test('총급여 5,500만 초과 시 연금계좌 공제율 12%', () => {
  const r = Tax2026.calc({ gross: 60000000, dependents: 1, pensionSavings: 6000000 });
  eq(r.pensionRate, 0.12);
  eq(r.pensionCredit, 720000);
});
test('월세: 총급여 5,500만 이하 17%, 초과 15%, 8,000만 초과 0', () => {
  eq(Tax2026.calc({ gross: 50000000, dependents: 1, rent: 6000000 }).rentCredit, 1020000);
  eq(Tax2026.calc({ gross: 70000000, dependents: 1, rent: 6000000 }).rentCredit, 900000);
  eq(Tax2026.calc({ gross: 81000000, dependents: 1, rent: 6000000 }).rentCredit, 0);
});
test('월세 한도 1,000만원', () => {
  eq(Tax2026.calc({ gross: 50000000, dependents: 1, rent: 20000000 }).rentCredit, 1700000);
});
test('의료비는 총급여 3% 초과분만 공제', () => {
  const r = Tax2026.calc({ gross: 50000000, dependents: 1, medical: 2000000 });
  eq(r.medicalCredit, Math.round((2000000 - 1500000) * 0.15));
});
test('교육비 한도: 초중고 자녀 1명당 300만원', () => {
  const r = Tax2026.calc({ gross: 50000000, dependents: 2, children: 1, eduK12: 10000000 });
  eq(r.eduCredit, 450000);
});
test('중소기업 청년 감면 90%·200만원 한도, 근로소득세액공제 비례 축소', () => {
  const r = Tax2026.calc({ gross: 50000000, dependents: 1, sme: 'youth' });
  eq(r.smeReduce, 2000000);
  assert.ok(r.laborCredit < 660000, '근로소득세액공제가 줄어야 함');
  eq(r.laborCredit, Math.round(660000 * (1 - 2000000 / r.calcTax)));
});
test('자녀세액공제는 부양가족 수를 넘지 않는다', () => {
  const r = Tax2026.calc({ gross: 50000000, dependents: 1, children9: 3 });
  eq(r.children9, 0);
  eq(r.childCredit, 0);
});
test('혼인세액공제 50만원', () => {
  const a = Tax2026.calc({ gross: 50000000, dependents: 1 });
  const b = Tax2026.calc({ gross: 50000000, dependents: 1, married: true });
  eq(a.marriageCredit, 0);
  eq(b.marriageCredit, 500000);
  eq(b.decisionTax, Math.max(0, a.decisionTax - 500000));
});

console.log('\n[예시 값 — 페이지 표기값 산출]');
const examples = {
  A: { gross: 35000000, dependents: 1, children: 0, children9: 0, college: 0,
    credit: 9000000, debit: 5000000, trad: 0, transit: 0, culture: 0, rent: 0, housing: 0,
    pensionSavings: 3000000, irp: 0, insurancePremium: 0, medical: 0, eduK12: 0, eduCollege: 0,
    donation: 0, hometown: 0, prepaid: 0, married: false, sme: 'none' },
  B: { gross: 55000000, dependents: 4, children: 2, children9: 2, college: 0,
    credit: 14000000, debit: 6000000, trad: 0, transit: 0, culture: 0, rent: 6000000, housing: 0,
    pensionSavings: 6000000, irp: 3000000, insurancePremium: 0, medical: 0, eduK12: 0, eduCollege: 0,
    donation: 0, hometown: 0, prepaid: 0, married: false, sme: 'none' },
  C: { gross: 80000000, dependents: 4, children: 2, children9: 2, college: 0,
    credit: 20000000, debit: 10000000, trad: 0, transit: 0, culture: 0, rent: 0, housing: 0,
    pensionSavings: 0, irp: 0, insurancePremium: 0, medical: 2000000, eduK12: 6000000, eduCollege: 0,
    donation: 500000, hometown: 0, prepaid: 0, married: false, sme: 'none' }
};
Object.keys(examples).forEach((k) => {
  const r = Tax2026.calc(examples[k]);
  console.log(`  예시 ${k}: 근로소득공제 ${r.laborDeduction.toLocaleString()} / 4대보험 ${r.insurance.total.toLocaleString()} / 카드 ${r.cardDeduction.toLocaleString()} / 과세표준 ${r.taxBase.toLocaleString()} / 산출세액 ${r.calcTax.toLocaleString()} / 세액공제 ${r.creditsTotal.toLocaleString()} / 결정세액 ${r.decisionTax.toLocaleString()} / 지방소득세 ${r.localTax.toLocaleString()}`);
});

console.log(`\n결과: ${passed} 통과, ${failures.length} 실패`);
if (failures.length) {
  failures.forEach((f) => console.log(' - ' + f.name + ': ' + f.e.stack));
  process.exit(1);
}
