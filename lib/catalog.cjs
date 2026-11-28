const SERIES = [
  { id: 'SP500', name: '標普 500', short: 'S&P 500', kind: 'equity', color: '#7297ff' },
  { id: 'DJIA', name: '道瓊工業指數', short: '道指', kind: 'equity', color: '#e9bd73' },
  { id: 'NASDAQCOM', name: '納斯達克綜合指數', short: '納斯達克', kind: 'equity', color: '#bd9bfb' },
  { id: 'DGS1MO', name: '1 個月美債', short: '1M', kind: 'yield', tenor: 1 / 12, color: '#b6e6de' },
  { id: 'DGS3MO', name: '3 個月美債', short: '3M', kind: 'yield', tenor: 0.25, color: '#89d5c9' },
  { id: 'DGS6MO', name: '6 個月美債', short: '6M', kind: 'yield', tenor: 0.5, color: '#6ac0d6' },
  { id: 'DGS1', name: '1 年期美債', short: '1Y', kind: 'yield', tenor: 1, color: '#47b2b9' },
  { id: 'DGS2', name: '2 年期美債', short: '2Y', kind: 'yield', tenor: 2, color: '#54dfc2' },
  { id: 'DGS3', name: '3 年期美債', short: '3Y', kind: 'yield', tenor: 3, color: '#99d88f' },
  { id: 'DGS5', name: '5 年期美債', short: '5Y', kind: 'yield', tenor: 5, color: '#c4d981' },
  { id: 'DGS7', name: '7 年期美債', short: '7Y', kind: 'yield', tenor: 7, color: '#d9cb91' },
  { id: 'DGS10', name: '10 年期美債', short: '10Y', kind: 'yield', tenor: 10, color: '#f2b86d' },
  { id: 'DGS20', name: '20 年期美債', short: '20Y', kind: 'yield', tenor: 20, color: '#eea58d' },
  { id: 'DGS30', name: '30 年期美債', short: '30Y', kind: 'yield', tenor: 30, color: '#df91b2' }
];
module.exports = { SERIES };
