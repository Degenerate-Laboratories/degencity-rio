import * as T from "three/webgpu";

// One sheet per colourway. The wing and tail artwork is drawn in plan,
// the fuselage band in unfolded half-sections. Keep each panel inside
// its own gutter so the mip chain holds up in the chase camera.
export const livery={
  white:[1505,978],hull:[16,16,1480,255],wing:[16,302,645,700],
  port:[692,300,385,304],starboard:[1100,300,385,304],tail:[696,640,546,360],
  leftDuct:[1264,640,248,158],rightDuct:[1264,820,248,158],
};
export function araraPaint(police:boolean){
  if(typeof document==="undefined")return null;
  const c=document.createElement("canvas");c.width=1536;c.height=1024;
  const g=c.getContext("2d")!;
  const dark=police?"#19364e":"#374941",base=police?"#385d7d":"#788675";
  const light=police?"#6284a2":"#a0ac92",trim=police?"#ff8625":"#ecd074",paper="#efeee1";
  const line="#121b2e9e",edge="#ffffef4a";
  const fill=(ink:string,x:number,y:number,w:number,h:number)=>{g.fillStyle=ink;g.fillRect(x,y,w,h);};
  function polygon(ink:string,...xy:number[]){
    g.fillStyle=ink;g.beginPath();
    for(let i=0;i<xy.length;i+=2)g.lineTo(xy[i],xy[i+1]);
    g.closePath();g.fill();
  }
  function seam(x:number,y:number,X:number,Y:number,studs=false){
    for(const dy of [1.6,0]){
      g.strokeStyle=dy?edge:line;g.lineWidth=dy?1:1.9;
      g.beginPath();g.moveTo(x,y+dy);g.lineTo(X,Y+dy);g.stroke();
    }
    if(!studs)return;
    const n=Math.ceil(Math.hypot(X-x,Y-y)/10);
    for(let i=0;i<n;i++)fill(edge,x+(X-x)*i/n,y+4+(Y-y)*i/n,1.8,1.8);
  }
  function hatch(x:number,y:number,w:number,h:number){
    g.lineWidth=2;g.strokeStyle=line;
    g.beginPath();g.roundRect(x,y,w,h,5);g.stroke();
    for(const dx of [4,w-6])for(const dy of [4,h-6])fill(edge,x+dx,y+dy,2,2);
  }
  function grille(x:number,y:number,n:number){
    for(let i=0;i<n;i++){fill("#0b1b29",x,y+i*6,41,4);fill(edge,x,y+i*6+4,41,1);}
  }
  function panel([x,y,w,h]:number[],draw:()=>void){
    g.save();g.translate(x,y);
    g.fillStyle=base;g.fillRect(-8,-8,w+16,h+16);
    g.beginPath();g.rect(-6,-6,w+12,h+12);g.clip();
    draw();g.restore();
  }
  // The stylised Arara crest reads from either side of the wing.
  function crest(x:number,y:number,k:number){
    g.save();g.translate(x,y);g.scale(k,k);
    polygon(paper,-64,-51,0,-20,64,-51,0,61);
    polygon(dark,-58,-45,0,-16,58,-45,0,56);
    polygon(trim,-44,-28,0,-8,44,-28,22,-1,0,10,-22,-1);
    polygon(paper,-15,10,0,16,15,10,0,39);
    g.restore();
  }
  fill("#ffffff",0,0,c.width,c.height);
  panel(livery.hull,()=>{
    fill(dark,-8,-8,172,290);
    fill(light,167,-8,1340,25);
    fill(dark,167,24,1340,6);
    fill(trim,167,25,1340,2);
    polygon(dark,165,104,585,123,756,80,1500,62,1500,194,161,195);
    polygon(paper,166,146,573,157,950,108,1500,106,1500,263,166,263);
    polygon(trim,166,128,592,135,910,100,1500,95,1500,109,923,114,577,154,166,143);
    polygon("#b1bcca",166,195,1490,195,1490,255,166,255);
    for(const x of [160,165,310,439,623,744,859,982,1129,1335,1432]){
      seam(x,-8,x,262);seam(x+3,-8,x+3,262);
    }
    for(const x of [198,335,500,625,808,880,1040,1156,1269]){
      hatch(x,67,52,36);hatch(x,11,42,23);
    }
    for(const x of [780,914,1180,1241])grille(x,38,4);
    for(let i=0;i<7;i++)fill(dark,338,111+i*3,14+(i%3)*5,2);
    hatch(369,109,48,13);fill(trim,372,112,42,6);
    polygon(paper,449,120,463,95,477,120);polygon(trim,454,117,463,100,472,117);
    for(const y of [23,60,109,157,193])seam(168,y,1500,y,true);
  });
  panel(livery.wing,()=>{
    polygon(light,0,-40,665,539,665,625,0,94);
    polygon(dark,0,-24,662,540,662,582,0,35);
    polygon(trim,0,48,662,574,662,587,0,72);
    polygon(dark,0,246,644,636,644,685,0,424);
    polygon(light,0,421,644,675,644,706,0,707);
    polygon(dark,49,80,137,313,154,711,0,711,0,20);
    polygon(paper,512,376,530,394,560,700,534,700);
    polygon(trim,547,396,655,483,655,710,569,710);
    for(const x of [145,291,468,551,614])seam(x,5,x+18,701,true);
    seam(8,154,652,589,true);seam(12,414,648,661);
    seam(15,569,645,609,true);seam(12,575,645,615);
    seam(15,673,645,684);seam(394,597,386,705);
    for(const x of [203,423,535])hatch(x,643,26,13);
    hatch(194,350,38,42);
    crest(395,486,1.13);
  });
  for(const flip of [true,false])panel(flip?livery.port:livery.starboard,()=>{
    polygon(dark,-8,223,395,91,395,310,-8,310);
    polygon(light,0,174,386,22,386,33,0,199);
    polygon(trim,0,191,386,31,386,55,0,243);
    fill(trim,-5,-4,400,35);fill(paper,-5,31,400,5);
    seam(302,31,254,309,true);seam(355,36,326,311);
    seam(-2,268,391,268,true);seam(6,74,390,74);
    if(!flip){g.translate(385,0);g.scale(-1,1);}
    g.fillStyle=paper;g.font="900 80px Arial, sans-serif";g.textAlign="center";
    g.fillText(police?"23":"06",flip?227:158,193);
    g.font="bold 25px Arial, sans-serif";g.fillText(police?"DOPA":"BRISA",flip?227:158,220);
  });
  panel(livery.tail,()=>{
    polygon(light,0,40,577,310,570,375,0,365);
    polygon(dark,0,75,556,298,560,354,0,137);
    polygon(trim,0,100,554,310,550,333,0,132);
    fill(trim,445,0,130,372);fill(paper,420,0,13,366);
    seam(0,265,556,301,true);seam(229,15,266,365,true);
  });
  for(const flip of [true,false])panel(flip?livery.leftDuct:livery.rightDuct,()=>{
    fill(dark,0,0,249,78);
    fill(trim,0,99,249,5);fill(paper,0,106,249,54);
    for(const x of [7,75,133,180])seam(x,0,x,108);
    polygon(trim,14,64,42,84,14,69);
    polygon(paper,14,71,34,84,14,75);
    if(!flip){g.translate(248,0);g.scale(-1,1);}
    g.fillStyle=paper;g.font="bold 13px Arial, sans-serif";
    g.textAlign="center";g.fillText(police?"D O P A":"B R I S A",flip?66:182,88);
  });
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}
