import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';
import type { InventoryItem } from '../../types/world.ts';
import { worldLeft } from '../portrait.ts';

const initialState: InventoryItem[] = [];

/** The items residents made for the player that wait to be shown, one at a time. */
const madeItemsSlice = createSlice({
	name: 'madeItems',
	initialState,
	reducers: {
		madeItemsReceived: (state, { payload }: PayloadAction<InventoryItem[]>) => {
			state.push(...payload);
		},
		madeItemSeen: (state) => {
			state.shift();
		},
	},
	extraReducers: (builder) => {
		builder.addCase(worldLeft, () => initialState);
	},
});

export const { madeItemsReceived, madeItemSeen } = madeItemsSlice.actions;
export const madeItemsReducer = madeItemsSlice.reducer;
