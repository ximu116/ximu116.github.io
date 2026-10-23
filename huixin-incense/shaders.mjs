export const sculptureVertex = /* glsl */`
attribute vec3 aNormal;
attribute float aTone;
attribute vec3 aCake;
attribute float aCakeTone;
attribute vec3 aCakeFrom;
attribute float aCakeToneFrom;
attribute vec3 aSeed;
uniform float uTime;
uniform float uMorph;
uniform float uCakeMix;
uniform float uExplode;
uniform float uIntro;
uniform float uDpr;
uniform float uLight;
uniform float uMotion;
uniform float uPresence;
uniform vec3 uMouse;
uniform float uMouseActive;
varying float vShade;
varying float vAlpha;
void main(){
  vec3 cake=mix(aCakeFrom,aCake,uCakeMix);
  float cakeTone=mix(aCakeToneFrom,aCakeTone,uCakeMix);
  vec3 p=mix(position+aNormal*.014,cake,uMorph);
  vec3 n=normalize(mix(aNormal,vec3(0.,0.,1.),uMorph));
  float seed=aSeed.x;
  float breath=sin(uTime*.65+position.y*1.6+seed*3.)*.008*uMotion;
  p+=n*breath;
  float dispersal=max(uExplode,uIntro);
  vec3 drift=normalize(aSeed-.5+vec3(.001));
  p+=drift*dispersal*(1.1+seed*2.8);
  p.y+=sin(seed*21.+uTime*.3)*dispersal*.25;
  vec4 world=modelMatrix*vec4(p,1.);
  vec2 delta=world.xy-uMouse.xy;
  float dist=length(delta);
  float influence=exp(-dist*dist*6.)*uMouseActive;
  world.xy+=normalize(delta+vec2(.001))*influence*.20;
  world.z+=influence*.10;
  vec3 wn=normalize(mat3(modelMatrix)*n);
  float lighting=max(dot(wn,normalize(vec3(-.45,.65,1.))),0.);
  float face=smoothstep(-.25,.6,wn.z);
  float stoneShade=clamp(.22+aTone*.75+lighting*.35,.2,1.);
  vShade=mix(stoneShade,.10+.90*pow(cakeTone,2.2),uMorph);
  vAlpha=(.30+.70*face)*(.78+seed*.22)*(1.-uIntro*.65)*uPresence;
  gl_Position=projectionMatrix*viewMatrix*world;
  gl_PointSize=(1.15+aSeed.y*.95)*uDpr*(1.-dispersal*.16);
}`;

export const sculptureFragment = /* glsl */`
precision highp float;
uniform float uLight;
varying float vShade;
varying float vAlpha;
void main(){
  float d=length(gl_PointCoord-.5);
  if(d>.5)discard;
  float a=(1.-smoothstep(.24,.5,d))*vAlpha;
  vec3 dark=vec3(.92)*vShade;
  vec3 light=vec3(.94-vShade*.84);
  gl_FragColor=vec4(mix(dark,light,uLight),a);
}`;

export const smokeVertex = /* glsl */`
attribute vec3 aSeed;
attribute vec3 aPattern;
attribute float aTone;
uniform float uTime;
uniform float uDpr;
uniform float uOpacity;
uniform float uGather;
uniform float uMotion;
uniform vec3 uOrigin;
uniform vec3 uMouse;
uniform float uMouseActive;
varying float vAlpha;
varying float vTone;
varying float vGather;
void main(){
  float age=fract(aSeed.x+uTime*.10);
  float radius=.05+age*.44;
  float phase=aSeed.y*6.283185;
  float curl=age*8.-uTime*.44;
  vec3 p=uOrigin;
  p.y+=age*3.8;
  p.x+=sin(curl)*(.04+age*.22)+cos(phase+curl)*radius*(.3+aSeed.z);
  p.z+=sin(phase+curl)*radius*.60;
  p.x+=smoothstep(.0,.85,age)*.9;
  p.z+=.28;
  float pull=smoothstep(.12,.9,age)*uMouseActive*(1.-uGather);
  p.xy+=(uMouse.xy-p.xy)*pull*.32;
  vec3 pattern=aPattern*.66+uOrigin+vec3(.8,2.0,.28);
  float gather=uGather*smoothstep(.0,.18,aSeed.x);
  p=mix(p,pattern,gather);
  vec4 world=modelMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*viewMatrix*world;
  float fade=sin(age*3.14159);
  vAlpha=mix(fade*.21,.98,gather)*uOpacity;
  vTone=aTone;
  vGather=gather;
  gl_PointSize=mix(1.1+aSeed.z*2.4,2.0,gather)*uDpr;
}`;

export const smokeFragment = /* glsl */`
precision highp float;
uniform float uLight;
varying float vAlpha;
varying float vTone;
varying float vGather;
void main(){
  float d=length(gl_PointCoord-.5);if(d>.5)discard;
  float a=(1.-smoothstep(.12,.5,d))*vAlpha;
  float tone=mix(.78,.35+.65*pow(vTone,1.5),vGather);
  float c=mix(tone,.94-tone*.84,uLight);
  gl_FragColor=vec4(vec3(c),a);
}`;

export const miniVertex = /* glsl */`
attribute float aTone;
uniform float uDpr;
varying float vTone;
void main(){vTone=aTone;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=1.5*uDpr;}`;
export const miniFragment = /* glsl */`
precision highp float;
uniform float uLight;
uniform float uOpacity;
varying float vTone;
void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;float tone=.1+.9*pow(vTone,2.2);float c=mix(tone,.94-tone*.84,uLight);gl_FragColor=vec4(vec3(c),(1.-smoothstep(.25,.5,d))*uOpacity*.70);}`;
