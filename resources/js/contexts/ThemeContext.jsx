import { useState, useEffect, useCallback } from 'react';
import { ThemeContext } from './theme.js';

export function ThemeProvider({ children }) {
	const [theme, setThemeState] = useState('default');
	const [isDark, setIsDark] = useState(false);
	const [availableThemes, setAvailableThemes] = useState([]);

	useEffect(() => {
		document.documentElement.setAttribute('data-theme', 'default');
	}, []);

	const setTheme = useCallback((newTheme) => {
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
