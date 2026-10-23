import {createState,reduce} from './state.mjs';

const $=id=>document.getElementById(id);
const root=$('experience'),host=$('canvas-host');
let state=createState(),scene=null,ready=false,pauseBeforeDialog=false,copyTimer;
const chapterData={
  observe:{title:'以香为引，<br>万粒成形。',description:'石有其形，香有余韵。<br>让一次轻触，唤醒惠安的温柔。',button:'选一枚香饼',caption:'从一尊石雕，开始一场香的旅程。',guide:'移动扰动<span class="guide-separator">/</span>拖动转向<span class="guide-separator">/</span>长按散开',name:'惠安女 · 承香',material:'白麻石的形，粒子的息',roman:'I'},
  choose:{title:'一纹一香，<br>各有回响。',description:'六式香饼，六种相遇。<br>选一枚，让纹样在眼前舒展。',button:'置香入盘',caption:'下方选择香饼，再将它置入香盘。',guide:'点击选香<span class="guide-separator">/</span>移动扰动<span class="guide-separator">/</span>拖动微转',name:'',material:'',roman:'II'},
  smoke:{title:'循一缕烟，<br>见一方心。',description:'移动鼠标，让香随你流转。<br>按住片刻，烟中自有花纹。',button:'换一枚香饼',caption:'长按凝纹，松开归于烟。',guide:'移动引烟<span class="guide-separator">/</span>长按凝纹<span class="guide-separator">/</span>松开释香',name:'',material:'',roman:'III'}
};
let cakeInfo=[];
function announce(message){$('announcement').textContent=message;}
function storedTheme(){try{return localStorage.getItem('huixin-theme')==='light'?'light':'dark';}catch{return 'dark';}}
let theme=storedTheme();
function setTheme(value){theme=value;document.documentElement.dataset.theme=value;document.querySelector('meta[name="theme-color"]').content=value==='light'?'#f6f6f4':'#0b0b0c';$('theme').setAttribute('aria-label',value==='light'?'切换到黑底':'切换到白底');scene?.setTheme(value==='light');try{localStorage.setItem('huixin-theme',value);}catch{}}
setTheme(theme);

function renderCopy(animate=true){
  const d=chapterData[state.stage],cake=cakeInfo[state.selected];
  const update=()=>{$('hero-title').innerHTML=d.title;$('description').innerHTML=state.stage==='choose'&&cake?cake.line+'<br>选定一式，让香与纹相遇。':d.description;$('copy-block').classList.remove('changing');};
  clearTimeout(copyTimer);if(animate){$('copy-block').classList.add('changing');copyTimer=setTimeout(update,170);}else update();
  $('primary-label').textContent=d.button;$('chapter-caption').textContent=d.caption;$('guide-text').innerHTML=d.guide;
  $('object-name').textContent=state.stage==='observe'?d.name:`${cake?.name||'环花'} · ${state.stage==='smoke'?'香已入盘':'纹样香饼'}`;
  $('object-material').textContent=state.stage==='observe'?d.material:state.stage==='smoke'?'以鼠标为风，长按让纹显现':cake?.line||'';
  $('object-index').textContent=state.stage==='choose'?(cake?.roman||'I'):d.roman;
  root.dataset.stage=state.stage;
  $('cake-picker').hidden=state.stage!=='choose';
  document.querySelectorAll('.chapters button').forEach(b=>{if(b.dataset.stage===state.stage)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});
  document.querySelectorAll('.cake-option').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===state.selected)));
  host.setAttribute('aria-label',`粒子作品画面，${state.stage==='smoke'?'移动鼠标引烟，长按凝纹':state.stage==='choose'?'移动鼠标扰动香饼，拖动微转':'移动鼠标扰动石雕，拖动转向，长按散开'}`);
}
function dispatch(action){if(!ready)return;scene.setPaused(false);state=reduce(state,action);scene.setState(state);renderCopy();announce(`${{observe:'观形',choose:'选香',smoke:'引烟'}[state.stage]}。${state.stage==='smoke'?`已放入${cakeInfo[state.selected].name}香饼。长按鼠标凝聚纹样。`:state.stage==='choose'?`当前选择${cakeInfo[state.selected].name}。`:''}`);}
function showError(message){ready=false;root.classList.remove('ready');$('loading').hidden=true;$('error-panel').hidden=false;$('error-detail').textContent=message;$('primary').disabled=true;document.querySelectorAll('.chapters button').forEach(b=>b.disabled=true);scene?.setPaused(true);}
function onHold(amount,pressed){$('hold-progress').classList.toggle('active',amount>.01);$('hold-progress').style.setProperty('--hold',`${amount*100}%`);$('hold-label').textContent=state.stage==='smoke'?'松开，让香继续流动':'松开，形自归来';$('cursor-halo').classList.toggle('pressing',pressed);$('cursor-label').textContent=pressed?(state.stage==='smoke'?'纹':'散'):'';}

