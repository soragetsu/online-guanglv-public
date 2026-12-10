declare module 'n8ao' {
  import type * as THREE from 'three';
  import type { Pass } from 'postprocessing';

  export interface N8AOConfiguration {
    aoSamples: number;
    denoiseSamples: number;
    denoiseRadius: number;
    denoiseIterations: number;
    aoRadius: number;
    distanceFalloff: number;
    intensity: number;
    color: THREE.Color;
    halfRes: boolean;
    screenSpaceRadius: boolean;
    gammaCorrection: boolean;
    transparencyAware: boolean;
    depthAwareUpsampling: boolean;
    colorMultiply: boolean;
    renderMode: number;
  }

  export class N8AOPostPass extends Pass {
    public configuration: N8AOConfiguration;
    public mainScene: THREE.Scene;
    public mainCamera: THREE.Camera;
    constructor(
      scene: THREE.Scene,
      camera: THREE.Camera,
      width?: number,
      height?: number
    );
    public setQualityMode(mode: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void;
    public setSize(width: number, height: number): void;
    public dispose(): void;
  }
}
