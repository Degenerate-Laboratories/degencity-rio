// The approved artwork occupies the middle 768 units of a 1344 × 768 frame.
// Only the transparent vapor and bubbles move. Leave the lettering on the still.
export function animateCreditsLogo(canvas:HTMLCanvasElement){
  const ctx=canvas.getContext("2d");
  if(!ctx || !window.IntersectionObserver)return;
  const g=ctx;
  const {sin,cos,PI,sqrt}=Math, tau=PI*2;
  let t=0,prev=0,frame=0,visible=false,paused=false;

  function glow(x:number,y:number,w:number,h:number,color:string,alpha:number){
   g.save();g.translate(x,y);g.scale(w,h);g.globalAlpha=alpha
   const a=g.createRadialGradient(0,0,0,0,0,1)
   a.addColorStop(0,color);a.addColorStop(1,'transparent')
   g.fillStyle=a;g.fillRect(-1,-1,2,2);g.restore()
  }
  function smoke(){
   const dye=g.createLinearGradient(0,382,0,0)
   for(const [p,v] of [[0,'#ff5981'],[.14,'#ff18c3'],[.29,'#a34afa'],[.34,'transparent'],[.57,'transparent'],[.65,'#197eff'],[.92,'#18e8ff'],[1,'#44e5ff']] as const)dye.addColorStop(p,v)
   g.strokeStyle=dye
   // Each filament follows a rising parcel of vapor. Smaller eddies open out with height.
   for(let branch=-1;branch<=1;branch++){
    for(let j=0;j<38;j++){
     const f=j/37-.5
     g.beginPath()
     for(let h=0;h<395;h+=3){
      const u=h/390,age=h/66-t, swirl=age*2.25+branch*.6
      const spread=1-Math.exp(-h/61)
      const center=666+spread*(branch*92*sin(2.48*u)+28*sin(swirl)+14*sin(age*4.1+branch+t*.42)+23*sin(age*.91+branch))
      const roll=age*3.3+branch*2+f*.9
      const x=center+(6+spread*49)*f*(.7+sin(roll)) + spread*10*sin(roll*2.1+f*2)
      const y=382-h+spread*(14*cos(roll+f)+7*sin(swirl*2))
      g.lineTo(x,y)
     }
     g.globalAlpha=(branch===0?1:.62)*(.016+.023*cos(f*PI))
     g.lineWidth=1.25;g.stroke()
     if(j%4===0){g.globalAlpha*=.62;g.lineWidth=12;g.stroke();g.globalAlpha*=.36;g.lineWidth=34;g.stroke()}
    }
   }
   g.globalAlpha=1
   for(let i=0;i<52;i++){
    const a=(i*.618+t*(.14+.04*sin(i)))%1, y=380-390*a
    if(y>145&&y<280)continue
    const x=666+sqrt(a)*(116*sin(i*31)+27*cos(a*13+i))
    const brightness=sin(PI*a)**2*(.55+.4*sin(t*3+i))*Math.min(1,Math.abs(y-212)/95)
    glow(x,y,3,3,a<.5?'#fe61f4':'#60eaff',brightness)
   }
   glow(667,387,58,16,'#ff4c9c',.28+.16*sin(3*t))
  }
  function potion(){
   glow(654,659,107,81,'#0c92ff',.25+.14*sin(t*2.8))
   glow(660,742,177,14,'#008aff',.3+.18*sin(t*2.8-.6))
   for(let i=0;i<25;i++){
    const a=(i*.381966+t*(.29+.11*cos(i)))%1
    const x=663+sin(i*22.3)*(26+63*a)+5*sin(14*a+i)
    const y=719-a*127, r=(2+2.4*(1+sin(i*74)))*(.55+.6*a)
    g.beginPath()
    if(y>603){
     g.globalAlpha=Math.min(.84,a*5,(y-603)/6)
     g.arc(x,y,r,0,tau);g.strokeStyle='#86e2ff';g.lineWidth=.95;g.stroke()
     g.beginPath();g.arc(x,y,r*.68,3.5,4.9);g.strokeStyle='white';g.lineWidth=1.45;g.stroke()
    }else{
     const p=(603-y)/11
     g.globalAlpha=(1-p)*.75
     g.ellipse(x,600,4+p*19,1+p*2,0,0,tau);g.strokeStyle='#bafaff';g.lineWidth=1;g.stroke()
    }
   }
   g.globalAlpha=1
  }

  function draw(now:number){
    if(prev && now-prev<1000/30-1){
      frame=requestAnimationFrame(draw);
      return;
    }
    if(prev)t+=Math.min(.08,(now-prev)/1000);
    prev=now;
    const w=Math.min(1254,Math.ceil(canvas.clientWidth*devicePixelRatio));
    if(canvas.width!==w || canvas.height!==w){
      canvas.width=canvas.height=w;
      g.setTransform(w/768,0,0,w/768,-288*w/768,0);
      g.globalCompositeOperation="lighter";
    }
    g.clearRect(288,0,768,768);
    smoke();
    potion();
    frame=requestAnimationFrame(draw);
  }
  function sync(){
    cancelAnimationFrame(frame);
    prev=0;
    if(visible&&!paused)frame=requestAnimationFrame(draw);
  }
  const observer=new IntersectionObserver(entries=>{
    visible=entries[entries.length-1].isIntersecting;
    sync();
  });
  observer.observe(canvas);
  return {
    pause(value:boolean){paused=value;sync();},
    dispose(){paused=true;observer.disconnect();cancelAnimationFrame(frame);}
  };
}
