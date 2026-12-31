import { useState } from 'react';

/** Keeps what the user is typing in this browser, under `key`, until they send it. */
export default function useDraft(key: string): [draft: string, changeDraft: (text: string) => void] {
	const [draft, setDraft] = useState(() => localStorage.getItem(key) ?? '');

	const changeDraft = (text: string) => {
		setDraft(text);
		if (text.trim()) localStorage.setItem(key, text);
		else localStorage.removeItem(key);
	};

	return [draft, changeDraft];
}
