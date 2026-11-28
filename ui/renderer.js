'use strict';
const $ = id => document.getElementById(id);
const R = window.Research;
const state = {
  payload: null, catalog: [], view: 'overview', equities: ['SP500', 'DJIA', 'NASDAQCOM'],
  yields: ['DGS2', 'DGS10', 'DGS30'], primaryYield: 'DGS10', primaryEquity: 'SP500',
  range: '1Y', frame: [], changes: [], page: 0, loading: false
};
const titleMap = {
  overview: ['股市與利率走勢', '把三大指數與美債收益率放在同一段時間觀察。'],
  relations: ['探索市場之間的關聯', '觀察收益率變動與股市報酬的關係，以及它如何隨時間改變。'],
  curve: ['美債收益率曲線', '由短到長比較 11 個年期，追蹤曲線形狀與利差。'],
  data: ['查看每一筆研究數據', '檢查共同觀測日期、數據完整度，並匯出你的研究樣本。']
};
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const format = (value, decimals = 2) => R.finite(value) ? value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : '—';
const signed = (value, decimals = 2) => R.finite(value) ? `${value >= 0 ? '+' : '−'}${format(Math.abs(value), decimals)}` : '—';
const tone = value => value >= 0 ? 'positive' : 'negative';
const def = id => state.catalog.find(s => s.id === id);
const selectedIds = () => [...state.equities, ...state.yields];
const selectedDefs = () => selectedIds().map(def).filter(Boolean);
const escapeHtml = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
let toastTimer;

function toast(message) {
  $('toast').textContent = message; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4500);
}

function emptyChart(id, title, detail = '') {
  if ($(id)._fullLayout) Plotly.purge(id);
  $(id).innerHTML = `<div class="chart-placeholder"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(detail)}</span></div>`;
}

function baseLayout(extra = {}) {
  return {
    paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
    font: { family: '-apple-system, BlinkMacSystemFont, PingFang TC, sans-serif', color: '#879dbc', size: 10 },
    margin: { l: 64, r: 30, t: 35, b: 47 },
    xaxis: { gridcolor: '#253348', zerolinecolor: '#4b617f', showline: false, tickfont: { size: 9 }, nticks: 7 },
    yaxis: { gridcolor: '#253348', zerolinecolor: '#4b617f', showline: false, tickfont: { size: 9 }, title: { font: { size: 9 }, standoff: 12 } },
    legend: { orientation: 'h', x: 0, y: 1.13, font: { size: 9 }, bgcolor: 'transparent', traceorder: 'normal' },
    hovermode: 'x unified', hoverlabel: { bgcolor: '#23334b', bordercolor: '#4d6484', font: { color: '#dbe8fa', size: 11 } },
    ...extra
  };
}

function plot(id, traces, layout = {}) {
  const element = $(id);
  if (!element._fullLayout) element.innerHTML = '';
  return Plotly.react(element, traces, baseLayout(layout), {
    responsive: true, displaylogo: false, scrollZoom: false,
    modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d', 'sendChartToCloud'],
    toImageButtonOptions: { format: 'png', filename: `treasury-equity-${id}`, scale: 2 }
  }).catch(error => { console.error(error); emptyChart(id, '圖表暫時無法顯示', error.message); });
}

function buildSelectors() {
  const available = id => Boolean(state.payload.series[id]);
  $('equity-select').innerHTML = state.catalog.filter(s => s.kind === 'equity').map(s =>
    `<label class="equity-choice"><i class="legend-dot" style="background:${s.color}"></i><span>${s.short}</span><input type="checkbox" data-equity="${s.id}" ${state.equities.includes(s.id) ? 'checked' : ''} ${available(s.id) ? '' : 'disabled'} aria-label="選擇${s.name}"></label>`).join('');
  $('yield-select').innerHTML = state.catalog.filter(s => s.kind === 'yield').map(s =>
    `<button class="yield-chip ${state.yields.includes(s.id) ? 'selected' : ''}" data-yield="${s.id}" aria-pressed="${state.yields.includes(s.id)}" title="${s.name}" ${available(s.id) ? '' : 'disabled'}>${s.short}</button>`).join('');
  const options = ids => ids.map(id => `<option value="${id}">${def(id).name}</option>`).join('');
  $('research-yield').innerHTML = options(state.yields);
  $('research-equity').innerHTML = options(state.equities);
  if (!state.yields.includes(state.primaryYield)) state.primaryYield = state.yields[0];
  if (!state.equities.includes(state.primaryEquity)) state.primaryEquity = state.equities[0];
  $('research-yield').value = state.primaryYield || '';
  $('research-equity').value = state.primaryEquity || '';
}

