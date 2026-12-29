import { AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';

const UP = new Vector3(0, 1, 0);

/** The angle the hips face on average over a track of their rotations, in radians from straight ahead. */
function averageHeading({ values }) {
	let ahead = 0;
	let aside = 0;
	for (let i = 0; i < values.length; i += 4) {
		const heading = 2 * Math.atan2(values[i + 1], values[i + 3]);
		ahead += Math.cos(heading);
		aside += Math.sin(heading);
	}
	return Math.atan2(aside, ahead);
}

/** The clip turned as a whole so the body faces straight ahead on average. Its own movement stays the same. */
export function facingForward(clip, vrm) {
	const hipsTrack = `${vrm.humanoid.getNormalizedBoneNode('hips').name}.quaternion`;
	const tracks = clip.tracks.map((track) => {
		if (track.name !== hipsTrack) return track;
		const turn = new Quaternion().setFromAxisAngle(UP, -averageHeading(track));
		const values = new Float32Array(track.values.length);
		for (let i = 0; i < values.length; i += 4) {
			new Quaternion().fromArray(track.values, i).premultiply(turn).toArray(values, i);
		}
		return new QuaternionKeyframeTrack(track.name, track.times, values);
	});
	return new AnimationClip(clip.name, clip.duration, tracks);
}
