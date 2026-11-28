const fs = require('node:fs/promises');
const path = require('node:path');
const { SERIES } = require('./catalog.cjs');

function parseCsv(text, id) {
  const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const header = lines.shift().split(',').map(s => s.trim().replace(/^"|"$/g, ''));
  const valueIndex = header.indexOf(id);
  if (valueIndex < 1 || !['observation_date', 'DATE', 'date'].includes(header[0])) throw new Error(`${id} 的資料格式不符預期`);
  const map = new Map();
  for (const line of lines) {
    if (!line.trim()) continue;
    const columns = line.split(',').map(s => s.trim().replace(/^"|"$/g, ''));
    const date = columns[0], raw = columns[valueIndex];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${id} 包含無效日期`);
    let value = null;
    if (raw !== '' && raw !== '.' && raw !== undefined) {
      value = Number(raw);
      if (!Number.isFinite(value)) throw new Error(`${id} 包含無效數值`);
    }
    map.set(date, value);
  }
  const points = [...map].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }));
  if (!points.some(p => p.value !== null)) throw new Error(`${id} 暫時沒有可用資料`);
  return points;
}

async function download(id, fetcher = fetch) {
  if (!SERIES.some(s => s.id === id)) throw new Error('未知的資料序列');
  // One series per download: mixed FRED frequencies otherwise produce a ZIP.
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}`;
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetcher(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`FRED 回應 HTTP ${response.status}`);
      const text = await response.text();
      if (text.length > 10000000) throw new Error('資料檔案過大');
      return parseCsv(text, id);
    } catch (error) { lastError = error; }
    finally { clearTimeout(timeout); }
  }
  throw new Error(`${id} 下載失敗：${lastError.name === 'AbortError' ? '連線逾時' : lastError.message}`);
}

async function readCache(cacheDir, id) {
  try {
    const cached = JSON.parse(await fs.readFile(path.join(cacheDir, `${id}.json`), 'utf8'));
    if (cached.version !== 1 || cached.id !== id || !Array.isArray(cached.points) || !Number.isFinite(Date.parse(cached.retrievedAt))) return null;
    if (!cached.points.length || !cached.points.every(p => /^\d{4}-\d{2}-\d{2}$/.test(p.date) && (p.value === null || Number.isFinite(p.value)))) return null;
    return cached;
  } catch { return null; }
}

async function loadMarketData(cacheDir, options = {}) {
  const { force = false, fetcher = fetch, progress = () => {} } = options;
  await fs.mkdir(cacheDir, { recursive: true });
  const series = {}, errors = [];
  let next = 0, completed = 0;
  const worker = async () => {
    while (next < SERIES.length) {
      const item = SERIES[next++];
      const cached = await readCache(cacheDir, item.id);
      const isRecent = cached && Date.now() - Date.parse(cached.retrievedAt) < 4 * 60 * 60 * 1000;
      let result;
      if (!force && isRecent) result = { ...cached, status: 'cache' };
      else {
        try {
          const points = await download(item.id, fetcher);
          result = { version: 1, id: item.id, points, retrievedAt: new Date().toISOString(), status: 'live' };
          const temp = path.join(cacheDir, `${item.id}.json.tmp`);
          try {
            await fs.writeFile(temp, JSON.stringify(result));
            await fs.rename(temp, path.join(cacheDir, `${item.id}.json`));
          } catch { /* Download remains usable even if cache storage fails. */ }
        } catch (error) {
          errors.push({ id: item.id, message: error.message });
          if (cached) result = { ...cached, status: 'stale' };
        }
      }
      if (result) series[item.id] = result;
      completed++;
      progress({ completed, total: SERIES.length, id: item.id });
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return { catalog: SERIES, series, errors, retrievedAt: new Date().toISOString() };
}

module.exports = { parseCsv, download, readCache, loadMarketData };