function applyRange(range) {
  state.range = range;
  const end = today();
  const date = new Date(`${end}T12:00:00Z`);
  if (range.endsWith('M')) date.setUTCMonth(date.getUTCMonth() - Number(range.slice(0, -1)));
  else if (range.endsWith('Y')) date.setUTCFullYear(date.getUTCFullYear() - Number(range.slice(0, -1)));
  $('start-date').value = range === 'ALL' ? '1962-01-01' : date.toISOString().slice(0, 10);
  $('end-date').value = end;
  updateRangeButtons();
  render();
}

function updateRangeButtons() {
  document.querySelectorAll('[data-range]').forEach(button => button.classList.toggle('active', button.dataset.range === state.range));
}

function renderNotice(messages) {
  $('notice').hidden = !messages.length;
  $('notice').textContent = messages.join('　');
}

function prepareFrame() {
  const start = $('start-date').value, end = $('end-date').value;
  const invalidDate = !start || !end || start > end;
  state.frame = invalidDate ? [] : R.align(state.payload.series, selectedIds(), start, end);
  state.changes = R.changes(state.frame, selectedDefs());
  const messages = [];
  const stale = Object.values(state.payload.series).filter(s => s.status === 'stale');
  const missing = state.payload.errors.filter(e => !state.payload.series[e.id]);
  if (stale.length) messages.push(`${stale.length} 個序列更新失敗，正在使用本機快取。請到「數據明細」查看快取日期。`);
  if (missing.length) messages.push(`${missing.map(e => def(e.id)?.short || e.id).join('、')} 未能下載，暫時無法選擇。可按「更新資料」重試。`);
  if (invalidDate && state.view !== 'curve') messages.push('請設定有效的開始及結束日期，開始日期須早於或等於結束日期。');
  else if (state.frame.length < 2 && state.view !== 'curve') messages.push('選定期間沒有足夠的共同資料。請擴大日期範圍，或調整研究標的。');
  else if (state.frame.length >= 2) {
    const first = state.frame[0].date, last = state.frame.at(-1).date;
    $('coverage').textContent = `${first} → ${last}　·　${format(state.frame.length, 0)} 個共同觀測日`;
    $('as-of').textContent = `共同資料截至 ${last}`;
    if (state.view !== 'curve' && Date.parse(first) - Date.parse(start) > 10 * 86400000) messages.push('部分序列的歷史較短，已使用實際共同可用期間；標普 500 與道指約有 10 年資料。');
    if (state.view !== 'curve' && state.changes.length < 30) messages.push('樣本少於 30 個變化區間，關聯結果可能較不穩定。');
  }
  if (state.frame.length < 2) { $('coverage').textContent = '沒有足夠的共同觀測日期'; $('as-of').textContent = '尚無可比較的資料'; }
  renderNotice(messages);
  $('export-button').disabled = state.view !== 'curve' && state.frame.length < 2;
  const all = Object.values(state.payload.series);
  const hasData = all.length > 0;
  $('connection-text').textContent = stale.length ? 'FRED · 部分快取資料' : hasData ? 'FRED · 資料已就緒' : 'FRED · 連線失敗';
  $('connection-dot').classList.toggle('stale', stale.length > 0 || !hasData);
  $('sample-footer').textContent = `共同日期對齊 · 不補缺值 · ${state.changes.length} 個變化區間`;
}

function render() {
  if (!state.payload) return;
  prepareFrame();
  if (state.view === 'overview') renderOverview();
  if (state.view === 'relations') renderRelations();
  if (state.view === 'curve') renderCurve();
  if (state.view === 'data') renderData();
}

