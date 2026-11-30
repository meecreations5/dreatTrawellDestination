/** Read a complete legacy-compatible result in bounded requests. This is not
 * an indexed substring search; the caller still receives all matching rows.
 * Cancellation prevents stale requests from publishing after a session change. */
export async function readCursorPages(fetchPage, { pageSize = 200, isCurrent = () => true } = {}) {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error('Invalid page size');
  const records = new Map();
  let cursor;
  while (isCurrent()) {
    const docs = await fetchPage(cursor, pageSize);
    if (!isCurrent()) return null;
    for (const doc of docs) records.set(doc.id, doc);
    if (docs.length < pageSize) return [...records.values()];
    const next = docs.at(-1);
    if (!next || next.id === cursor?.id) throw new Error('Cursor did not advance');
    cursor = next;
  }
  return null;
}
