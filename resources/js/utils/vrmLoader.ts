import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { VRMLoaderPlugin } from '@pixiv/three-vrm';
import type { WebGLRenderer } from 'three';

// The Basis transcoder that ships with three.js, copied into public/ so the
// browser can fetch it next to its wasm.
const TRANSCODER_PATH = '/basis/';

const ktx2Loaders = new WeakMap<WebGLRenderer, KTX2Loader>();

function ktx2LoaderFor(renderer: WebGLRenderer): KTX2Loader {
	const cached = ktx2Loaders.get(renderer);
	if (cached) return cached;

	const loader = new KTX2Loader().setTranscoderPath(TRANSCODER_PATH).detectSupport(renderer);
	ktx2Loaders.set(renderer, loader);
	return loader;
}

/** A glTF loader able to read KTX2-compressed textures and meshopt-compressed geometry on this renderer. */
export function createGltfLoader(renderer: WebGLRenderer): GLTFLoader {
	const loader = new GLTFLoader();
	loader.setKTX2Loader(ktx2LoaderFor(renderer));
	loader.setMeshoptDecoder(MeshoptDecoder);
	return loader;
}

/** A glTF loader for VRM models, with the same compressed formats. */
export function createVrmLoader(renderer: WebGLRenderer): GLTFLoader {
	const loader = createGltfLoader(renderer);
	loader.register((parser) => new VRMLoaderPlugin(parser));
	return loader;
}