document.querySelectorAll('.chapters button').forEach(b=>{b.disabled=true;b.addEventListener('click',()=>dispatch({type:'stage',stage:b.dataset.stage}));});
$('primary').addEventListener('click',()=>{if(state.stage==='choose')dispatch({type:'ignite'});else dispatch({type:'stage',stage:'choose'});});
$('theme').addEventListener('click',()=>setTheme(theme==='dark'?'light':'dark'));
$('reset').addEventListener('click',()=>{if(!ready)return;scene.setPaused(false);scene.resetView();dispatch({type:'reset'});announce('已回到观形，视角与粒子恢复原位。');});
$('home').addEventListener('click',e=>{e.preventDefault();$('reset').click();});
function updatePause(paused){root.classList.toggle('paused',paused);$('pause').setAttribute('aria-label',paused?'继续动态':'暂停动态');$('pause').title=paused?'继续动态':'暂停动态';$('pause-icon').innerHTML=paused?'<path d="M5 3l8 5-8 5Z"/>':'<path d="M5 3v10M11 3v10"/>';if(paused)$('cursor-halo').classList.remove('visible');}
$('pause').addEventListener('click',()=>{if(!scene||!ready)return;scene.setPaused(!scene.paused);announce(scene.paused?'动态已暂停，点击继续动态恢复。':'动态已继续。');});
$('fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{announce('此窗口暂不支持全屏，可以在独立浏览器中打开。');}});
if(!document.fullscreenEnabled)$('fullscreen').hidden=true;
document.addEventListener('fullscreenchange',()=>{const full=!!document.fullscreenElement;$('fullscreen').setAttribute('aria-label',full?'退出全屏':'进入全屏');$('fullscreen').title=full?'退出全屏':'进入全屏';});
const dialog=$('about-dialog');
$('about').addEventListener('click',()=>{pauseBeforeDialog=scene?.paused??false;scene?.setPaused(true);dialog.showModal();});
$('close-about').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{if(ready)scene?.setPaused(pauseBeforeDialog);$('about').focus();});
dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();});
$('retry').addEventListener('click',()=>location.reload());
host.addEventListener('pointermove',e=>{const halo=$('cursor-halo');halo.style.transform=`translate3d(${e.clientX}px,${e.clientY}px,0) translate(-50%,-50%)`;halo.classList.toggle('visible',ready&&!scene?.paused);});
host.addEventListener('pointerleave',()=>$('cursor-halo').classList.remove('visible'));
window.addEventListener('blur',()=>$('cursor-halo').classList.remove('visible'));
document.addEventListener('keydown',e=>{if(e.code==='Space'&&!dialog.open&&(e.target===document.body||e.target===host)){e.preventDefault();$('pause').click();}});

async function start(){
  try{
    const {ParticleScene,loadAssets,CAKES}=await import('./scene.mjs');cakeInfo=CAKES;
    const assets=await loadAssets(message=>$('loading-detail').textContent=message);
    CAKES.forEach((cake,index)=>{
      const button=document.createElement('button');button.className='cake-option';button.setAttribute('aria-label',`选择${cake.name}香饼`);button.setAttribute('aria-pressed',String(index===state.selected));
      const small=document.createElement('small');small.textContent=String(index+1).padStart(2,'0');
      const name=document.createElement('span');name.textContent=cake.name;assets.cakes[index].thumb.setAttribute('aria-hidden','true');
      button.append(small,assets.cakes[index].thumb,name);button.addEventListener('click',()=>dispatch({type:'select',index}));$('cake-list').append(button);
    });
    scene=new ParticleScene(host,assets,{onHold,onError:showError,onPause:updatePause});scene.setTheme(theme==='light');if(dialog.open)scene.setPaused(true);
    ready=true;root.classList.add('ready');$('loading').hidden=true;$('primary').disabled=false;document.querySelectorAll('.chapters button').forEach(b=>b.disabled=false);renderCopy(false);announce('粒子画面已就绪。移动鼠标探索石雕，或选择一枚香饼。');
    // A visible loading indicator must not survive an actual WebGL initialization failure.
    if(!scene.renderer.getContext())showError('未能启动三维画面，请启用浏览器硬件加速后重新加载。');
  }catch(error){console.error('Experience initialization:',error);scene?.dispose();scene=null;const message=error.name==='AbortError'?'素材加载时间较长，请检查网络后重新加载。':/素材|香饼|浏览器|三维|硬件/.test(error.message)?error.message:'画面加载未完成，请检查连接后重试。';showError(message);}
}
start();
