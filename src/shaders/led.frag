uniform float clock;
uniform sampler2D graphic;
varying vec2 st;
void main(){
  vec2 uv=st+vec2(.094*clock,0.);
  float pass=pow(max(0.,cos(st.x*2.8+clock*1.7)),24.);
  vec3 c=texture2D(graphic,uv).rgb;
  gl_FragColor=vec4(c*(1.38+pass*.8)+pass*vec3(.08,.2,.10),1.);
}
