// Bounded legacy-compatible scan. Cursor advances only through consumed rows.
export async function scanAgentPage(fetchPage, matches, { cursor = null, size = 50, batchSize = 200, isCurrent = () => true } = {}) {
  const rows = [];
  while (isCurrent()) {
    const docs = await fetchPage(cursor, batchSize);
    if (!isCurrent()) return null;
    if (!docs.length) return { rows, cursor, more: false };
    for (let i = 0; i < docs.length; i++) {
      const doc = docs[i];
      if (doc.id === cursor?.id) throw new Error('Queue cursor did not advance');
      cursor = doc;
      const row = { ...doc.data(), id: doc.id };
      if (matches(row)) rows.push(row);
      if (rows.length === size) return { rows, cursor, more: i < docs.length - 1 || docs.length === batchSize };
    }
    if (docs.length < batchSize) return { rows, cursor, more: false };
  }
  return null;
}
export function recordedCallTotals(rows = []) {
  const calls = rows.filter(row => row.source === 'telecalling');
  return { attempts: calls.length, unique: new Set(calls.map(row => row.agentId).filter(Boolean)).size };
}
