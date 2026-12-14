#include <common>
#include <skinning_pars_vertex>
varying vec3 vWorld,vNormal;
varying vec2 st;
void main(){
  vec3 objectNormal=normal,transformed=position;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 w=modelMatrix*vec4(transformed,1.);
  vWorld=w.xyz;
  vNormal=normalize(inverseTransformDirection(normalMatrix*objectNormal,viewMatrix));
  st=uv;
  gl_Position=projectionMatrix*viewMatrix*w;
}
