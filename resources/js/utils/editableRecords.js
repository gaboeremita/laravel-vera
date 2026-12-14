/** A saved record as a page edits it: with a React key, collapsed or open, and not saving. */
export const formState = (record, collapsed) => ({ ...record, uid: crypto.randomUUID(), collapsed, saving: false });

/** The records with the changes applied to the one with the given uid. */
export const changed = (records, uid, changes) => records.map((record) => (record.uid === uid ? { ...record, ...changes } : record));
