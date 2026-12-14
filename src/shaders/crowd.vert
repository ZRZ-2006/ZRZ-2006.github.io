attribute vec3 delta;
attribute vec3 shape;
attribute float fabric,phase,tap;
uniform float clock,runner;
varying vec3 shade;
varying vec2 st;
varying float kind;
varying float badge;
varying float lit;
varying float chest;
void main(){
  float t=clock*(3.6+phase*2.)+phase*133.;
  float beat=.5+.5*sin(t);
  float greet=tap<0.?1.-smoothstep(.01,.68,abs(tap-runner)):0.;
  beat=mix(beat,1.,greet);
  vec3 p=position+delta*beat;
  float lift=pow(max(0.,sin(t*.86)),2.)*.138;
  p.y+=lift*(1.-greet);
  p.x+=.047*sin(t*.58)*p.y*(1.-greet);
  p.x*=1.+.08*cos(phase*83.)*(1.-greet);
  float style=fract(phase*7.9);
  bool cap=style>.704;
  if(fabric>6.5&&!cap)p=vec3(0.);
  if(abs(fabric-3.)<.5){
    if(cap){
      float crown=smoothstep(-.022,.023,shape.y);
      p-=shape*(.235*crown);
      p.y-=max(0.,shape.y-.012)*.125;
    }else if(style<.23){
      float nape=1.-smoothstep(-.058,-.008,shape.z);
      p.y-=nape*(1.-smoothstep(-.095,.012,shape.y))*.088;
      p.x+=shape.x*.055*nape;
    }else if(style<.5)p-=shape*.088;
    else p+=shape*(.052+.02*sin(shape.x*36.+shape.z*30.));
  }
  if(abs(fabric-6.)<.5){
    float wave=sin(t*2.05-uv.x*3.8);
    p.x+=uv.x*.105*wave;
    p.z+=uv.x*.085*cos(t*1.75-uv.x*3.3);
    p.y+=uv.x*.045*cos(t*2.1);
  }
  vec3 n=normalize(mat3(instanceMatrix)*normal);
  float key=dot(n,normalize(vec3(.2,.8,.56)));
  float exposure=.67+.23*key+.29*smoothstep(-.28,.1,key);
  vec3 skin=mix(vec3(.21,.08,.035),vec3(1.0,.76,.57),fract(phase*5.1));
  vec3 dye=instanceColor;
  if(fabric<.5||abs(fabric-5.)<.5){
    dye=skin;
    exposure=.82+.21*key+.16*smoothstep(-.25,.22,key);
  }
  else if(fabric<1.5) dye*=dye.r>.68?.91:1.48;
  else if(fabric<2.5)dye=mix(vec3(.014,.052,.045),vec3(.145,.22,.29),fract(phase*3.7));
  else if(fabric<3.5)dye=mix(vec3(.018,.013,.009),vec3(.32,.17,.068),cap?.04:pow(fract(phase*9.),4.));
  else if(fabric<4.5)dye=vec3(.83);
  else if(fabric<6.5)dye=phase>.68?vec3(1.,.98,.88):(phase>.25?vec3(.018,.52,.177):vec3(.88,.67,.25));
  else dye=phase>.56?vec3(.027,.23,.086):vec3(.93,.77,.42);
  shade=dye*exposure;
  lit=exposure;
  chest=smoothstep(.02,.06,position.z);
  kind=fabric;
  st=uv;
  badge=floor(phase*4.);
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
}
