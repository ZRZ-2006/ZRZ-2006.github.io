uniform float clock,lengthM,radius,gain;
uniform vec3 source,axis,tint;
varying vec3 world;
void main(){
  vec3 ray=normalize(world-cameraPosition);
  // At the front skin the first root of the ray / cone quadratic
  // is zero. Intersect its other root with the finite end caps.
  vec3 p=world-source;
  float h=dot(p,axis),s=dot(ray,axis),k=(radius-.092)/lengthM;
  float r=.092+k*h;
  float a=1.-s*s*(1.+k*k);
  float b=dot(ray,p)-s*(h+r*k);
  float chord=max(0.,-2.*b)/max(a,.0001);
  float cap=s>0.?(lengthM-h)/max(.0001,s):h/max(.0001,-s);
  float path=min(chord,max(cap,0.));
  float z=clamp((h+.5*path*s)/lengthM,0.,1.);
  float fade=(1.-smoothstep(.42,1.,z))*(1.-.56*z);
  float density=.9+.1*sin(p.x*21.+clock*1.39+p.z*15.);
  float proximity=smoothstep(.05,3.8,distance(world,cameraPosition));
  float power=1.-exp(-path*gain*density*fade*.238*mix(.34,1.,proximity)/radius);
  gl_FragColor=vec4(tint,power);
}
