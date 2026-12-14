varying vec2 mapPoint;
uniform float time,accent,over,phase;
const float tau=6.283185307;
float band(float d,float r,float w,float aa){
  return 1.-smoothstep(w,w+aa,abs(d-r));
}
void main(){
  vec2 p=mapPoint;
  float r=length(p);
  float aa=max(.004,fwidth(r)*.72);
  if(r>.999||r<.39)discard;
  float t=time+phase;
  float pulse=.5+.5*sin(t*3.5);
  float a=atan(p.y,p.x)/tau;
  float tick=abs(fract(a*48.+t*.19)-.5);
  float bracket=abs(fract(a*4.+.5)-.5);
  float fade=fract(t*.67);
  float rim=band(r,.748+.018*pulse,.014+.012*over,aa);
  float dashes=band(r,.846,.028,aa)*smoothstep(.19,.28,tick);
  float lock=band(r,.863,.047,aa)*(1.-smoothstep(.10,.126,bracket));
  float wave=band(r,.49+.455*fade,.014,aa)*sin(fade*3.141593);
  float inner=band(r,.632,.008,aa);
  float ink=band(r,.76,.105,aa);
  float glow=exp(-13.*abs(r-.77));
  vec3 green=vec3(.016,1.45,.44),gold=vec3(1.92,1.11,.235);
  vec3 c=mix(green,gold,accent);
  float line=max(rim,lock);
  vec3 rgb=vec3(.003,.045,.031)+c*(glow*.35+dashes*.83+wave*.68+line*(1.29+pulse*.43+over));
  rgb+=mix(gold,green,accent)*inner*.86;
  rgb+=over*(line+glow)*vec3(.74,.69,.38);
  float alpha=max(ink*.53,max(dashes*.89,max(inner*.84,max(wave*.86,line))));
  alpha=max(alpha,glow*(.56+.29*over));
  gl_FragColor=vec4(rgb,min(1.,alpha*(.88+.12*pulse+.14*over)));
}
