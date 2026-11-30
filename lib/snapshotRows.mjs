/** Per-subscription projection. Reuse unchanged document objects, preserving
 * Firestore query order and correctly handling deletes and reordered rows. */
export function createSnapshotRows() {
  let rows = new Map();
  let initialized = false;
  const project = doc => ({ ...doc.data(), id: doc.id });
  return snapshot => {
    if (!initialized) {
      rows = new Map(snapshot.docs.map(doc => [doc.id, project(doc)]));
      initialized = true;
    } else {
      for (const change of snapshot.docChanges()) {
        if (change.type === 'removed') rows.delete(change.doc.id);
        else rows.set(change.doc.id, project(change.doc));
      }
    }
    return snapshot.docs.map(doc => rows.get(doc.id) || project(doc));
  };
}
