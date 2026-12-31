interface FormState {
	uid: string;
	collapsed: boolean;
	saving: boolean;
}

export type Editable<Record> = Record & FormState;

/** A saved record as a page edits it: with a React key, collapsed or open, and not saving. */
export const formState = <Record extends object>(record: Record, collapsed: boolean): Editable<Record> => ({ ...record, uid: crypto.randomUUID(), collapsed, saving: false });

/** The records with the changes applied to the one with the given uid. */
export const changed = <Record extends { uid: string }>(records: Record[], uid: string, changes: Partial<Record>): Record[] => records.map((record) => (record.uid === uid ? { ...record, ...changes } : record));
