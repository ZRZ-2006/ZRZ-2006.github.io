uniform vec3 base;
uniform sampler2D dye,weave;
uniform float skin,ink,flash;
varying vec3 vWorld,vNormal;
varying vec2 st;
void main(){
  vec3 c=base;
  #ifdef DYE
    c*=texture2D(dye,st).rgb;
  #endif
  vec3 N=normalize(vNormal)*(gl_FrontFacing?1.:-1.);
  #ifdef TWILL
    vec3 dp=dFdx(vWorld),dq=dFdy(vWorld);
    vec2 ds=dFdx(st),dt=dFdy(st);
    vec3 a=cross(dq,N),b=cross(N,dp);
    vec3 T=a*ds.x+b*dt.x,B=a*ds.y+b*dt.y;
    vec2 m=texture2D(weave,st).xy*2.-1.;
    N=normalize(N+.62*(m.x*T+m.y*B)*inversesqrt(max(1e-18,max(dot(T,T),dot(B,B)))));
  #endif
  vec3 V=normalize(cameraPosition-vWorld);
  vec3 K=normalize(vec3(-.49,.76,.43)+.34*V);
  vec2 d1=vWorld.xz-vec2(-22.7,-.89),d2=vWorld.xz-vec2(-18.9,.89);
  float pool=exp(-1.45*min(dot(d1,d1),dot(d2,d2)));
  float warmth=skin;
  #ifdef TWILL
    // The uniform atlas also covers the throat, shoulders and forearms.
    // Use the same skin response on both sides of the sewn mesh boundary.
    warmth=smoothstep(.055,.185,c.r-c.g)*smoothstep(.07,.20,c.r-c.b);
  #endif
  float nl=dot(N,K)+.12*dot(N,V)+.12*warmth;
  float soft=.053+.117*warmth+fwidth(nl)*.48;
  vec3 shadow=mix(vec3(.38,.53,.51),vec3(.64,.62,.59),warmth);
  vec3 mid=mix(shadow,vec3(.926,.935,.91),smoothstep(-.09-soft,-.09+soft,nl));
  vec3 ramp=mix(mid,vec3(1.26,1.184,1.079),smoothstep(.52-soft,.52+soft,nl));
  float facing=clamp(dot(N,V),0.,1.);
  float fresnel=pow(1.-facing,3.25);
  float edge=smoothstep(.07,.72,dot(N,normalize(vec3(.52,.63,-.37)-.36*V)));
  vec3 bounce=vec3(.006,.023,.014)*(1.-smoothstep(-.8,.14,N.y));
  vec3 fill=c*ramp*(.94+flash*.08+pool*vec3(.25,.154,.051))+bounce;
  vec3 rim=mix(vec3(.24,.89,.52),vec3(1.78,1.29,.43),smoothstep(-.25,.4,N.y));
  float crease=mix(1.,smoothstep(-.38,.08,N.y),warmth);
  fill+=rim*fresnel*crease*(.095+edge*.77+pool*.19)*(1.-ink*.87);
  gl_FragColor=vec4(fill,1.);
}
