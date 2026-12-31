import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';
import type { ChatMessage } from '../types/chat.ts';

/** A message an assistant is answering, and when it was sent. */
interface WaitingMessage {
	message: ChatMessage;
	sentAt: number;
}

interface SentMessage extends WaitingMessage {
	conversationId: number;
}

/** The message that waits for its reply in each conversation. It is still there when the user leaves the chat and comes back. */
type WaitingMessages = Record<number, WaitingMessage>;

const NONE_WAITING: WaitingMessages = {};

const waitingMessagesSlice = createSlice({
	name: 'waitingMessages',
	initialState: NONE_WAITING,
	reducers: {
		messageSent: (waiting, { payload: { conversationId, message, sentAt } }: PayloadAction<SentMessage>) => {
			waiting[conversationId] = { message, sentAt };
		},
		messageSettled: (waiting, { payload: conversationId }: PayloadAction<number>) => {
			delete waiting[conversationId];
		},
	},
});

export const { messageSent, messageSettled } = waitingMessagesSlice.actions;
export const waitingMessagesReducer = waitingMessagesSlice.reducer;
