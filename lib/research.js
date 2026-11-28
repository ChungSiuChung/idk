(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Research = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const finite = value => typeof value === 'number' && Number.isFinite(value);

  // All series share both endpoints of each change interval. No forward filling.
  function align(series, ids, start, end) {
    if (!ids.length || ids.some(id => !series[id])) return [];
    const maps = Object.fromEntries(ids.map(id => [id, new Map(series[id].points.map(p => [p.date, p.value]))]));
    const dates = [...maps[ids[0]].keys()].filter(date => (!start || date >= start) && (!end || date <= end)).sort();
    return dates.filter(date => ids.every(id => finite(maps[id].get(date))))
      .map(date => ({ date, ...Object.fromEntries(ids.map(id => [id, maps[id].get(date)])) }));
  }

  function changes(frame, catalog) {
    return frame.slice(1).map((row, i) => ({
      date: row.date, previousDate: frame[i].date,
      ...Object.fromEntries(catalog.map(s => [s.id, s.kind === 'yield'
        ? (row[s.id] - frame[i][s.id]) * 100
        : (row[s.id] / frame[i][s.id] - 1) * 100]))
    }));
  }

  function pairs(x, y) {
    return x.map((value, i) => [value, y[i]]).filter(p => p.every(finite));
  }

  function correlation(x, y) {
    const values = pairs(x, y);
    if (values.length < 3) return null;
    const mx = values.reduce((a, p) => a + p[0], 0) / values.length;
    const my = values.reduce((a, p) => a + p[1], 0) / values.length;
    let xy = 0, xx = 0, yy = 0;
    for (const [a, b] of values) { xy += (a - mx) * (b - my); xx += (a - mx) ** 2; yy += (b - my) ** 2; }
    if (xx <= 1e-20 || yy <= 1e-20) return null;
    return Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy)));
  }

  function regression(x, y) {
    const values = pairs(x, y);
    if (values.length < 3) return null;
    const mx = values.reduce((a, p) => a + p[0], 0) / values.length;
    const my = values.reduce((a, p) => a + p[1], 0) / values.length;
    let xy = 0, xx = 0;
    for (const [a, b] of values) { xy += (a - mx) * (b - my); xx += (a - mx) ** 2; }
    if (xx <= 1e-20) return null;
    const slope = xy / xx;
    return { slope, intercept: my - slope * mx, n: values.length, r: correlation(x, y) };
  }

  function rolling(rows, xId, yId, window) {
    const size = Math.max(3, Math.floor(window));
    return rows.map((row, i) => ({ date: row.date, value: i + 1 < size ? null
      : correlation(rows.slice(i - size + 1, i + 1).map(r => r[xId]), rows.slice(i - size + 1, i + 1).map(r => r[yId])) }));
  }

  // A positive lag correlates yield(t) with equity(t + lag): yield leads equity.
  function lagged(rows, xId, yId, maxLag) {
    const results = [];
    for (let lag = -maxLag; lag <= maxLag; lag++) {
      const values = rows.map((row, i) => [row[xId], rows[i + lag]?.[yId]])
        .filter(p => p.every(finite));
      results.push({ lag, n: values.length, value: correlation(values.map(p => p[0]), values.map(p => p[1])) });
    }
    return results;
  }

  function drawdown(values) {
    let peak = -Infinity, lowest = 0;
    for (const value of values.filter(finite)) { peak = Math.max(peak, value); lowest = Math.min(lowest, (value / peak - 1) * 100); }
    return lowest;
  }

  function summarize(frame, definition) {
    if (frame.length < 2) return null;
    const id = definition.id, first = frame[0][id], last = frame.at(-1)[id], previous = frame.at(-2)[id];
    return { last, first, date: frame.at(-1).date, previousDate: frame.at(-2).date,
      period: definition.kind === 'yield' ? (last - first) * 100 : (last / first - 1) * 100,
      daily: definition.kind === 'yield' ? (last - previous) * 100 : (last / previous - 1) * 100,
      drawdown: definition.kind === 'equity' ? drawdown(frame.map(row => row[id])) : null };
  }

  function curve(series, yields, requestedDate) {
    const available = yields.filter(s => series[s.id]);
    if (!available.length) return { date: null, values: [] };
    const dates = available.flatMap(s => series[s.id].points.filter(p => finite(p.value) && p.date <= requestedDate).map(p => p.date));
    if (!dates.length) return { date: null, values: [] };
    const date = dates.sort().at(-1);
    const values = available.map(s => ({ ...s, value: series[s.id].points.find(p => p.date === date)?.value })).filter(s => finite(s.value));
    return { date, values };
  }

  function toCsv(rows, columns) {
    const escape = v => `"${String(v ?? '').replaceAll('"', '""')}"`;
    return '\uFEFF' + [columns.map(c => escape(c.label)).join(','),
      ...rows.map(row => columns.map(c => escape(finite(row[c.id]) ? Number(row[c.id].toFixed(8)) : (row[c.id] ?? ''))).join(','))].join('\r\n');
  }

  return { finite, align, changes, correlation, regression, rolling, lagged, drawdown, summarize, curve, toCsv };
});
