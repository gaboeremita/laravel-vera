import { useState, useCallback } from 'react';

type ToastType = 'error' | 'success' | 'info';

interface ToastAction {
	label: string;
	onClick: () => void;
}

export interface Toast {
	id: number;
	message: string;
	type: ToastType;
	imageUrl: string | null;
	action: ToastAction | null;
}

interface ToastExtra {
	imageUrl?: string | null;
	action?: ToastAction | null;
}

export type AddToast = (message: string, type?: ToastType, extra?: ToastExtra) => number;

interface Toasts {
	toasts: Toast[];
	addToast: AddToast;
	removeToast: (id: number) => void;
}

let toastId = 0;

export function useToast(): Toasts {
	const [toasts, setToasts] = useState<Toast[]>([]);

	const addToast = useCallback<AddToast>((message, type = 'error', extra = {}) => {
		const id = ++toastId;
		setToasts((prev) => [...prev, { id, message, type, imageUrl: extra.imageUrl ?? null, action: extra.action ?? null }]);
		return id;
	}, []);

	const removeToast = useCallback((id: number) => {
		setToasts((prev) => prev.filter((toast) => toast.id !== id));
	}, []);

	return { toasts, addToast, removeToast };
}
