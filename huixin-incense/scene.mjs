import * as THREE from './vendor/three.module.js';
import {sculptureVertex,sculptureFragment,smokeVertex,smokeFragment,miniVertex,miniFragment} from './shaders.mjs';

const damp=(a,b,dt,speed=5)=>THREE.MathUtils.damp(a,b,speed,dt);
const ease=t=>t*t*(3-2*t);
export const CAKES=[
  {name:'环花',roman:'I',line:'环环相承，花意自生。'},
  {name:'星瓣',roman:'II',line:'星芒交错，藏一缕幽香。'},
  {name:'团花',roman:'III',line:'五瓣相拥，团聚成纹。'},
  {name:'叠芳',roman:'IV',line:'花瓣层叠，静候舒展。'},
  {name:'回环',roman:'V',line:'曲线回旋，周而复始。'},
  {name:'流瓣',roman:'VI',line:'一瓣随风，一瓣留香。'}
];

async function getAsset(url,type='json'){
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),25000);
  try{const r=await fetch(url,{signal:controller.signal});if(!r.ok)throw Error(`素材加载失败（${r.status}）`);return await r[type]();}
  finally{clearTimeout(timer);}
}

export async function loadAssets(onProgress){
  onProgress('读取石雕与香饼素材');
  const [sourceMeta,buffer,blob,depthPositions,depthIndices]=await Promise.all([
    getAsset('./assets/asset-meta.json'),getAsset('./assets/statue.bin','arrayBuffer'),getAsset('./assets/cakes.png','blob'),
    getAsset('./assets/depth-positions.bin','arrayBuffer'),getAsset('./assets/depth-indices.bin','arrayBuffer')
  ]);
  const meta={...sourceMeta.statue,cakes:sourceMeta.cakes};
  const image=await createImageBitmap(blob);
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);image.close();
  const pixels=context.getImageData(0,0,canvas.width,canvas.height).data;
  onProgress('让六式纹样逐一成形');
  const raw=new Float32Array(buffer);
  if(raw.length!==meta.count*7 || !raw.every(Number.isFinite))throw Error('石雕素材不完整，请重新加载。');
  const boxes=meta.cakes?.boxes || meta.cakeBoxes || meta.cake_boxes;
  if(!boxes || boxes.length!==6)throw Error('香饼素材信息不完整。');
  const count=meta.count;
  let seed=1583;const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  const cakes=boxes.map(box=>{
    const [x0,y0,w,h]=Array.isArray(box)?box:box.box;
    const available=[];
    const thumb=document.createElement('canvas');thumb.width=w;thumb.height=h;
    const thumbCtx=thumb.getContext('2d');const thumbData=thumbCtx.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const k=((y+y0)*canvas.width+x+x0)*4;
      const r=pixels[k],g=pixels[k+1],b=pixels[k+2];
      if(g>r*1.12 && g>b*1.08)continue;
      if(pixels[k+3]<100)continue;
      const t=.2126*r+.7152*g+.0722*b;const j=(y*w+x)*4;
      thumbData.data[j]=thumbData.data[j+1]=thumbData.data[j+2]=t;
      thumbData.data[j+3]=255;
      if(x%2===0&&y%2===0)available.push([x,y,Math.max(.1,Math.min(1,(t/255-.3)*1.5))]);
    }
    if(available.length<100)throw Error('香饼纹样未能读取，请重新加载。');
    thumbCtx.putImageData(thumbData,0,0);
    const positions=new Float32Array(count*3),tones=new Float32Array(count);
    const s=3.15/Math.max(w,h);
    for(let i=0;i<count;i++){
      const p=available[Math.floor(random()*available.length)];
      positions[i*3]=(p[0]-w/2+random()*1.6)*s;
      positions[i*3+1]=(h/2-p[1]+random()*1.6)*s+.20;
      positions[i*3+2]=(p[2]-.5)*.13+(random()-.5)*.025;
      tones[i]=p[2];
    }
    return {positions,tones,thumb};
  });
  return {meta,raw,cakes,depthPositions:new Float32Array(depthPositions),depthIndices:new Uint32Array(depthIndices)};
}

