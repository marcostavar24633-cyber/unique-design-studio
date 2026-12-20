// Reuse the exported picture elements so mobile crops follow media queries.
function mountCover(){
 const hero=document.querySelector('.hero--immersive');
 const bg=hero?.querySelector('.hero__bg');
 const first=bg?.querySelector('img');
 if(!first)return;
 const frames=[first],seen=new Set([first.src]);
 for(const img of document.querySelectorAll('.gallery img')){
  if(seen.has(img.src))continue;
  seen.add(img.src);
  frames.push(img);
 }
 if(frames.length<2)return;
 const en=document.documentElement.lang.startsWith('en');
 const bar=document.createElement('div');
 bar.className='cover-gallery';
 bar.innerHTML='<span role="status"></span><button type="button">←</button><button type="button">→</button>';
 const [prev,next]=bar.querySelectorAll('button');
 prev.ariaLabel=en?'Previous photograph':'Предыдущее фото';
 next.ariaLabel=en?'Next photograph':'Следующее фото';
 const status=bar.firstChild;
 let index=0,request=0,active=null;
 function describe(){
  const photo=frames[index];
  const caption=photo.closest('figure')?.querySelector('figcaption')?.textContent||photo.alt;
  status.textContent=String(index+1).padStart(2,'0')+' / '+String(frames.length).padStart(2,'0')+'   '+caption;
 }
 async function move(step){
  const token=++request;
  index=(index+step+frames.length)%frames.length;
  const source=frames[index];
  const layer=(source.closest('picture')||source).cloneNode(true);
  const img=layer.querySelector('img')||layer;
  img.loading='eager';
  layer.classList.add('cover-frame');
  try{await img.decode();}
  catch{
   if(token===request)status.textContent=en?'Photograph unavailable':'Фото недоступно';
   return;
  }
  if(token!==request)return;
  active?.remove();
  active=null;
  if(index){
   bg.append(layer);
   active=layer;
  }
  first.setAttribute('aria-hidden',String(Boolean(index)));
  describe();
 }
 prev.onclick=()=>move(-1);
 next.onclick=()=>move(1);
 bar.onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();
   move(e.key==='ArrowLeft'?-1:1);
  }
 };
 describe();
 hero.querySelector('.hero__content').append(bar);
}

export function coverGalleryMarkup(){
 return `<style>
.hero__bg .cover-frame,.hero__bg .cover-frame img{display:block;position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
body.arch-immersive:has(.cover-gallery) .site-head .nav{background:#121212eb!important;color:white!important}
body.arch-immersive:has(.cover-gallery) .site-head .nav a:not(.nav__cta){color:white!important}
body.arch-immersive:has(.cover-gallery) :is(.site-head,.hero) a.ds-button[data-cta]{background:white!important;color:#161616!important;border-color:white!important;text-shadow:none!important;box-shadow:none!important}
body.arch-immersive main#main .hero.hero--immersive:has(.cover-gallery) .hero__content{box-sizing:border-box;padding-inline:5vw!important;text-align:left!important;align-items:flex-start!important}
body.arch-immersive main#main .hero:has(.cover-gallery) .hero__content :is(h1,.kicker,.lede,.actions){margin-inline:0!important;text-align:left!important;justify-content:flex-start!important;text-shadow:none!important}
body.arch-immersive main#main .hero:has(.cover-gallery) .hero__content h1{max-width:14ch!important;white-space:normal!important;font-size:clamp(34px,7vw,100px)!important;line-height:1.04!important;overflow-wrap:anywhere}
.cover-gallery{display:flex;align-items:center;width:100%;gap:12px;margin-top:clamp(32px,8vh,96px);border-top:1px solid #fff6;padding-top:20px;color:white;text-align:left}
.cover-gallery span{flex:1;white-space:pre-wrap;overflow-wrap:anywhere;font:500 15px/1.45 system-ui;font-variant-numeric:tabular-nums}
.cover-gallery button{width:48px;height:48px;border-radius:50%;border:1px solid #fffa;color:white;background:#0004;font:22px system-ui;cursor:pointer}
.cover-gallery button:is(:hover,:focus-visible){color:#111;background:white}
@media(max-width:600px){.cover-gallery{display:grid;grid-template-columns:1fr auto auto;gap:8px;margin-top:32px;padding-top:14px}.cover-gallery span{font-size:13px}}
@media(prefers-reduced-motion:no-preference){.cover-frame{animation:coverIn .45s ease-out}@keyframes coverIn{from{opacity:0;transform:scale(1.035)}}}
@media print{.cover-gallery{display:none}}
</style><script>(${mountCover.toString()})()</script>`;
}
