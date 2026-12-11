#!/usr/bin/env node
/**
 * 2027 최저임금 계산기 — 계산 로직 단위 테스트
 *
 * 페이지에 실제로 실려 나가는 계산 엔진을 HTML에서 그대로 추출해 검증합니다.
 * 실행: node tests/minimum-wage-2027.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const htmlPath = path.join(__dirname, '..', '2027-minimum-wage-calculator', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const startMark = '/* ===== CALC-ENGINE-START';
const endMark = '/* ===== CALC-ENGINE-END ===== */';
const start = html.indexOf(startMark);
const end = html.indexOf(endMark);
if (start < 0 || end < 0) throw new Error('계산 엔진 마커를 찾지 못했습니다.');

const engineSrc = html.slice(html.indexOf('*/', start) + 2, end);
const M = new Function('module', 'window', engineSrc + '\nreturn MinWage2027;')({}, undefined);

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

console.log('2027 최저임금 계산 로직 테스트 (고시 제2026-60호)');

// ── 고시 값 ──────────────────────────────────────────────────
console.log('\n[2027년 최저임금 고시 값]');
test('시급 10,700원', () => eq(M.RATE.hourly, 10700));
test('2026년 시급 10,320원', () => eq(M.RATE.prevHourly, 10320));
test('월 환산 209시간 기준 2,236,300원', () => eq(M.monthlyWage(10700, 40), 2236300));
test('주 40시간 주휴수당 85,600원 (8시간분)', () => eq(M.weeklyHolidayPay(10700, 40), 85600));
test('주 40시간 주급 513,600원', () => eq(M.weeklyWage(10700, 40), 513600));
test('일급 85,600원 (주 40시간·5일)', () => eq(M.dailyWage(10700, 40, 5), 85600));
test('연봉 환산 26,835,600원', () => eq(M.annualWage(10700, 40), 26835600));
test('2026년 월 환산 2,156,880원', () => eq(M.RATE.prevHourly * M.RATE.monthlyHours, 2156880));

// ── 인상률 ──────────────────────────────────────────────────
console.log('\n[2026년 대비 인상]');
test('인상액 380원', () => eq(M.raise().amount, 380));
test('인상률 3.68%', () => near(M.raise().rate * 100, 3.682, 0.01));
test('월 인상액 79,420원', () => eq(M.raise().monthlyDiff, 79420));

// ── 수습 감액 ───────────────────────────────────────────────
console.log('\n[수습 10% 감액]');
test('수습 시급 9,630원', () => eq(M.probationHourly(10700), 9630));
test('calc에 수습 적용 시 월급 2,012,670원', () => {
  const r = M.calc({ hourly: 10700, weeklyHours: 40, workDays: 5, probation: true });
  eq(r.hourly, 9630);
  eq(r.monthlyWage, 9630 * 209);
});

// ── 주휴수당 ────────────────────────────────────────────────
console.log('\n[주휴수당 발생 조건]');
test('주 15시간 미만은 주휴 0', () => {
  eq(M.holidayHoursPerWeek(14), 0);
  eq(M.weeklyHolidayPay(10700, 14), 0);
  eq(M.calc({ hourly: 10700, weeklyHours: 14, workDays: 5 }).monthlyWage, 650880);
});
test('주 15시간이면 주휴 3시간 32,100원', () => {
  near(M.holidayHoursPerWeek(15), 3, 1e-9);
  eq(M.weeklyHolidayPay(10700, 15), 32100);
});
test('주 20시간이면 주휴 4시간 42,800원, 월 1,115,790원', () => {
  near(M.holidayHoursPerWeek(20), 4, 1e-9);
  const r = M.calc({ hourly: 10700, weeklyHours: 20, workDays: 5 });
  eq(r.weeklyHolidayPay, 42800);
  eq(r.monthlyWage, 1115790);
});
test('주 40시간을 넘겨도 주휴는 8시간까지만', () => near(M.holidayHoursPerWeek(52), 8, 1e-9));
test('주휴 미포함이면 월급 1,859,660원 (173.8시간)', () => {
  const r = M.calc({ hourly: 10700, weeklyHours: 40, workDays: 5, includeHoliday: false });
  eq(r.weeklyHolidayPay, 0);
  eq(r.monthlyWage, 1859660);
});

// ── 시간별 월급 표 ──────────────────────────────────────────
console.log('\n[주 소정근로시간별 월급]');
test('35시간 1,952,640원', () => eq(M.calc({ hourly: 10700, weeklyHours: 35, workDays: 5 }).monthlyWage, 1952640));
test('30시간 1,673,690원', () => eq(M.calc({ hourly: 10700, weeklyHours: 30, workDays: 5 }).monthlyWage, 1673690));
test('25시간 1,394,740원', () => eq(M.calc({ hourly: 10700, weeklyHours: 25, workDays: 5 }).monthlyWage, 1394740));
test('15시간 연봉 10,042,080원', () => eq(M.calc({ hourly: 10700, weeklyHours: 15, workDays: 3 }).annualWage, 10042080));