export class ParticleScene{
  constructor(host,assets,{onHold,onError,onPause}={}){
    this.host=host;this.assets=assets;this.onHold=onHold;this.onError=onError;this.onPause=onPause;
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.state={stage:'observe',selected:0};this.theme=0;this.paused=false;this.hidden=false;this.disposed=false;
    this.time=0;this.total=0;this.morph=0;this.explode=0;this.smokeOpacity=0;this.gather=0;this.intro=this.reduced?0:1;
    this.born=performance.now();this.morphTransition={from:0,to:0,start:this.born};this.cakeTransitionStart=this.born-1000;this.transportStart=this.born-2000;
    this.rotation={x:0,y:-.14};this.targetRotation={x:0,y:-.14};this.pointer=new THREE.Vector3(100,100,0);
    this.pointerActive=0;this.pointerTarget=0;this.press=null;this.isDragging=false;this.hold=0;
    this.light=0;this.cameraScale=1;this.transport=1;this.dpr=Math.min(devicePixelRatio,1.7);this.frameTimes=[];this.lowQuality=false;
    try{this.renderer=new THREE.WebGLRenderer({antialias:false,alpha:true,powerPreference:'high-performance'});}
    catch{throw Error('此浏览器暂时无法显示三维粒子。请启用硬件加速，或换用支持 WebGL 的浏览器。');}
    this.renderer.setClearColor(0x000000,0);this.renderer.setPixelRatio(this.dpr);
    this.renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{console.error('Particle shader:',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment));this.onError?.('粒子画面未能初始化，请重新加载或更换浏览器。');};
    host.append(this.renderer.domElement);
    this.renderer.domElement.setAttribute('aria-hidden','true');
    this.scene=new THREE.Scene();this.camera=new THREE.OrthographicCamera(-5,5,3.1,-3.1,.1,100);this.camera.position.set(0,0,12);
    this.group=new THREE.Group();this.scene.add(this.group);
    this.buildSculpture();this.buildDepthProxy();this.buildSmoke();this.buildMini();this.resize();
    this.bindEvents();this.last=performance.now();this.frame=this.frame.bind(this);this.raf=requestAnimationFrame(this.frame);
  }
  buildSculpture(){
    const {raw,meta,cakes}=this.assets;const n=meta.count;
    const p=new Float32Array(n*3),normals=new Float32Array(n*3),tones=new Float32Array(n),seeds=new Float32Array(n*3);
    let seed=345;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<n;i++){
      p.set(raw.subarray(i*7,i*7+3),i*3);normals.set(raw.subarray(i*7+3,i*7+6),i*3);tones[i]=raw[i*7+6];
      seeds.set([rand(),rand(),rand()],i*3);
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(p,3));
    geometry.setAttribute('aNormal',new THREE.BufferAttribute(normals,3));geometry.setAttribute('aTone',new THREE.BufferAttribute(tones,1));
    geometry.setAttribute('aSeed',new THREE.BufferAttribute(seeds,3));geometry.setAttribute('aCake',new THREE.BufferAttribute(cakes[0].positions.slice(),3).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('aCakeTone',new THREE.BufferAttribute(cakes[0].tones.slice(),1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('aCakeFrom',new THREE.BufferAttribute(cakes[0].positions.slice(),3).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('aCakeToneFrom',new THREE.BufferAttribute(cakes[0].tones.slice(),1).setUsage(THREE.DynamicDrawUsage));
    this.u={uTime:{value:0},uMorph:{value:0},uCakeMix:{value:1},uExplode:{value:0},uIntro:{value:this.intro},uDpr:{value:this.dpr},uLight:{value:0},uPresence:{value:1},uMotion:{value:this.reduced?0:1},uMouse:{value:this.pointer},uMouseActive:{value:0}};
    const material=new THREE.ShaderMaterial({uniforms:this.u,vertexShader:sculptureVertex,fragmentShader:sculptureFragment,transparent:true,depthWrite:true});
    this.sculpture=new THREE.Points(geometry,material);this.sculpture.frustumCulled=false;this.group.add(this.sculpture);
  }
  buildSmoke(){
    const n=13000;const seeds=new Float32Array(n*3),pattern=new Float32Array(n*3),tones=new Float32Array(n),positions=new Float32Array(n*3);
    const cake=this.assets.cakes[0];
    for(let i=0;i<n;i++){seeds.set([i/n,((i*0.61803398875)%1),((i*.75487766)%1)],i*3);pattern.set(cake.positions.subarray(i*3,i*3+3),i*3);tones[i]=cake.tones[i];}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(positions,3));g.setAttribute('aSeed',new THREE.BufferAttribute(seeds,3));g.setAttribute('aPattern',new THREE.BufferAttribute(pattern,3));g.setAttribute('aTone',new THREE.BufferAttribute(tones,1));
    const bowl=this.assets.meta.bowlCenter || this.assets.meta.bowl_center || [0,-.82,1.04];this.bowl=new THREE.Vector3(...bowl);
    this.su={uTime:{value:0},uDpr:{value:this.dpr},uLight:{value:0},uOpacity:{value:0},uGather:{value:0},uMotion:{value:this.reduced?0:1},uOrigin:{value:this.bowl.clone()},uMouse:{value:new THREE.Vector3()},uMouseActive:{value:0}};
    this.smoke=new THREE.Points(g,new THREE.ShaderMaterial({uniforms:this.su,vertexShader:smokeVertex,fragmentShader:smokeFragment,transparent:true,depthWrite:false}));this.smoke.frustumCulled=false;this.smoke.renderOrder=2;this.group.add(this.smoke);
  }
  buildDepthProxy(){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(this.assets.depthPositions,3));g.setIndex(new THREE.BufferAttribute(this.assets.depthIndices,1));
    const m=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
    this.depthProxy=new THREE.Mesh(g,m);this.depthProxy.scale.setScalar(.994);this.depthProxy.renderOrder=-1;this.group.add(this.depthProxy);
  }
  buildMini(){
    const g=new THREE.BufferGeometry();const cake=this.assets.cakes[0];g.setAttribute('position',new THREE.BufferAttribute(cake.positions.slice(0,24000),3));g.setAttribute('aTone',new THREE.BufferAttribute(cake.tones.slice(0,8000),1));
    this.mu={uDpr:{value:this.dpr},uLight:{value:0},uOpacity:{value:0}};
    this.mini=new THREE.Points(g,new THREE.ShaderMaterial({uniforms:this.mu,vertexShader:miniVertex,fragmentShader:miniFragment,transparent:true,depthWrite:false}));this.mini.frustumCulled=false;this.group.add(this.mini);
  }
  setCake(index){
    const cake=this.assets.cakes[index];if(!cake)return;
    const g=this.sculpture.geometry,k=this.u.uCakeMix.value;
    const old=g.getAttribute('aCake').array,from=g.getAttribute('aCakeFrom').array;
    const oldTone=g.getAttribute('aCakeTone').array,fromTone=g.getAttribute('aCakeToneFrom').array;
    for(let i=0;i<old.length;i++)from[i]+=(old[i]-from[i])*k;
    for(let i=0;i<oldTone.length;i++)fromTone[i]+=(oldTone[i]-fromTone[i])*k;
    this.u.uCakeMix.value=0;this.cakeTransitionStart=performance.now();
    old.set(cake.positions);oldTone.set(cake.tones);
    for(const name of ['aCake','aCakeTone','aCakeFrom','aCakeToneFrom'])g.getAttribute(name).needsUpdate=true;
    const update=(geometry,name,data)=>{const a=geometry.getAttribute(name);a.array.set(data.subarray(0,a.array.length));a.needsUpdate=true;};
    update(this.smoke.geometry,'aPattern',cake.positions);update(this.smoke.geometry,'aTone',cake.tones);
    update(this.mini.geometry,'position',cake.positions);update(this.mini.geometry,'aTone',cake.tones);
  }
  setState(state){
    const before=this.state;this.state=state;
    if(before.selected!==state.selected)this.setCake(state.selected);
    this.release();
    if(state.stage!==before.stage){this.targetRotation={x:0,y:state.stage==='observe'?-.14:0};this.cameraScale=1;
      this.morphTransition={from:this.morph,to:state.stage==='choose'?1:0,start:performance.now()};
      if(state.stage==='smoke'){this.transport=0;this.transportStart=performance.now();this.smokeOpacity=0;}
    }
  }
  resetView(){this.targetRotation={x:0,y:-.14};this.cameraScale=1;this.release();}
  setTheme(light){this.theme=light?1:0;}
  setPaused(value){
    if(this.paused&&!value){const delta=performance.now()-(this.pausedAt||performance.now());this.born+=delta;this.morphTransition.start+=delta;this.cakeTransitionStart+=delta;this.transportStart+=delta;}
    if(!this.paused&&value)this.pausedAt=performance.now();
    this.paused=value;this.release();this.onPause?.(value);
  }
  release(){this.press=null;this.isDragging=false;this.hold=0;this.host.style.cursor=this.paused?'default':'crosshair';this.onHold?.(0,false);}
  bindEvents(){
    const canvas=this.renderer.domElement;this.controller=new AbortController();const signal=this.controller.signal;
    const move=e=>{
      if(this.paused)return;
      const rect=canvas.getBoundingClientRect();const nx=(e.clientX-rect.left)/rect.width*2-1,ny=1-(e.clientY-rect.top)/rect.height*2;
      this.pointer.set(nx*(this.camera.right-this.camera.left)/2,ny*(this.camera.top-this.camera.bottom)/2,0);this.pointerTarget=1;
      if(!this.press||this.paused)return;
      const dx=e.clientX-this.press.x,dy=e.clientY-this.press.y;
      if(this.state.stage!=='smoke'&&!this.isDragging && Math.hypot(dx,dy)>7){this.isDragging=true;this.hold=0;}
      if(this.isDragging && this.state.stage!=='smoke'){
        const limit=this.state.stage==='choose'?.35:Math.PI*1.8;
        this.targetRotation.y=THREE.MathUtils.clamp(this.press.ry+dx*.006,-limit,limit);
        this.targetRotation.x=THREE.MathUtils.clamp(this.press.rx+dy*.003,-.30,.30);this.host.style.cursor='grabbing';
      }
    };
    canvas.addEventListener('pointermove',move,{signal});
    canvas.addEventListener('pointerdown',e=>{if(e.button!==0||this.paused)return;move(e);canvas.setPointerCapture(e.pointerId);this.press={x:e.clientX,y:e.clientY,rx:this.targetRotation.x,ry:this.targetRotation.y,at:performance.now()};this.isDragging=false;},{signal});
    const up=e=>{if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);this.release();};
    canvas.addEventListener('pointerup',up,{signal});canvas.addEventListener('pointercancel',up,{signal});canvas.addEventListener('lostpointercapture',()=>this.release(),{signal});
    canvas.addEventListener('pointerleave',()=>{if(!this.press)this.pointerTarget=0;},{signal});
    canvas.addEventListener('wheel',e=>{if(this.paused)return;e.preventDefault();this.cameraScale=THREE.MathUtils.clamp(this.cameraScale+e.deltaY*.00035,.85,1.18);},{signal,passive:false});
    window.addEventListener('resize',()=>{this.release();this.resize();},{signal});window.addEventListener('blur',()=>{this.release();this.pointerTarget=0;},{signal});
    document.addEventListener('visibilitychange',()=>{
      const now=performance.now();
      if(document.hidden)this.hiddenAt=now;
      else if(this.hiddenAt&&!this.paused){const delta=now-this.hiddenAt;this.born+=delta;this.morphTransition.start+=delta;this.cakeTransitionStart+=delta;this.transportStart+=delta;}
      this.hidden=document.hidden;this.release();this.last=now;
    },{signal});
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.setPaused(true);this.onError?.('图形资源暂时中断，请点击重新加载恢复画面。');},{signal});
  }
  resize(){
    const w=this.host.clientWidth,h=this.host.clientHeight;this.width=w;this.height=h;const a=w/h;
    const height=a<.7?6.9:a<1.1?6.8:6.2;
    this.viewHeight=height;this.camera.left=-height*a/2;this.camera.right=height*a/2;this.camera.top=height/2;this.camera.bottom=-height/2;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h);
    this.baseX=w>760?(w>1100?height*a*.135:height*a*.17):0;
    this.baseY=w>760?.05:-.95;this.baseScale=w>760?1:(h<760?.53:.62);
    this.sculpture.geometry.setDrawRange(0,this.lowQuality?50000:w<760?65000:this.assets.meta.count);
    this.group.position.set(this.baseX,this.baseY+(this.state.stage==='choose'?(w>760?-.05:.18):0),0);this.group.scale.setScalar(this.baseScale/this.cameraScale);this.needsRender=true;
  }
  frame(now){
    if(this.disposed)return;this.raf=requestAnimationFrame(this.frame);
    const elapsedFrame=(now-this.last)/1000;const dt=Math.min(elapsedFrame,.20);this.last=now;if(this.hidden)return;
    if(this.paused&&Math.abs(this.light-this.theme)<.001&&!this.needsRender)return;
    this.needsRender=false;
    if(!this.paused){
      if(!this.lowQuality&&this.total>3&&document.hasFocus()&&elapsedFrame<.3){
        this.frameTimes.push(elapsedFrame);
        if(this.frameTimes.length===90){
          const median=[...this.frameTimes].sort((a,b)=>a-b)[45];this.frameTimes=[];
          if(median>.045){this.lowQuality=true;this.dpr=Math.min(devicePixelRatio,1.15);this.renderer.setPixelRatio(this.dpr);this.renderer.setSize(this.width,this.height);for(const u of [this.u,this.su,this.mu])u.uDpr.value=this.dpr;this.sculpture.geometry.setDrawRange(0,50000);this.mini.geometry.setDrawRange(0,5000);}
        }
      }
      this.total+=dt;this.time+=dt*(this.reduced?.20:1);
      const elapsed=this.press&&!this.isDragging?(now-this.press.at)/1000:0;
      this.hold=elapsed>.25?Math.min(1,(elapsed-.25)/1.4):0;
      this.onHold?.(this.hold,!!this.press&&!this.isDragging);
      const choose=this.state.stage==='choose',smoke=this.state.stage==='smoke';
      const transition=this.morphTransition;
      this.morph=THREE.MathUtils.lerp(transition.from,transition.to,ease(THREE.MathUtils.clamp((now-transition.start)/(this.reduced?200:1500),0,1)));
      this.u.uCakeMix.value=ease(THREE.MathUtils.clamp((now-this.cakeTransitionStart)/(this.reduced?200:950),0,1));
      this.explode=damp(this.explode,smoke?0:this.hold,dt,4);
      this.gather=damp(this.gather,smoke?this.hold:0,dt,3.2);
      this.intro=this.reduced?0:1-ease(THREE.MathUtils.clamp((now-this.born)/1700,0,1));
      this.transport=THREE.MathUtils.clamp((now-this.transportStart)/1700,0,1);
      this.smokeOpacity=damp(this.smokeOpacity,smoke&&this.transport>.55?1:0,dt,2);
      this.rotation.x=damp(this.rotation.x,this.targetRotation.x,dt,4);this.rotation.y=damp(this.rotation.y,this.targetRotation.y,dt,4);
      const sway=this.reduced?0:Math.sin(this.time*.24)*.035*(1-this.morph);
      this.group.rotation.set(this.rotation.x,this.rotation.y+sway,0);
      this.group.position.set(this.baseX,this.baseY+(choose?(this.width>760?-.05:.18):0),0);
      this.group.scale.setScalar(this.baseScale/this.cameraScale);
      this.pointerActive=damp(this.pointerActive,this.pointerTarget,dt,5);
    }
    this.light=damp(this.light,this.theme,dt,5);
    this.u.uTime.value=this.time;this.u.uMorph.value=this.morph;this.u.uExplode.value=this.explode;this.u.uIntro.value=this.intro;this.u.uLight.value=this.light;this.u.uMouseActive.value=this.pointerActive;
    this.u.uPresence.value=1-this.gather*.76;
    this.depthProxy.visible=this.morph<.025&&this.explode<.025&&this.intro<.025;
    this.su.uTime.value=this.time;this.su.uOpacity.value=this.smokeOpacity;this.su.uGather.value=this.gather;this.su.uLight.value=this.light;
    this.group.updateMatrixWorld();this.su.uMouse.value.copy(this.pointer);this.group.worldToLocal(this.su.uMouse.value);this.su.uMouseActive.value=this.pointerActive;
    const t=ease(this.transport),smoke=this.state.stage==='smoke';
    this.mini.position.set(0,THREE.MathUtils.lerp(.5,this.bowl.y-.08,t),THREE.MathUtils.lerp(1.3,this.bowl.z,t));this.mini.scale.setScalar(THREE.MathUtils.lerp(.65,.21,t));this.mini.rotation.x=-1.20*t;
    this.mu.uOpacity.value=smoke?Math.min(1,this.transport*4):0;this.mu.uLight.value=this.light;
    this.smoke.visible=this.smokeOpacity>.005;this.mini.visible=this.mu.uOpacity.value>.005;
    this.renderer.render(this.scene,this.camera);
  }
  dispose(){this.disposed=true;cancelAnimationFrame(this.raf);this.controller.abort();this.scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});this.renderer.dispose();this.renderer.domElement.remove();}
}
