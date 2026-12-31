import { createSlice, nanoid } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

type ToastType = 'error' | 'success' | 'info';

/** A button on a toast, which opens the page at `path`. */
interface ToastAction {
	label: string;
	path: string;
}

export interface Toast {
	id: string;
	message: string;
	type: ToastType;
	imageUrl: string | null;
	action: ToastAction | null;
}

interface ToastExtra {
	imageUrl?: string | null;
	action?: ToastAction | null;
}

const NO_TOASTS: Toast[] = [];

const toastsSlice = createSlice({
	name: 'toasts',
	initialState: NO_TOASTS,
	reducers: {
		toastShown: {
			reducer: (toasts, { payload }: PayloadAction<Toast>) => {
				toasts.push(payload);
			},
			prepare: (message: string, type: ToastType = 'error', { imageUrl = null, action = null }: ToastExtra = {}) => ({ payload: { id: nanoid(), message, type, imageUrl, action } }),
		},
		toastDismissed: (toasts, { payload: id }: PayloadAction<string>) => toasts.filter((toast) => toast.id !== id),
	},
});

export const { toastShown, toastDismissed } = toastsSlice.actions;
export const toastsReducer = toastsSlice.reducer;
