declare module 'n8ao' {
  import type {Pass} from 'postprocessing'
  import type {Scene,Camera,Color} from 'three'
  export class N8AOPostPass extends Pass {
    standardDenoiseMaterial:import('three').ShaderMaterial
    constructor(scene:Scene,camera:Camera,width?:number,height?:number)
    configuration:{aoSamples:number;aoRadius:number;distanceFalloff:number;intensity:number;halfRes:boolean;gammaCorrection:boolean;denoiseSamples:number;denoiseRadius:number;denoiseIterations:number;color:Color}
  }
}
