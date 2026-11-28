const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../lib/research.js');
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test('holiday alignment uses identical change endpoints without filling missing yields', () => {
  const series = {
    E: { points: [{ date: '2026-10-02', value: 100 }, { date: '2026-10-05', value: 102 }, { date: '2026-10-06', value: 104 }] },
    Y: { points: [{ date: '2026-10-02', value: 4 }, { date: '2026-10-05', value: null }, { date: '2026-10-06', value: 4.1 }] }
  };
  const frame = R.align(series, ['E', 'Y'], '2026-10-01', '2026-10-07');
  assert.equal(frame.length, 2);
  const rows = R.changes(frame, [{ id: 'E', kind: 'equity' }, { id: 'Y', kind: 'yield' }]);
  assert.equal(rows[0].previousDate, '2026-10-02');
  assert.equal(rows[0].date, '2026-10-06');
  close(rows[0].E, 4); close(rows[0].Y, 10);
});

test('rate declines are measured in bp, not relative percentage returns', () => {
  const rows = R.changes([{ date: 'a', Y: 4 }, { date: 'b', Y: 3.75 }], [{ id: 'Y', kind: 'yield' }]);
  close(rows[0].Y, -25);
});

test('correlation rejects constant series and insufficient data', () => {
  close(R.correlation([1, 2, 3], [6, 4, 2]), -1);
  assert.equal(R.correlation([1, 1, 1], [1, 2, 3]), null);
  assert.equal(R.correlation([1, 2], [3, 4]), null);
  close(R.correlation([1, null, 2, 3], [4, 999, 5, 6]), 1);
});

test('rolling windows require all specified paired intervals', () => {
  const rows = [1, 2, 3, 4, 5].map((x, i) => ({ date: `${i}`, x, y: -x }));
  const rolling = R.rolling(rows, 'x', 'y', 3);
  assert.equal(rolling[0].value, null); assert.equal(rolling[1].value, null);
  close(rolling[2].value, -1); close(rolling[4].value, -1);
});

test('positive lag means yield leads later equity returns, with explicit sample count', () => {
  const x = [1, -2, 4, 0, 3, -5, 2, 8, -1];
  const rows = x.map((value, i) => ({ x: value, y: i < 2 ? 0 : x[i - 2] * 2 }));
  const lagged = R.lagged(rows, 'x', 'y', 3);
  const result = lagged.find(item => item.lag === 2);
  close(result.value, 1); assert.equal(result.n, 7);
  assert.ok(Math.abs(lagged.find(item => item.lag === -2).value) < 0.99);
});

test('OLS and maximum drawdown reproduce hand calculated results', () => {
  const fit = R.regression([1, 2, 3, 4], [5, 7, 9, 11]);
  close(fit.slope, 2); close(fit.intercept, 3); assert.equal(fit.n, 4);
  close(R.drawdown([100, 110, 88, 120, 108]), -20);
});

test('historical curve never fills a missing maturity from a different date', () => {
  const series = {
    A: { points: [{ date: '2026-10-02', value: 4 }, { date: '2026-10-05', value: 4.1 }] },
    B: { points: [{ date: '2026-10-02', value: 4.5 }, { date: '2026-10-05', value: null }] }
  };
  const yields = [{ id: 'A' }, { id: 'B' }];
  assert.deepEqual(R.curve(series, yields, '2026-10-04'), { date: '2026-10-02', values: [{ id: 'A', value: 4 }, { id: 'B', value: 4.5 }] });
  assert.deepEqual(R.curve(series, yields, '2026-10-06'), { date: '2026-10-05', values: [{ id: 'A', value: 4.1 }] });
  assert.equal(R.curve(series, yields, '2000-01-01').date, null);
});

test('CSV uses UTF-8 BOM, explicit column units, and correct escaping', () => {
  const csv = R.toCsv([{ date: '2026-10-06', note: 'a,"b"', Y: 10 }], [{ id: 'date', label: '日期' }, { id: 'note', label: '備註' }, { id: 'Y', label: '10Y (bp)' }]);
  assert.ok(csv.startsWith('\uFEFF')); assert.ok(csv.includes('"a,""b"""')); assert.ok(csv.includes('10Y (bp)')); assert.ok(csv.includes('\r\n'));
});