function metricCard(s) {
  const summary = R.summarize(state.frame, s);
  const unit = s.kind === 'yield' ? 'bp' : '%';
  const value = summary ? format(summary.last, s.kind === 'yield' ? 2 : 2) : '—';
  const period = summary ? `${signed(summary.period)} ${unit}` : '—';
  const title = s.kind === 'yield' ? `${s.name}收益率` : s.short;
  return `<article class="metric-card" style="--card-color:${s.color}"><div class="metric-title"><i class="legend-dot" style="background:${s.color}"></i>${title}<span class="metric-code">${s.id}</span></div><div class="metric-value">${value}${s.kind === 'yield' ? '<small>%</small>' : ''}</div><div class="metric-detail"><span class="metric-period ${summary ? tone(summary.period) : ''}">${period} <span style="color:#687c9a">本期</span></span><span>${summary ? `前期 ${signed(summary.daily)} ${unit}` : '等待資料'}</span></div></article>`;
}

function renderOverview() {
  const cards = [...state.equities, state.primaryYield].map(def).filter(Boolean);
  $('metric-cards').style.gridTemplateColumns = `repeat(${Math.max(1, cards.length)}, minmax(0, 1fr))`;
  $('metric-cards').innerHTML = cards.map(metricCard).join('');
  const frame = state.frame, dates = frame.map(r => r.date);
  if (frame.length < 2) {
    emptyChart('overview-chart', '沒有足夠的共同資料', '請檢查日期範圍或網絡連線。');
    emptyChart('spread-chart', '暫無利差資料');
    $('overview-correlations').innerHTML = '<span class="control-note">尚無可計算的樣本</span>';
    return;
  }
  const traces = [];
  for (const id of state.equities) {
    const s = def(id), values = frame.map(r => r[id] / frame[0][id] * 100);
    traces.push({ x: dates, y: values, type: 'scatter', mode: 'lines', name: s.short, line: { color: s.color, width: 2 }, hovertemplate: '%{y:.2f}<extra>%{fullData.name}</extra>' });
    if ($('moving-average').checked) traces.push({ x: dates, y: values.map((_, i) => i < 19 ? null : values.slice(i - 19, i + 1).reduce((a, v) => a + v, 0) / 20), type: 'scatter', mode: 'lines', name: `${s.short} 20期均線`, showlegend: false, line: { color: s.color, width: 1, dash: 'dot' }, opacity: 0.7 });
  }
  const isChange = $('yield-display').value === 'change';
  for (const id of state.yields) {
    const s = def(id);
    traces.push({ x: dates, y: frame.map(r => isChange ? (r[id] - frame[0][id]) * 100 : r[id]), xaxis: 'x2', yaxis: 'y2', type: 'scatter', mode: 'lines', name: `${s.short} 美債`, line: { color: s.color, width: 1.8 }, hovertemplate: `%{y:.2f} ${isChange ? 'bp' : '%'}<extra>%{fullData.name}</extra>` });
  }
  plot('overview-chart', traces, {
    margin: { l: 65, r: 30, t: 45, b: 42 }, legend: { orientation: 'h', x: 0, y: 1.12, font: { size: 9 } },
    xaxis: { domain: [0, 1], anchor: 'y', showticklabels: false, gridcolor: '#243146', matches: 'x2' },
    yaxis: { domain: [0.49, 1], title: { text: '指數（期初 = 100）', font: { size: 9 } }, gridcolor: '#253348', zeroline: false },
    xaxis2: { domain: [0, 1], anchor: 'y2', tickfont: { size: 9 }, nticks: 7, gridcolor: '#253348' },
    yaxis2: { domain: [0, 0.33], title: { text: isChange ? '收益率變化（bp）' : '收益率（%）', font: { size: 9 } }, gridcolor: '#253348', zerolinecolor: '#50627c' },
    annotations: [{ x: 0, y: 0.405, xref: 'paper', yref: 'paper', text: '美債收益率', showarrow: false, xanchor: 'left', font: { color: '#758fb1', size: 10 } }]
  });
  const yId = state.primaryYield;
  $('overview-relation-label').textContent = def(yId) ? `${def(yId).name}變動 × 指數報酬率` : '未能取得美債資料';
  $('overview-correlations').innerHTML = state.equities.map(id => {
    const r = R.correlation(state.changes.map(row => row[yId]), state.changes.map(row => row[id]));
    const value = r ?? 0, width = Math.abs(value) * 50, left = value < 0 ? 50 - width : 50;
    return `<div class="correlation-row"><span>${def(id).short}</span><div class="correlation-track"><b style="width:${width}%;left:${left}%;background:${value >= 0 ? '#54dfc2' : '#f08c97'}"></b></div><strong class="${r === null ? '' : tone(r)}">${r === null ? '—' : signed(r, 3)}</strong></div>`;
  }).join('');
  const spreadFrame = R.align(state.payload.series, ['DGS2', 'DGS10'], frame[0].date, frame.at(-1).date);
  if (spreadFrame.length < 2) emptyChart('spread-chart', '2 年或 10 年資料暫缺');
  else plot('spread-chart', [{ x: spreadFrame.map(r => r.date), y: spreadFrame.map(r => (r.DGS10 - r.DGS2) * 100), type: 'scatter', mode: 'lines', name: '10Y − 2Y', line: { color: '#54dfc2', width: 1.5 }, fill: 'tozeroy', fillcolor: '#54dfc212', hovertemplate: '%{y:.1f} bp<extra>10Y − 2Y</extra>' }], { margin: { l: 48, r: 20, t: 20, b: 30 }, showlegend: false, yaxis: { gridcolor: '#253348', zerolinecolor: '#7587a0', ticksuffix: ' bp', tickfont: { size: 8 } }, xaxis: { nticks: 4, gridcolor: '#253348', tickfont: { size: 8 } } });
}

