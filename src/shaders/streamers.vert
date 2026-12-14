#version 300 es
precision highp float;
uniform float clock,aspect;
out vec4 color;
float seed(float n){
  vec3 a=fract(vec3(n)*vec3(.1031,.11369,.13787));a+=dot(a,a.yzx+19.19);
  return fract((a.x+a.y)*a.z);
}
void main(){
  float id=float(gl_InstanceID)*13.;
  float j=float(gl_VertexID/2)/6.-.5,k=float(gl_VertexID%2)-.5;
  float r=seed(id+1.),z=seed(id+2.),phase=seed(id+3.)*6.28;
  bool launch=mod(id,3.)<1.;
  float t=clock-(launch?.28:2.05)*seed(id+4.);
  float fall=1.-exp(-max(t,0.)*1.7);
  float x,y;
  if(launch){
    float side=mod(id,2.)<1.?1.:-1.;
    x=side*(1.07-(.34+1.34*r)*(1.-exp(-1.9*t)));
    y=-1.09+(1.37+2.06*z)*fall*1.32-.95*t;
  }else{
    x=2.4*r-1.2;
    y=1.16-(.69+z*.68)*(t-.51*fall);
  }
  x+=.087*sin(3.*t+phase)+.034*cos(5.*t+r*7.);
  y+=.041*cos(3.*t+phase);
  float depth=.55+seed(id+8.)*.9;
  float spin=phase+t*(3.2+z*8.);
  float fold=j*(mod(id,6.)<1.?6.4:1.1)+spin;
  float width=(.008+.013*seed(id+9.))*(.15+.85*abs(cos(fold)));
  float height=mod(id,6.)<1.?.134:.027+.028*r;
  vec2 local=vec2(k*width+.008*sin(fold),j*height);
  float c=cos(spin*.54),s=sin(spin*.54);
  vec2 p=vec2(x,y)+(mat2(c,s,-s,c)*local)*vec2(1./aspect,1.)*depth;
  gl_Position=vec4(p,0.,1.);
  vec3 rgb=r<.32?vec3(1.,.77,.276):r<.59?vec3(.06,.85,.44):r<.82?vec3(.0,.54,.27):vec3(1.,.946,.75);
  rgb=rgb*(.75+.25*cos(fold))+pow(max(sin(fold),0.),8.)*.43;
  float a=step(0.,t)*(1.-smoothstep(4.1,5.75,clock));
  color=vec4(rgb*a,a);
}
