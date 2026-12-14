#include <common>
#include <skinning_pars_vertex>
uniform float thickness;
void main(){
  vec3 objectNormal=normal,transformed=position;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec3 N=normalize(normalMatrix*objectNormal);
  vec4 clip=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
  float width=thickness*(1.-smoothstep(1.6,14.,clip.w));
  vec2 n=N.xy/max(.12,length(N.xy));
  n.x*=projectionMatrix[0][0]/projectionMatrix[1][1];
  clip.xy+=n*clip.w*.00185*width;
  clip.z+=.0016*clip.w;
  gl_Position=clip;
}