// ── 가산수당 ────────────────────────────────────────────────
console.log('\n[연장·야간·휴일 가산]');
test('5인 이상 연장 5시간 → 월 348,680원', () => eq(M.extraPay({ overtimeHours: 5, fiveOrMore: true }, 10700).overtime, 348680));
test('5인 미만 연장 5시간 → 월 232,450원 (가산 없음)', () => eq(M.extraPay({ overtimeHours: 5, fiveOrMore: false }, 10700).overtime, 232450));
test('5인 이상 야간 2시간 → 월 46,490원 (0.5배)', () => eq(M.extraPay({ nightHours: 2, fiveOrMore: true }, 10700).night, 46490));
test('5인 미만 야간 가산 0원', () => eq(M.extraPay({ nightHours: 2, fiveOrMore: false }, 10700).night, 0));
test('휴일 4시간 5인 이상 → 월 278,940원', () => eq(M.extraPay({ holidayHours: 4, fiveOrMore: true }, 10700).holiday, 278940));
test('추가수당이 월급에 더해진다', () => {
  const base = M.calc({ hourly: 10700, weeklyHours: 40, workDays: 5 }).monthlyWage;
  const r = M.calc({ hourly: 10700, weeklyHours: 40, workDays: 5, overtimeHours: 5, fiveOrMore: true });
  eq(r.monthlyWage, base + 348680);
});

// ── 최저임금 미달 점검 ──────────────────────────────────────
console.log('\n[최저임금 미달 점검]');
test('월 200만원·주 40시간은 미달 (환산 시급 9,569원, 236,300원 부족)', () => {
  const r = M.checkMonthly({ paidMonthly: 2000000, weeklyHours: 40 });
  eq(r.pass, false);
  eq(r.effectiveHourly, 9569);
  eq(r.requiredMonthly, 2236300);
  eq(r.shortfall, 236300);
});
test('월 2,236,300원은 통과', () => {
  const r = M.checkMonthly({ paidMonthly: 2236300, weeklyHours: 40 });
  eq(r.pass, true);
  eq(r.effectiveHourly, 10700);
  eq(r.shortfall, 0);
});
test('주 40시간 미만도 같은 방식으로 환산', () => {
  const r = M.checkMonthly({ paidMonthly: 800000, weeklyHours: 15 });
  eq(r.pass, false);
  eq(r.requiredMonthly, 836840);
  eq(r.effectiveHourly, 10229);
  eq(r.shortfall, 36840);
});
test('15시간·836,840원은 시급 10,700원으로 통과', () => {
  const r = M.checkMonthly({ paidMonthly: 836840, weeklyHours: 15 });
  eq(r.pass, true);
  eq(r.effectiveHourly, 10700);
});

// ── 경계·예외 ───────────────────────────────────────────────
console.log('\n[경계·예외 처리]');
test('시급 0이면 기본값 10,700원으로 계산', () => eq(M.calc({ hourly: 0, weeklyHours: 40 }).hourly, 10700));
test('근무일수 0이면 8시간 기준 일급', () => eq(M.dailyWage(10700, 40, 0), 85600));
test('최저임금보다 높은 시급도 그대로 계산', () => eq(M.monthlyWage(12000, 40), 2508000));
test('결과에 NaN이 없다', () => {
  const r = M.calc({});
  Object.keys(r).forEach((k) => {
    if (typeof r[k] === 'number') assert.ok(isFinite(r[k]), k + ' 값이 유한하지 않음');
  });
});

// ── 페이지 표 검증 ─────────────────────────────────────────
console.log('\n[페이지 월급 표 — 엔진 값과 일치]');
test('주 소정근로시간별 월급 표 7줄이 엔진 계산과 같다', () => {
  const tableSection = html.slice(html.indexOf('주 소정근로시간별 최저임금 월급 표'), html.indexOf('월급은 (주 소정근로 + 주휴)'));
  const rowRe = /<tr><td[^>]*>(\d+)시간[^<]*<\/td><td[^>]*>([\d,]+)<\/td><td[^>]*>([\d,]+)<\/td><td[^>]*>([\d,]+)<\/td><td[^>]*>([\d,]+)<\/td><\/tr>/g;
  let m, count = 0;
  while ((m = rowRe.exec(tableSection)) !== null) {
    const hours = Number(m[1]);
    const num = (t) => Number(t.replace(/,/g, ''));
    const r = M.calc({ hourly: 10700, weeklyHours: hours, workDays: 5 });
    eq(num(m[2]), r.weeklyHolidayPay, hours + '시간 주휴');
    eq(num(m[3]), r.weeklyWage, hours + '시간 주급');
    eq(num(m[4]), r.monthlyWage, hours + '시간 월급');
    eq(num(m[5]), r.annualWage, hours + '시간 연봉');
    count++;
  }
  eq(count, 7, '표 줄 수');
});

console.log(`\n결과: ${passed} 통과, ${failures.length} 실패`);
if (failures.length) {
  failures.forEach((f) => console.log(' - ' + f.name + ': ' + f.e.stack));
  process.exit(1);
}
