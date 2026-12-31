import { createContext } from 'react';

export interface ThemeSettings {
	theme: string;
	isDark: boolean;
	setTheme: (theme: string) => void;
	availableThemes: string[];
	setAvailableThemes: (themes: string[]) => void;
}

export const ThemeContext = createContext<ThemeSettings | null>(null);