function stat(title, value, detail, className = '') {
  return `<article class="research-stat"><span>${title}</span><strong class="${className}">${value}</strong><small>${escapeHtml(detail)}</small></article>`;
}

function renderRelations() {
  const rows = state.changes, yId = state.primaryYield, eId = state.primaryEquity;
  const x = rows.map(r => r[yId]), y = rows.map(r => r[eId]);
  const r = R.correlation(x, y), fit = R.regression(x, y);
  const lag = R.lagged(rows, yId, eId, Math.min(20, Math.max(0, rows.length - 3)));
  const best = lag.filter(l => R.finite(l.value)).sort((a, b) => Math.abs(b.value) - Math.abs(a.value) || Math.abs(a.lag) - Math.abs(b.lag))[0];
  const bestLabel = best ? best.lag === 0 ? '同期間' : best.lag > 0 ? `利率先 ${best.lag} 期` : `指數先 ${-best.lag} 期` : '—';
  $('relation-metrics').innerHTML = stat('同期間 Pearson 相關係數', r === null ? '—' : signed(r, 3), `${rows.length} 個共同變化區間`, r === null ? '' : tone(r)) + stat('回歸斜率', fit ? `${signed(fit.slope, 4)}%` : '—', '每 1 bp 利率變動對應的指數報酬率') + stat('絕對相關最強的位移', bestLabel, best ? `r = ${signed(best.value, 3)} · n = ${best.n} · 探索結果` : '至少需要 3 個變化區間');
  if (!yId || !eId || rows.length < 3) {
    ['rolling-chart', 'scatter-chart', 'lag-chart', 'matrix-chart'].forEach(id => emptyChart(id, '沒有足夠樣本', '至少需要 3 個共同變化區間。'));
    return;
  }
  const windowSize = Number($('rolling-window').value);
  $('rolling-description').textContent = `${def(yId).name} × ${def(eId).short}；每點使用前 ${windowSize} 個共同變化區間。`;
  const rolling = R.rolling(rows, yId, eId, windowSize);
  if (rows.length < windowSize) emptyChart('rolling-chart', `此視窗需要 ${windowSize} 個變化區間`, `目前有 ${rows.length} 個。請縮短視窗或擴大日期範圍。`);
  else plot('rolling-chart', [{ x: rolling.map(r => r.date), y: rolling.map(r => r.value), mode: 'lines', type: 'scatter', name: 'Pearson r', line: { color: '#54dfc2', width: 1.8 }, hovertemplate: 'r = %{y:.3f}<extra></extra>' }], { showlegend: false, yaxis: { range: [-1.05, 1.05], tickvals: [-1, -.5, 0, .5, 1], gridcolor: '#253348', zerolinecolor: '#6a7e9a', title: { text: '相關係數 r', font: { size: 9 } } } });
  const scatter = [{ x, y, customdata: rows.map(r => [r.previousDate, r.date]), mode: 'markers', type: 'scatter', name: '變化區間', marker: { color: def(eId).color, size: 5, opacity: 0.55 }, hovertemplate: '%{customdata[0]} → %{customdata[1]}<br>利率 %{x:.2f} bp<br>指數 %{y:.3f}%<extra></extra>' }];
  if (fit) {
    const extent = [Math.min(...x), Math.max(...x)];
    scatter.push({ x: extent, y: extent.map(v => fit.intercept + fit.slope * v), mode: 'lines', type: 'scatter', name: 'OLS 回歸', line: { color: '#54dfc2', width: 1.5, dash: 'dash' } });
  }
  plot('scatter-chart', scatter, { margin: { l: 57, r: 22, t: 34, b: 50 }, hovermode: 'closest', xaxis: { title: { text: `${def(yId).short} 收益率變動（bp）`, font: { size: 9 } }, gridcolor: '#253348', zerolinecolor: '#637c9a' }, yaxis: { title: { text: `${def(eId).short} 報酬率（%）`, font: { size: 9 } }, gridcolor: '#253348', zerolinecolor: '#637c9a' }, legend: { orientation: 'h', x: 0, y: 1.14, font: { size: 9 } } });
  plot('lag-chart', [{ x: lag.map(l => l.lag), y: lag.map(l => l.value), customdata: lag.map(l => l.n), type: 'bar', name: 'Pearson r', marker: { color: lag.map(l => l.lag === best?.lag ? '#54dfc2' : '#51678b') }, hovertemplate: '位移 %{x} 個共同區間<br>r = %{y:.3f}<br>n = %{customdata}<extra></extra>' }], { margin: { l: 48, r: 20, t: 20, b: 50 }, showlegend: false, hovermode: 'closest', xaxis: { title: { text: '← 指數在前　　位移（期）　　利率在前 →', font: { size: 9 } }, gridcolor: '#253348', zerolinecolor: '#7586a0', dtick: lag.length > 21 ? 10 : 5 }, yaxis: { range: [-1, 1], gridcolor: '#253348', zerolinecolor: '#60728c', title: { text: 'r', font: { size: 9 } } } });
  const definitions = selectedDefs();
  const matrix = definitions.map(a => definitions.map(b => R.correlation(rows.map(r => r[a.id]), rows.map(r => r[b.id]))));
  plot('matrix-chart', [{ type: 'heatmap', x: definitions.map(s => s.kind === 'yield' ? `${s.short} 美債` : s.short), y: definitions.map(s => s.kind === 'yield' ? `${s.short} 美債` : s.short), z: matrix, zmin: -1, zmax: 1, zmid: 0, colorscale: [[0, '#a65270'], [0.5, '#1f2d42'], [1, '#389d89']], text: matrix.map(row => row.map(v => v === null ? '—' : v.toFixed(2))), texttemplate: '%{text}', textfont: { size: definitions.length > 10 ? 9 : 11, color: '#d4e3f6' }, xgap: 3, ygap: 3, hovertemplate: '%{x} × %{y}<br>r = %{z:.3f}<extra></extra>', colorbar: { thickness: 9, len: 0.8, tickfont: { size: 9 } } }], { margin: { l: 105, r: 50, t: 15, b: 62 }, hovermode: 'closest', xaxis: { tickfont: { size: 9 }, tickangle: definitions.length > 8 ? -30 : 0, gridcolor: 'transparent' }, yaxis: { autorange: 'reversed', tickfont: { size: 9 }, gridcolor: 'transparent' } });
}

