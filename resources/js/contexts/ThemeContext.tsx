import { useState, useEffect, useCallback } from 'react';
import type { ReactNode } from 'react';
import { ThemeContext } from './theme.ts';

export function ThemeProvider({ children }: { children: ReactNode }) {
	const [theme, setThemeState] = useState('default');
	const [isDark, setIsDark] = useState(false);
	const [availableThemes, setAvailableThemes] = useState<string[]>([]);

	useEffect(() => {
		document.documentElement.setAttribute('data-theme', 'default');
	}, []);

	const setTheme = useCallback((newTheme: string) => {
		setThemeState(newTheme);
		document.documentElement.setAttribute('data-theme', newTheme);
		setIsDark(getComputedStyle(document.documentElement).colorScheme === 'dark');
	}, []);

	return (
		<ThemeContext.Provider value={{ theme, isDark, setTheme, availableThemes, setAvailableThemes }}>
			{children}
		</ThemeContext.Provider>
	);
}
