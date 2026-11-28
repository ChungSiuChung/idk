const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { parseCsv, loadMarketData, download } = require('../lib/fred.cjs');
const { SERIES } = require('../lib/catalog.cjs');

test('CSV parser preserves holiday nulls, sorts dates, and never turns blanks into zero', () => {
  const values = parseCsv('\uFEFFobservation_date,DGS10\r\n2026-10-06,4.1\r\n2026-10-05,\r\n2026-10-02,.\r\n2026-10-01,4\r\n', 'DGS10');
  assert.deepEqual(values, [{ date: '2026-10-01', value: 4 }, { date: '2026-10-02', value: null }, { date: '2026-10-05', value: null }, { date: '2026-10-06', value: 4.1 }]);
});

test('unexpected server content and malformed values are rejected', () => {
  assert.throws(() => parseCsv('<html>Unavailable</html>', 'DGS10'));
  assert.throws(() => parseCsv('observation_date,DGS10\n2026-10-06,nope', 'DGS10'));
  assert.throws(() => parseCsv('observation_date,DGS10\n2026-10-06,', 'DGS10'));
});

test('only the known FRED catalog can be requested', async () => {
  await assert.rejects(() => download('../../other'), /未知/);
});

test('offline fallback retains download timestamps and marks data stale; absent cache stays absent', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'treasury-equity-test-'));
  const retrievedAt = '2026-01-01T00:00:00.000Z';
  await fs.writeFile(path.join(dir, 'DGS10.json'), JSON.stringify({ version: 1, id: 'DGS10', retrievedAt, points: [{ date: '2025-12-31', value: 4.2 }] }));
  try {
    const result = await loadMarketData(dir, { force: true, fetcher: async () => { throw new Error('offline'); } });
    assert.equal(result.series.DGS10.status, 'stale');
    assert.equal(result.series.DGS10.retrievedAt, retrievedAt);
    assert.equal(result.series.SP500, undefined);
    assert.equal(result.errors.length, SERIES.length);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test('a fresh cache avoids repeat network requests', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'treasury-equity-test-'));
  let requests = 0;
  try {
    const fetcher = async url => {
      requests++;
      const id = new URL(url).searchParams.get('id');
      return { ok: true, text: async () => `observation_date,${id}\n2026-10-06,4.2` };
    };
    await loadMarketData(dir, { fetcher });
    const firstRequests = requests;
    const result = await loadMarketData(dir, { fetcher });
    assert.equal(firstRequests, SERIES.length); assert.equal(requests, firstRequests);
    assert.ok(Object.values(result.series).every(series => series.status === 'cache'));
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
