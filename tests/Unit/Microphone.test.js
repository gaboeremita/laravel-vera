import assert from 'node:assert/strict';
import test from 'node:test';
import { recordMicrophone } from '../../resources/js/utils/microphone.js';

class FakeRecorder {
	state = 'inactive';

	mimeType = 'audio/webm';

	start() {
		this.state = 'recording';
	}

	stop() {
		this.state = 'inactive';
		this.ondataavailable({ data: new Blob(['sound']) });
		this.onstop();
	}
}

function fakeMicrophone(t) {
	const track = { isOn: true, stop: () => { track.isOn = false; } };
	const getUserMedia = async () => ({ getTracks: () => [track] });
	const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
	Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia } }, configurable: true });
	globalThis.MediaRecorder = FakeRecorder;
	t.after(() => {
		Object.defineProperty(globalThis, 'navigator', original);
		delete globalThis.MediaRecorder;
	});
	return track;
}

test('stopping gives the whole recording and turns the microphone off', async (t) => {
	const track = fakeMicrophone(t);
	const { recording, stop } = await recordMicrophone(new AbortController().signal);
	assert.equal(track.isOn, true);

	stop();

	assert.equal(await (await recording).text(), 'sound');
	assert.equal(track.isOn, false);
});

test('the microphone is turned off when the chat closes, even while it is starting', async (t) => {
	const starting = fakeMicrophone(t);
	const left = new AbortController();
	const opening = recordMicrophone(left.signal);
	left.abort();
	await assert.rejects(opening);
	assert.equal(starting.isOn, false);

	const recordingTrack = fakeMicrophone(t);
	const leaving = new AbortController();
	await recordMicrophone(leaving.signal);
	leaving.abort();
	assert.equal(recordingTrack.isOn, false);
});
