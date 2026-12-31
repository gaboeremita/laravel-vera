import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import type { ChannelAuthorizationData } from 'pusher-js/types/src/core/auth/options';
import { api, readJson } from './utils/api.ts';

declare global {
	interface Window {
		Pusher: typeof Pusher;
	}
}

window.Pusher = Pusher;

const { VITE_REVERB_APP_KEY, VITE_REVERB_HOST, VITE_REVERB_PORT, VITE_REVERB_SCHEME = 'https' } = import.meta.env;

const echo = new Echo({
	broadcaster: 'reverb',
	key: VITE_REVERB_APP_KEY,
	wsHost: VITE_REVERB_HOST,
	wsPort: Number(VITE_REVERB_PORT ?? 80),
	wssPort: Number(VITE_REVERB_PORT ?? 443),
	forceTLS: VITE_REVERB_SCHEME === 'https',
	enabledTransports: ['ws', 'wss'],
	authorizer: (channel) => ({
		authorize: (socketId, callback) => {
			api.post('/api/broadcasting/auth', { socket_id: socketId, channel_name: channel.name })
				.then((response) => readJson<ChannelAuthorizationData>(response))
				.then((data) => callback(null, data))
				.catch((error: unknown) => callback(error as Error, null));
		},
	}),
});

export default echo;
