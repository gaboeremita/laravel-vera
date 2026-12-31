import { useContext } from 'react';
import { ThemeContext } from '../contexts/theme.ts';
import type { ThemeSettings } from '../contexts/theme.ts';

export function useTheme(): ThemeSettings {
	const settings = useContext(ThemeContext);
	if (!settings) throw new Error('useTheme needs a ThemeProvider above it');
	return settings;
}
