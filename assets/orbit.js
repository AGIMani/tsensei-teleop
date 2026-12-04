// The interaction rotation is relative to the CAD catalog pose. Quaternions are [x,y,z,w].
const handRotation=(()=>{
  const neutral=[0,0,0,1];
  const degree=Math.PI/180;
  function turn(x,y,z,angle) {
    const length=Math.hypot(x,y,z);
    if(!length) return neutral;
    const s=Math.sin(angle/2)/length;
    return [x*s,y*s,z*s,Math.cos(angle/2)];
  }
  function compose(a,b) {
    const [x,y,z,w]=a,[i,j,k,r]=b;
    const q=[w*i+x*r+y*k-z*j,w*j-x*k+y*r+z*i,w*k+x*j-y*i+z*r,w*r-x*i-y*j-z*k];
    const n=Math.hypot(...q);
    return q.map(v=>v/n);
  }
  const catalog=compose(turn(1,0,0,6*degree),turn(0,1,0,155*degree));
  function matrix(pose) {
    const [x,y,z,w]=compose(pose,catalog);
    return new Float32Array([
      1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y),
      2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x),
      2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)
    ]);
  }
  function isNeutral(q) {return Math.hypot(q[0],q[1],q[2])<1e-7;}
  function towardDefault(start,amount) {
    if(amount>=1) return neutral;
    // q and -q are the same pose. Choose the shorter arc back to identity.
    const sign=start[3]<0?-1:1;
    const sine=Math.hypot(start[0],start[1],start[2]);
    if(sine<1e-9) return neutral;
    const halfAngle=Math.atan2(sine,Math.abs(start[3]))*(1-amount);
    const k=sign*Math.sin(halfAngle)/sine;
    return [start[0]*k,start[1]*k,start[2]*k,Math.cos(halfAngle)];
  }
  function motion(changed,clock=window) {
    let pose=neutral,idle=null,animation=null,mode='default';
    function clear() {
      if(idle!==null) clock.clearTimeout(idle);
      if(animation!==null) clock.cancelAnimationFrame(animation);
      idle=animation=null;
    }
    function publish(next,state) {
      pose=next;mode=state;changed(pose,mode);
    }
    function reset() {clear();publish(neutral,'default');}
    function returnHome() {
      idle=null;
      if(clock.matchMedia('(prefers-reduced-motion: reduce)').matches) {reset();return;}
      const start=pose,began=clock.performance.now();
      publish(start,'returning');
      function step(now) {
        const t=Math.min(1,Math.max(0,(now-began)/280));
        if(t===1) {reset();return;}
        publish(towardDefault(start,t*t*(3-2*t)),'returning');
        animation=clock.requestAnimationFrame(step);
      }
      animation=clock.requestAnimationFrame(step);
    }
    function activate(next) {
      clear();
      if(isNeutral(next)) {publish(neutral,'default');return;}
      publish(next,'free');
      idle=clock.setTimeout(returnHome,1000);
    }
    return {
      begin(){if(mode==='returning') activate(pose);},
      rotate(x,y,z,angle){if(angle) activate(compose(turn(x,y,z,angle),pose));},
      reset
    };
  }
  return {neutral,degree,matrix,motion};
})();
