import { createSlice } from '@reduxjs/toolkit';
import type { Dispatch, PayloadAction } from '@reduxjs/toolkit';

interface ThemeState {
	name: string;
	isDark: boolean;
}

const initialState: ThemeState = { name: 'default', isDark: false };

const themeSlice = createSlice({
	name: 'theme',
	initialState,
	reducers: {
		themeChanged: (_state, { payload }: PayloadAction<ThemeState>) => payload,
	},
});

export const themeReducer = themeSlice.reducer;

/** Dresses the page in a theme. Whether it is dark is read from its stylesheet. */
export function changeTheme(name: string): (dispatch: Dispatch) => void {
	return (dispatch) => {
		document.documentElement.setAttribute('data-theme', name);
		dispatch(themeSlice.actions.themeChanged({ name, isDark: getComputedStyle(document.documentElement).colorScheme === 'dark' }));
	};
}
