import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

/** A pose the portrait strikes. A new `triggerId` strikes the same one again. */
interface StruckPose {
	name: string;
	triggerId: number;
}

/** Who the portrait beside every page shows, and what they are doing. */
interface PortraitState {
	assistantId: number | null;
	conversationId: number | null;
	emotion: string;
	pose: StruckPose | null;
	loopingPose: string | null;
	worldPortraitUrl: string | null;
	isHidden: boolean;
}

const initialState: PortraitState = {
	assistantId: null,
	conversationId: null,
	emotion: 'default',
	pose: null,
	loopingPose: null,
	worldPortraitUrl: null,
	isHidden: false,
};

const portraitSlice = createSlice({
	name: 'portrait',
	initialState,
	reducers: {
		assistantOpened: (state, { payload }: PayloadAction<number>) => {
			state.assistantId = payload;
		},
		assistantClosed: (state) => {
			state.assistantId = null;
		},
		conversationOpened: (state, { payload }: PayloadAction<number>) => {
			state.conversationId = payload;
		},
		conversationClosed: (state) => {
			state.conversationId = null;
			state.loopingPose = null;
		},
		emotionShown: (state, { payload }: PayloadAction<string | null>) => {
			state.emotion = payload ?? 'default';
		},
		poseStruck: {
			reducer: (state, { payload }: PayloadAction<StruckPose>) => {
				state.pose = payload;
			},
			prepare: (name: string) => ({ payload: { name, triggerId: Date.now() } }),
		},
		loopingPoseChanged: (state, { payload }: PayloadAction<string | null>) => {
			state.loopingPose = payload;
		},
		worldPortraitChanged: (state, { payload }: PayloadAction<string | null>) => {
			state.worldPortraitUrl = payload;
		},
		worldEntered: (state) => {
			state.isHidden = true;
		},
		worldLeft: (state) => {
			state.isHidden = false;
		},
	},
});

export const {
	assistantOpened,
	assistantClosed,
	conversationOpened,
	conversationClosed,
	emotionShown,
	poseStruck,
	loopingPoseChanged,
	worldPortraitChanged,
	worldEntered,
	worldLeft,
} = portraitSlice.actions;
export const portraitReducer = portraitSlice.reducer;
