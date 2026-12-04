(()=>{
  const $=s=>document.querySelector(s);
  const bed=$('#orbit'),poster=$('#poster'),note=$('#orbit-note'),buttons=[...document.querySelectorAll('[data-gesture]')];
  const play=$('#play'),skeleton=$('#skeleton');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const gestures={open:{name:'张开',v:[0,0]},point:{name:'指向',v:[1,0]},close:{name:'握合',v:[0,1]}};
  let gesture='open',fingers=[0,0],bones=handDisplay.pose(0,0),camera=handRotation.neutral;
  let canvas,draw,frame=0,gestureFrame=0,playTimer=null,visualReady=false;
  const pointers=new Map();

  // This trace is an illustrative hand input, driven by the same gesture clock as the CAD links.
  function drawInput(){
    const ctx=skeleton.getContext('2d');
    if(!ctx)return;
    const w=skeleton.width,h=skeleton.height;
    ctx.clearRect(0,0,w,h);ctx.save();ctx.scale(w/120,h/110);
    const [point,close]=fingers;
    const wrist=[53,103],bases=[[36,79],[43,58],[57,55],[70,58],[82,65]];
    const tips=[[-25,-31],[-8,-47],[0,-51],[6,-45],[11,-33]];
    const chains=bases.map(([x,y],i)=>{
      const flex=i===0?.51*point+.82*close:i===1?.035*point+close:.93*point+close;
      const [dx,dy]=tips[i];const chain=[[x,y]];
      for(const t of [.34,.68,1]){
        const curl=flex*t;
        chain.push([x+dx*t+(i===0?32:-(i-1)*2)*curl*t,y+dy*t*(1-.99*curl)+12*curl*t]);
      }
      return chain;
    });
    ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=2;ctx.strokeStyle='#a32444';
    function line(nodes){
      ctx.beginPath();nodes.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
    }
    line([wrist,...bases,wrist]);
    chains.forEach(chain=>{line(chain);chain.forEach(([x,y],i)=>{
      ctx.beginPath();ctx.arc(x,y,i===3?2.25:1.8,0,Math.PI*2);ctx.fillStyle=i===3?'#821435':'#bd536e';ctx.fill();
    });});
    ctx.restore();
  }
  function repaint(){
    if(frame||!draw)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      const r=bed.getBoundingClientRect();if(!r.width||!r.height)return;
      const dpr=canvas.dataset.renderer==='software'?Math.min(devicePixelRatio||1,440/Math.max(r.width,r.height)):Math.min(devicePixelRatio||1,2);
      const w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));
      if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
      draw(handRotation.matrix(camera),w,h,bones);canvas.hidden=false;poster.hidden=true;
    });
  }
  function paintFingers(a){
    fingers=a;bones=handDisplay.pose(a[0],a[1]);drawInput();repaint();
  }
  function stopPlay(){
    clearInterval(playTimer);playTimer=null;play.setAttribute('aria-pressed','false');$('#play-text').textContent='播放动作演示';
  }
  function selectGesture(key){
    gesture=key;
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.gesture===key)));
    $('#gesture-label').textContent=gestures[key].name;
    cancelAnimationFrame(gestureFrame);
    const from=fingers.slice(),to=gestures[key].v,start=performance.now();
    if(reduced.matches){paintFingers(to.slice());return;}
    function step(now){
      const t=Math.min(1,(now-start)/450),a=t*t*(3-2*t);
      paintFingers([from[0]+a*(to[0]-from[0]),from[1]+a*(to[1]-from[1])]);
      if(t<1)gestureFrame=requestAnimationFrame(step);
    }
    gestureFrame=requestAnimationFrame(step);
  }
  buttons.forEach(b=>b.addEventListener('click',()=>{stopPlay();selectGesture(b.dataset.gesture);}));
  play.addEventListener('click',()=>{
    if(playTimer!==null){stopPlay();return;}
    const cycle=['open','point','close'];
    function advance(){selectGesture(cycle[(cycle.indexOf(gesture)+1)%cycle.length]);}
    play.setAttribute('aria-pressed','true');$('#play-text').textContent='暂停动作演示';
    if(matchMedia('(max-width:760px)').matches)$('#demo').scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'});
    advance();playTimer=setInterval(advance,1750);
  });
  const motion=handRotation.motion((q,state)=>{
    camera=q;note.textContent=state==='returning'?'视角回正中':state==='free'?'自由视角':'拖动模型翻转';repaint();
  });
  function bounds(){
    const r=bed.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,Math.min(r.width,r.height)];
  }
  function angular(ax,ay,bx,by,min=3){
    if(Math.hypot(ax,ay)<min||Math.hypot(bx,by)<min)return 0;
    return -Math.atan2(ax*by-ay*bx,ax*bx+ay*by);
  }
  bed.addEventListener('pointerdown',e=>{
    if(e.button!==0||pointers.size>=2||pointers.has(e.pointerId))return;
    const [cx,cy,size]=bounds(),x=e.clientX,y=e.clientY;
    pointers.set(e.pointerId,{x,y,rim:Math.hypot(x-cx,y-cy)>.4*size,shift:e.shiftKey});
    bed.setPointerCapture(e.pointerId);bed.classList.add('grabbing');motion.begin();
  });
  bed.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);
    if(!p)return;
    const x=e.clientX,y=e.clientY,dx=x-p.x,dy=y-p.y;
    if(!dx&&!dy)return;
    const [cx,cy,size]=bounds(),rate=2*Math.PI/Math.max(1,size);
    if(pointers.size===2){
      const o=[...pointers.values()].find(v=>v!==p);
      motion.rotate(0,0,1,angular(p.x-o.x,p.y-o.y,x-o.x,y-o.y,12));
    }else if(p.shift){motion.rotate(0,0,1,-dx*rate);}
    else if(p.rim){motion.rotate(0,0,1,angular(p.x-cx,p.y-cy,x-cx,y-cy,size*.12));}
    else{motion.rotate(dy,dx,0,Math.hypot(dx,dy)*rate);}
    p.x=x;p.y=y;
  });
  function finish(e){
    if(!pointers.delete(e.pointerId))return;
    if(!pointers.size)bed.classList.remove('grabbing');
    else{const p=pointers.values().next().value,[cx,cy,size]=bounds();p.rim=Math.hypot(p.x-cx,p.y-cy)>.4*size;}
  }
  ['pointerup','pointercancel','lostpointercapture'].forEach(type=>bed.addEventListener(type,finish));
  bed.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.key==='Home'){e.preventDefault();motion.reset();return;}
    const directions={arrowleft:[0,-1,0],arrowright:[0,1,0],arrowup:[-1,0,0],arrowdown:[1,0,0],q:[0,0,1],e:[0,0,-1]};
    const axis=directions[e.key.toLowerCase()];if(axis){e.preventDefault();motion.rotate(...axis,15*handRotation.degree);}
  });
  $('#reset').addEventListener('click',motion.reset);
  async function initializeModel(){
    const data=handDisplay.geometry(),atlas=new Image();atlas.src=handModel.atlas;await atlas.decode();
    function install(software=false){
      let next=document.createElement('canvas'),nextDraw;
      next.setAttribute('aria-hidden','true');next.hidden=true;
      if(!software){
        try{
          const gl=next.getContext('webgl',{alpha:true,antialias:true,depth:true});
          if(!gl)throw Error('WebGL unavailable');
          nextDraw=handDisplay.gpu(gl,data,atlas);next.dataset.renderer='webgl';
          next.addEventListener('webglcontextlost',e=>{e.preventDefault();if(canvas===next)install(true);});
        }catch{install(true);return;}
      }else{
        const ctx=next.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
        nextDraw=makeHandCanvas(ctx,data,atlas);next.dataset.renderer='software';
      }
      if(canvas)canvas.remove();canvas=next;draw=nextDraw;bed.append(canvas);visualReady=true;repaint();
    }
    install();
  }
  initializeModel().catch(()=>{if(!visualReady){note.textContent='默认模型图';poster.hidden=false;}});
  new ResizeObserver(repaint).observe(bed);drawInput();
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stopPlay();pointers.clear();bed.classList.remove('grabbing');motion.reset();}});
  const tabs=[...document.querySelectorAll('[data-flow]')];
  function showFlow(next,focus=false){
    tabs.forEach(t=>{
      const active=t===next;t.setAttribute('aria-selected',String(active));t.tabIndex=active?0:-1;
      document.getElementById(t.getAttribute('aria-controls')).hidden=!active;
    });
    if(focus)next.focus();
  }
  tabs.forEach((t,i)=>{
    t.addEventListener('click',()=>showFlow(t));
    t.addEventListener('keydown',e=>{
      let next;
      if(e.key==='ArrowRight')next=(i+1)%tabs.length;else if(e.key==='ArrowLeft')next=(i-1+tabs.length)%tabs.length;
      else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;
      e.preventDefault();showFlow(tabs[next],true);
    });
  });
})();
