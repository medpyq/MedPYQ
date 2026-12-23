export function januaryQuestions(bank) {
  const byId = new Map();
  for (const entries of Object.values(bank || {})) {
    for (const q of Object.values(entries || {})) {
      if (!q || typeof q.q !== 'string' || !/^FMGE2026-JAN-Q\d+$/.test(q.q) ||
        q.year_paper !== '2026 January' || typeof q.stem !== 'string' ||
        !Array.isArray(q.options) || q.options.length < 2 ||
        !/^[A-F]$/.test(q.ans_key || '') || q.ans_key.charCodeAt(0)-65 >= q.options.length) continue;
      if (!byId.has(q.q)) byId.set(q.q,{...q,uid:q.q});
    }
  }
  return [...byId.values()].sort((a,b)=>Number(a.q.split('Q').pop())-Number(b.q.split('Q').pop()));
}
export function dedupeFmgePool(pool) {
  const ids = new Set();
  return pool.filter(q => {
    if (!/^FMGE2026-JAN-Q\d+$/.test(q.q || '')) return true;
    if (ids.has(q.q)) return false;
    ids.add(q.q); return true;
  });
}