function currentCurves() {
  const yields = state.catalog.filter(s => s.kind === 'yield');
  return [R.curve(state.payload.series, yields, $('curve-date').value), R.curve(state.payload.series, yields, $('curve-compare').value)];
}

function renderCurve() {
  const [current, previous] = currentCurves();
  $('as-of').textContent = current.date ? `曲線資料截至 ${current.date}` : '尚無曲線資料';
  $('sample-footer').textContent = '基準名義收益率 · 所有年期使用同一資料日期';
  const lookup = id => current.values.find(s => s.id === id)?.value;
  const spread = R.finite(lookup('DGS10')) && R.finite(lookup('DGS2')) ? (lookup('DGS10') - lookup('DGS2')) * 100 : null;
  const shortSpread = R.finite(lookup('DGS10')) && R.finite(lookup('DGS3MO')) ? (lookup('DGS10') - lookup('DGS3MO')) * 100 : null;
  $('curve-metrics').innerHTML = stat('10 年 − 2 年利差', `${signed(spread, 1)} bp`, spread === null ? '缺少對應年期' : spread < 0 ? '長短期利率倒掛' : '長期利率高於短期', spread === null ? '' : tone(spread)) + stat('10 年 − 3 個月利差', `${signed(shortSpread, 1)} bp`, current.date ? `實際觀察日期 ${current.date}` : '尚無資料', shortSpread === null ? '' : tone(shortSpread)) + stat('曲線觀測', `${current.values.length} / 11`, previous.date ? `與 ${previous.date} 比較` : '比較日期沒有足夠資料');
  $('curve-description').textContent = current.date ? `實際觀察 ${current.date}　／　比較 ${previous.date || '沒有資料'}；橫軸按年期排列。` : '所選日期沒有收益率資料。';
  $('export-button').disabled = !current.values.length;
  if (!current.values.length) { emptyChart('curve-chart', '該日期沒有可用曲線', '請選擇較新的日期。'); $('curve-table').innerHTML = ''; return; }
  const trace = (curve, color, dash) => ({ x: curve.values.map(s => s.short), y: curve.values.map(s => s.value), mode: 'lines+markers', type: 'scatter', name: curve.date, line: { color, width: dash ? 1.6 : 2.2, dash: dash || 'solid', shape: 'linear' }, marker: { size: 6, color }, hovertemplate: '%{x}<br>%{y:.2f}%<extra>%{fullData.name}</extra>' });
  const traces = [trace(current, '#54dfc2')];
  if (previous.values.length) traces.push(trace(previous, '#8394b6', 'dot'));
  plot('curve-chart', traces, { xaxis: { type: 'category', categoryorder: 'array', categoryarray: state.catalog.filter(s => s.kind === 'yield').map(s => s.short), gridcolor: '#253348', title: { text: '到期年期（等距排列）', font: { size: 10 } } }, yaxis: { ticksuffix: '%', gridcolor: '#253348', title: { text: '名義收益率（%）', font: { size: 10 } }, zeroline: false }, legend: { orientation: 'h', x: 0, y: 1.12, font: { size: 10 } } });
  const rows = current.values.map(s => {
    const prev = previous.values.find(p => p.id === s.id)?.value;
    const delta = R.finite(prev) ? (s.value - prev) * 100 : null;
    return `<tr><td>${s.name}</td><td>${s.id}</td><td>${format(s.value)}%</td><td>${format(prev)}${R.finite(prev) ? '%' : ''}</td><td class="${R.finite(delta) ? tone(delta) : ''}">${signed(delta, 1)}${R.finite(delta) ? ' bp' : ''}</td></tr>`;
  }).join('');
  $('curve-table').innerHTML = `<table><thead><tr><th>年期</th><th>序列</th><th>${current.date}</th><th>${previous.date || '比較日期'}</th><th>收益率變化</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function dataRows() {
  return $('data-mode').value === 'changes' ? state.changes : state.frame;
}

function renderData() {
  const definitions = selectedDefs(), rows = [...dataRows()].reverse();
  const isChange = $('data-mode').value === 'changes';
  const pages = Math.max(1, Math.ceil(rows.length / 20));
  state.page = Math.min(state.page, pages - 1);
  $('page-label').textContent = `${state.page + 1} / ${pages}`;
  $('page-prev').disabled = state.page === 0;
  $('page-next').disabled = state.page >= pages - 1;
  $('data-description').textContent = `${rows.length} 筆資料，每頁 20 筆；最近日期在前。`;
  const headers = `<th>日期</th>${isChange ? '<th>前一共同日期</th>' : ''}` + definitions.map(s => `<th>${s.short} (${s.kind === 'yield' ? isChange ? 'bp' : '%' : isChange ? '%' : '點'})</th>`).join('');
  const body = rows.slice(state.page * 20, (state.page + 1) * 20).map(row => `<tr><td>${row.date}</td>${isChange ? `<td>${row.previousDate}</td>` : ''}${definitions.map(s => `<td class="${isChange ? tone(row[s.id]) : ''}">${isChange ? signed(row[s.id], 3) : format(row[s.id], s.kind === 'yield' ? 2 : 2)}</td>`).join('')}</tr>`).join('');
  $('data-table').innerHTML = `<table><thead><tr>${headers}</tr></thead><tbody>${body || `<tr><td colspan="${definitions.length + 2}">選定期間沒有資料。</td></tr>`}</tbody></table>`;
  $('source-table').innerHTML = `<table><thead><tr><th>序列 / 官方來源</th><th>最早有效觀測</th><th>最新有效觀測</th><th>最近下載（香港時間）</th><th>狀態</th></tr></thead><tbody>${state.catalog.map(s => {
    const data = state.payload.series[s.id];
    const valid = data?.points.filter(p => R.finite(p.value)) || [];
    const status = data?.status === 'live' ? '已更新' : data?.status === 'cache' ? '本機快取' : data?.status === 'stale' ? '更新失敗 · 快取' : '未能下載';
    const date = data ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Hong_Kong', dateStyle: 'short', timeStyle: 'short', hour12: false }).format(new Date(data.retrievedAt)) : '—';
    return `<tr><td><button data-source="${s.id}" class="table-source-button">${s.name} · ${s.id} ↗</button></td><td>${valid[0]?.date || '—'}</td><td>${valid.at(-1)?.date || '—'}</td><td>${date}</td><td><span class="status-pill ${!data || data.status === 'stale' ? 'stale' : ''}">${status}</span></td></tr>`;
  }).join('')}</tbody></table>`;
}

function navigate(view) {
  state.view = view;
  document.querySelector('.range-bar').hidden = view === 'curve';
  document.querySelector('.coverage-row').hidden = view === 'curve';
  document.querySelectorAll('[data-view]').forEach(button => button.classList.toggle('active', button.dataset.view === view));
  document.querySelectorAll('.view').forEach(section => section.classList.toggle('active', section.id === `view-${view}`));
  $('page-title').textContent = titleMap[view][0]; $('page-subtitle').textContent = titleMap[view][1];
  window.scrollTo({ top: 0, behavior: 'instant' });
  render();
}

async function loadData(force = false) {
  if (state.loading) return;
  state.loading = true;
  $('refresh-button').disabled = true;
  $('loading-overlay').hidden = false;
  $('loading-label').textContent = force ? '正在更新 FRED 資料…' : '正在下載免費歷史資料…';
  try {
    const payload = await window.desktop.loadData(force);
    state.payload = payload; state.catalog = payload.catalog;
    state.equities = state.equities.filter(id => payload.series[id]);
    state.yields = state.yields.filter(id => payload.series[id]);
    if (!state.equities.length) state.equities = state.catalog.filter(s => s.kind === 'equity' && payload.series[s.id]).map(s => s.id);
    if (!state.yields.length) state.yields = state.catalog.filter(s => s.kind === 'yield' && payload.series[s.id]).slice(0, 1).map(s => s.id);
    buildSelectors();
    if (!$('curve-date').value) {
      $('curve-date').value = today();
      const compare = new Date(`${today()}T12:00:00Z`); compare.setUTCMonth(compare.getUTCMonth() - 1);
      $('curve-compare').value = compare.toISOString().slice(0, 10);
    }
    render();
    if (force) toast(payload.errors.length ? '部分資料未能更新，請查看數據狀態。' : '市場資料已更新。');
  } catch (error) {
    renderNotice([`無法載入資料：${error.message}。請按「更新資料」重試。`]);
    $('connection-text').textContent = 'FRED · 連線失敗';
    $('connection-dot').classList.add('stale');
    if (!state.payload) emptyChart('overview-chart', '無法下載市場資料', '請確認網絡連線，然後按「更新資料」。');
  } finally {
    state.loading = false; $('loading-overlay').hidden = true; $('refresh-button').disabled = false;
  }
}

async function exportData() {
  if (!state.payload) return;
  let rows, columns, suffix;
  if (state.view === 'curve') {
    const [current, previous] = currentCurves();
    rows = current.values.map(s => {
      const prior = previous.values.find(p => p.id === s.id)?.value;
      return { series: s.id, tenor: s.short, currentDate: current.date, comparisonDate: previous.date || '', current: s.value, comparison: prior ?? '', change: R.finite(prior) ? (s.value - prior) * 100 : '' };
    });
    columns = [{ id: 'series', label: 'FRED 序列' }, { id: 'tenor', label: '年期' }, { id: 'currentDate', label: '觀察日期' }, { id: 'comparisonDate', label: '比較日期' }, { id: 'current', label: '觀察收益率 (%)' }, { id: 'comparison', label: '比較收益率 (%)' }, { id: 'change', label: '收益率變化 (bp)' }];
    suffix = 'yield-curve';
  } else {
    const useChanges = state.view === 'relations' || (state.view === 'data' && $('data-mode').value === 'changes');
    rows = useChanges ? state.changes : state.frame;
    columns = [{ id: 'date', label: '觀測日期' }, ...(useChanges ? [{ id: 'previousDate', label: '前一共同觀測日期' }] : []), ...selectedDefs().map(s => ({ id: s.id, label: `${s.name} ${s.id} (${s.kind === 'yield' ? useChanges ? 'bp' : '%' : useChanges ? '報酬率 %' : '收市點數'})` }))];
    suffix = useChanges ? 'changes' : 'levels';
  }
  if (!rows?.length) return toast('目前沒有資料可匯出。');
  try {
    const result = await window.desktop.exportFile(R.toCsv(rows, columns), `treasury-equity-${suffix}-${today()}.csv`);
    if (!result.canceled) toast(`已匯出 ${rows.length} 筆資料：${result.filename}`);
  } catch (error) { toast(`匯出失敗：${error.message}`); }
}

document.addEventListener('click', event => {
  const nav = event.target.closest('[data-view]');
  if (nav) navigate(nav.dataset.view);
  const range = event.target.closest('[data-range]');
  if (range) { state.page = 0; applyRange(range.dataset.range); }
  const yieldButton = event.target.closest('[data-yield]');
  if (yieldButton && !yieldButton.disabled) {
    const id = yieldButton.dataset.yield;
    if (state.yields.includes(id)) {
      if (state.yields.length === 1) return toast('請保留至少一個美債年期。');
      state.yields = state.yields.filter(value => value !== id);
    } else state.yields.push(id);
    state.yields.sort((a, b) => def(a).tenor - def(b).tenor);
    state.page = 0; buildSelectors(); render();
  }
  const source = event.target.closest('[data-source]');
  if (source) window.desktop.openSource(source.dataset.source).catch(error => toast(error.message));
});

$('equity-select').addEventListener('change', event => {
  const id = event.target.dataset.equity;
  if (!id) return;
  if (!event.target.checked && state.equities.length === 1) { event.target.checked = true; return toast('請保留至少一個指數。'); }
  if (event.target.checked) state.equities.push(id); else state.equities = state.equities.filter(value => value !== id);
  state.equities.sort((a, b) => state.catalog.findIndex(s => s.id === a) - state.catalog.findIndex(s => s.id === b));
  state.page = 0; buildSelectors(); render();
});

for (const id of ['start-date', 'end-date']) $(id).addEventListener('change', () => { state.range = 'CUSTOM'; state.page = 0; updateRangeButtons(); render(); });
for (const id of ['moving-average', 'yield-display', 'rolling-window', 'curve-date', 'curve-compare']) $(id).addEventListener('change', render);
$('research-yield').addEventListener('change', () => { state.primaryYield = $('research-yield').value; render(); });
$('research-equity').addEventListener('change', () => { state.primaryEquity = $('research-equity').value; render(); });
$('data-mode').addEventListener('change', () => { state.page = 0; render(); });
$('refresh-button').addEventListener('click', () => loadData(true));
$('export-button').addEventListener('click', exportData);
$('explore-relations').addEventListener('click', () => navigate('relations'));
$('page-prev').addEventListener('click', () => { state.page = Math.max(0, state.page - 1); renderData(); });
$('page-next').addEventListener('click', () => { state.page++; renderData(); });
$('method-button').addEventListener('click', () => $('method-dialog').showModal());
$('close-dialog').addEventListener('click', () => $('method-dialog').close());
$('method-dialog').addEventListener('click', event => { if (event.target === $('method-dialog')) { const rect = $('method-dialog').getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) $('method-dialog').close(); } });
window.desktop.onProgress(value => { $('loading-label').textContent = `正在${state.payload ? '更新' : '下載'}資料 ${value.completed} / ${value.total}　·　${value.id}`; });
window.addEventListener('resize', () => document.querySelectorAll('.view.active .js-plotly-plot').forEach(element => Plotly.Plots.resize(element)));

applyRange('1Y');
loadData();
