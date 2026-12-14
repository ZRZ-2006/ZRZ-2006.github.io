uniform sampler2D face,logo;
#ifdef STRANDS
uniform sampler2D strands;
#endif
varying vec3 shade;
varying vec2 st;
varying float kind;
varying float badge;
varying float lit;
varying float chest;
void main(){
  vec3 c=shade;
  if(kind<.5){
    vec3 tex=texture2D(face,(st*2048.-vec2(488.,0.))/vec2(1560.,660.)).rgb;
    if(st.x<.507&&st.y>.205)c=tex*lit*1.12;
    // Remove the diffuse map's base complexion in linear space. Keep the
    // eyes, lips and local shading while matching the exposed arms.
    else c*=min(vec3(1.28),tex/vec3(.54,.335,.226));
  }
  #ifdef STRANDS
  else if(abs(kind-3.)<.5){
    float alpha=texture2D(strands,st).r;
    if(alpha<.42)discard;
    c*=.62+.43*alpha;
  }
  #endif
  else if(abs(kind-1.)<.5 && chest>.01 && abs(st.x-.5)<.49 && abs(st.y-.5)<.49){
    vec2 uv=vec2((badge+st.x)*.25,st.y);
    c=mix(c,c.r>.44?vec3(.01,.18,.055):vec3(.854,.83,.72),texture2D(logo,uv).a*chest);
  }
  if(abs(kind-6.)<.5&&fract(st.x*5.)<.1)c*=vec3(.38,.68,.42);
  if(abs(kind-7.)<.5){
    if(st.y<.13||fract(st.x*6.)<.024)c*=.56;
    vec2 crest=(st-vec2(.5,.38))*vec2(6.,1.45)+vec2(.5,.63);
    if(abs(crest.x-.5)<.46&&crest.y>.33&&crest.y<.96)
      c=mix(c,c.r>.48?vec3(.02,.21,.085):vec3(.92),texture2D(logo,vec2(.25+.25*crest.x,crest.y)).a);
  }
  gl_FragColor=vec4(c,1.);
}
