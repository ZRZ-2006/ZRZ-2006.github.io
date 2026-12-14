uniform sampler2D tDiffuse,albedo,normalMap,roughnessMap,ink;
uniform sampler2D mirrorDepth;
uniform mat4 mirrorToWorld;
uniform float strength,blur;
uniform vec2 feet;
varying vec4 vReflect;
varying vec2 vUv;
varying vec3 vWorld;
// GGX normal distribution, Smith visibility and Schlick clear-coat response.
float lamp(vec3 offset,vec3 V,vec3 N,float rough){
  vec3 L=normalize(offset),H=normalize(V+L);
  float nl=max(dot(N,L),.001),nv=max(dot(N,V),.001),nh=max(dot(N,H),.001);
  float a=rough*rough,a2=a*a,t=nh*nh*(a2-1.)+1.;
  float D=a2/(3.14159*t*t);
  float k=(rough+1.)*(rough+1.)*.125;
  float spec=.045+.955*pow(max(1.-dot(H,V),0.),5.);
  return spec*D*nl/(4.*(nv*(1.-k)+k)*(nl*(1.-k)+k));
}
void main(){
  vec2 tc=vec2(vWorld.x,-vWorld.z)/4.8;
  vec3 V=normalize(cameraPosition-vWorld),m=texture2D(normalMap,tc).xyz*2.-1.;
  vec3 N=normalize(vec3(m.x*.66,max(m.z,.2),-m.y*.66));
  vec4 paint=texture2D(ink,vUv);
  float r=clamp(texture2D(roughnessMap,tc).g,.16,.60);
  vec3 timber=texture2D(albedo,tc).rgb;
  vec3 base=mix(timber,paint.rgb*(.87+.26*timber.r),paint.a*.966);
  float nv=clamp(dot(N,V),0.,1.);
  float F=.095+.66*pow(1.-nv,3.3);
  vec2 screen=vReflect.xy/vReflect.w;
  float slope=clamp(1.-V.y,0.,1.);
  float z=texture2D(mirrorDepth,screen).r;
  vec4 hit=mirrorToWorld*vec4(vec3(screen,z)*2.-1.,1.);
  vec3 hitPos=hit.xyz/max(abs(hit.w),.000001);
  float separation=distance(hitPos,vWorld);
  float spread=mix(.15,1.,smoothstep(.03,4.2,separation));
  float lod=(.94+5.96*r+.95*slope)*blur*spread;
  vec2 distortion=N.xz*(.013+.042*r)*spread;
  vec2 delta=vec2(.00058,.0012)*exp2(lod-2.)*blur;
  vec2 s=screen+distortion;
  vec3 ref=textureLod(tDiffuse,s,lod).rgb*.4;
  ref+=.15*(textureLod(tDiffuse,s+delta,lod).rgb+textureLod(tDiffuse,s-delta,lod).rgb+
        textureLod(tDiffuse,s+delta*vec2(.35,-2.1),lod).rgb+textureLod(tDiffuse,s-delta*vec2(.35,-2.1),lod).rgb);
  vec3 key=normalize(vec3(-3.,8.,2.));
  float gloss=0.;
  for(int i=0;i<4;i++){
    vec3 p=vec3(i>=2?9.:-9.,17.,i%2==0?6.:-6.)-vWorld;
    gloss+=lamp(p,V,N,r+.038);
  }
  float contact=1.-.54*exp(-dot((vWorld.xz-feet)*vec2(1.9,3.4),(vWorld.xz-feet)*vec2(1.9,3.4)));
  float wash=1.02+.13*dot(N,key)-.12*pow(length(vWorld.xz/vec2(18.,14.)),2.);
  vec3 light=base*wash*vec3(1.045,1.015,.99);
  float mirror=clamp((F+.206+.107*(1.-spread))*(1.-.84*r)*strength,0.,.71);
  vec3 result=mix(light,ref,mirror)+vec3(1.,.94,.85)*min(gloss*.34,.95);
  gl_FragColor=vec4(result*contact,1.);
}
