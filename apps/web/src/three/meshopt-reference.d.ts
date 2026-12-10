import type { MeshoptDecoder as Decoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const MeshoptDecoder: Omit<typeof Decoder, 'useWorkers'>;
