import { useState } from 'react';

/** Keeps what the user is typing in this browser, under `key`, until they send it. */
export default function useDraft(key) {
	const [draft, setDraft] = useState(() => localStorage.getItem(key) ?? '');

	const changeDraft = (text) => {
		setDraft(text);
		if (text.trim()) localStorage.setItem(key, text);
		else localStorage.removeItem(key);
	};

	return [draft, changeDraft];
}
