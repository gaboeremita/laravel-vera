import { configureStore } from '@reduxjs/toolkit';
import { portraitReducer } from './portrait.ts';
import { serverApi } from './serverApi.ts';
import { themeReducer } from './theme.ts';
import { toastsReducer } from './toasts.ts';
import { waitingMessagesReducer } from './waitingMessages.ts';

export const store = configureStore({
	reducer: {
		portrait: portraitReducer,
		theme: themeReducer,
		toasts: toastsReducer,
		waitingMessages: waitingMessagesReducer,
		[serverApi.reducerPath]: serverApi.reducer,
	},
	middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(serverApi.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
