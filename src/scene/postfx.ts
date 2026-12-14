import * as T from 'three'
import {BloomEffect,BlendFunction,DepthOfFieldEffect,Effect,EffectComposer,EffectPass,RenderPass,SMAAEffect,SMAAPreset} from 'postprocessing'
import { N8AOPostPass } from 'n8ao'
import type {Shot} from '../intro/tunnel-timeline'
export function optics(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera) {
  const composer=new EffectComposer(renderer,{frameBufferType:T.HalfFloatType,multisampling:4})
  // Geometry is multisampled. AO samples resolved depth and colour.
  composer.outputBuffer.samples=0
  composer.outputBuffer.depthBuffer=false
  composer.addPass(new RenderPass(scene,camera))
  const ao=new N8AOPostPass(scene,camera)
  ao.name='N8AO'
  Object.assign(ao.configuration,{aoRadius:.38,distanceFalloff:1.36,intensity:2.06,halfRes:true,
    denoiseSamples:8,denoiseIterations:1,denoiseRadius:8,aoSamples:16,color:new T.Color(0x162e23),gammaCorrection:false})
  composer.addPass(ao)
  // N8AO 2.1.1's Poisson taps use implicit derivatives in the sampling
  // loop. Both input textures have just one level. Request it explicitly
  // so ANGLE/D3D11 need not infer derivatives across divergent fragments.
  const denoise=ao.standardDenoiseMaterial
  denoise.fragmentShader=denoise.fragmentShader
    .replace('texture2D(tDiffuse, uv + offset)','textureLod(tDiffuse, uv + offset, 0.0)')
    .replace('texture2D(sceneDepth, uv + offset)','textureLod(sceneDepth, uv + offset, 0.0)')
  const dof=new DepthOfFieldEffect(camera,{focusDistance:3,focusRange:2,resolutionScale:.5,bokehScale:2})
  const bloom=new BloomEffect({blendFunction:BlendFunction.ADD,luminanceThreshold:1.04,
    luminanceSmoothing:.25,mipmapBlur:true,levels:7,intensity:.265,radius:.72})
  const smaa=new SMAAEffect({preset:SMAAPreset.HIGH})
  // Keep the flash, matte and caption wash in the already-resident final
  // fullscreen pass. No additional full-size browser surfaces on cue.
  const film=new T.Uniform(new T.Vector3())
  const rally=new T.Uniform(0)
  const matte=new Effect('TunnelMatte',`
    uniform vec3 film;
    uniform float rally;
    void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
      float distanceToEdge=min(uv.y,1.-uv.y);
      float bars=1.-smoothstep(-.00045,.00045,distanceToEdge-.065*film.x);
      vec3 rgb=inputColor.rgb;
      float light=film.y*(1.-.54*smoothstep(.04,.74,length(uv-vec2(.57,.6))));
      rgb=mix(rgb,vec3(1.,.99,.91),light);
      float shadow=1.-smoothstep(.046,.394,uv.y);
      rgb=mix(rgb,vec3(.0001,.005,.003),shadow*film.z*.894);
      rgb=mix(rgb,vec3(.0003,.0011,.0008),bars*min(1.,film.x*10.));
      if(rally>0.){
        vec2 v=uv*2.-1.;
        float spill=smoothstep(.10,1.37,dot(v,v));
        rgb+=vec3(.016,.69,.13)*rally*spill;
      }
      outputColor=vec4(rgb,inputColor.a);
    }`,{blendFunction:BlendFunction.NORMAL,uniforms:new Map<string,T.Uniform>([['film',film],['rally',rally]])})
  // EffectPass sorts convolution effects first. Keep SMAA separate so the
  // edge search sees the composited depth of field and highlights.
  // Do not ping-pong the full-screen colour image back through a second
  // depth + 4x MSAA resolve. Both passes share linear RGBA16F at native size.
  const resolved=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  type Args=Parameters<EffectPass['render']>
  class LensPass extends EffectPass {
    override setSize(w:number,h:number){super.setSize(w,h);resolved.setSize(w,h)}
    override render(...args:Args){args[2]=resolved;super.render(...args)}
    override dispose(){resolved.dispose();super.dispose()}
  }
  class EdgePass extends EffectPass {
    override render(...args:Args){args[1]=resolved;super.render(...args)}
  }
  composer.addPass(new LensPass(camera,dof,bloom))
  composer.addPass(new EdgePass(camera,smaa,matte))
  function focus(target:T.Vector3,view:string){
    film.value.set(0,0,0)
    const distance=Math.max(.3,target.distanceTo(camera.position))
    const portrait=view==='george'||view==='tatum'||view==='face'
    const aperture=portrait?1.72:view==='tunnel'?3.5:view==='hero'?4.2:16
    const f=camera.getFocalLength()/1000
    const circle=.000022
    const hyperfocal=f*f/(aperture*circle)+f
    const range=2*distance*Math.max(.01,distance-f)/hyperfocal
    dof.cocMaterial.focusDistance=distance
    dof.cocMaterial.focusRange=portrait?T.MathUtils.clamp(range,.55,1.3):Math.max(2,range)
    dof.bokehScale=portrait?7.8:aperture<6?3.4:.35
    return {distance,aperture,range:dof.cocMaterial.focusRange}
  }
  function follow(point:T.Vector3,s:Shot){
    film.value.set(1-s.rise,s.flash,s.caption)
    const mix=T.MathUtils.lerp
    const near=Math.max(s.shoulder,.8*s.salute*(1-s.rise))
    const distance=Math.max(.3,-point.clone().applyMatrix4(camera.matrixWorldInverse).z)
    const stop=mix(mix(4.3,s.star?1.72:2.4,near),13,s.wide)
    const aperture=mix(stop,16,s.rise)
    const f=camera.getFocalLength()/1000
    const hyper=f*f/(aperture*.000032)+f
    const range=2*distance*Math.max(.01,distance-f)/hyper
    dof.cocMaterial.focusDistance=distance
    dof.cocMaterial.focusRange=Math.max(range,mix(2.1,s.star?.69:.78,near)+s.wide*4)
    dof.bokehScale=mix(mix(mix(3.12,7.8,near),.71,s.wide),.35,s.rise)
    return {distance,aperture,range:dof.cocMaterial.focusRange}
  }
  return {composer,focus,follow,ao,dof,bloom,smaa,rally}
}
