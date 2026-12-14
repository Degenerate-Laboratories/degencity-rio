export type MapView={x:number;z:number;scale:number;zoom:number};

type Bounds={minX:number;maxX:number;minZ:number;maxZ:number};
const clamp=(value:number,min:number,max:number)=>Math.min(max,Math.max(min,value));

export function mapPointer(canvas:HTMLCanvasElement,event:MouseEvent) {
  const rect=canvas.getBoundingClientRect();
  return {x:(event.clientX-rect.left)*canvas.width/rect.width,y:(event.clientY-rect.top)*canvas.height/rect.height};
}

export function createMapViewport(canvas:HTMLCanvasElement,bounds:Bounds,controls:{in:HTMLButtonElement;out:HTMLButtonElement;fit:HTMLButtonElement},pick:(event:MouseEvent)=>void) {
  const width=bounds.maxX-bounds.minX,height=bounds.maxZ-bounds.minZ;
  const midX=(bounds.minX+bounds.maxX)/2,midZ=(bounds.minZ+bounds.maxZ)/2;
  const fitScale=Math.min((canvas.width-46)/width,(canvas.height-30)/height);
  const maxZoom=12,zoomStep=1.6;
  let zoom=1,x=midX,z=midZ,draw:((view:MapView)=>void)|undefined;
  let drag:{id:number;x:number;y:number;moved:boolean}|undefined;
  function render() {
    const scale=fitScale*zoom;
    const edgeX=Math.max(0,(width-(canvas.width-46)/scale)/2),edgeZ=Math.max(0,(height-(canvas.height-30)/scale)/2);
    x=clamp(x,midX-edgeX,midX+edgeX);
    z=clamp(z,midZ-edgeZ,midZ+edgeZ);
    controls.in.disabled=zoom===maxZoom;
    controls.out.disabled=zoom===1;
    controls.fit.disabled=zoom===1;
    draw?.({x,z,scale,zoom});
  }
  function changeZoom(factor:number,anchor={x:canvas.width/2,y:canvas.height/2}) {
    const next=clamp(zoom*factor,1,maxZoom);
    const difference=(1/zoom-1/next)/fitScale;
    x+=(anchor.x-canvas.width/2)*difference;
    z+=(anchor.y-canvas.height/2)*difference;
    zoom=next;
    render();
  }
  function pan(dx:number,dy:number) {
    x+=dx/(fitScale*zoom);
    z+=dy/(fitScale*zoom);
    render();
  }
  controls.in.onclick=()=>changeZoom(zoomStep);
  controls.out.onclick=()=>changeZoom(1/zoomStep);
  controls.fit.onclick=()=>{zoom=1;render();};
  canvas.addEventListener("wheel",event=>{
    if(!event.deltaY)return;
    event.preventDefault();
    changeZoom(event.deltaY<0?1.2:1/1.2,mapPointer(canvas,event));
  },{passive:false});
  canvas.addEventListener("keydown",event=>{
    switch(event.key){
      case "+":case "=":changeZoom(zoomStep);break;
      case "-":changeZoom(1/zoomStep);break;
      case "Home":zoom=1;render();break;
      case "ArrowLeft":pan(-48,0);break;
      case "ArrowRight":pan(48,0);break;
      case "ArrowUp":pan(0,-48);break;
      case "ArrowDown":pan(0,48);break;
      default:return;
    }
    event.preventDefault();
  });
  canvas.addEventListener("pointerdown",event=>{
    if(!event.isPrimary||event.button!==0)return;
    drag={id:event.pointerId,...mapPointer(canvas,event),moved:false};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove",event=>{
    if(!drag||drag.id!==event.pointerId||zoom===1)return;
    const point=mapPointer(canvas,event),dx=drag.x-point.x,dy=drag.y-point.y;
    if(!drag.moved&&Math.hypot(dx,dy)<5)return;
    drag={id:drag.id,...point,moved:true};
    canvas.classList.add("dragging");
    pan(dx,dy);
  });
  canvas.addEventListener("lostpointercapture",event=>{
    if(drag?.id===event.pointerId)canvas.classList.remove("dragging");
  });
  canvas.addEventListener("click",event=>{
    if(!drag?.moved)pick(event);
    drag=undefined;
  });
  return {
    show(paint:(view:MapView)=>void){draw=paint;render();},
    focus(point:{x:number;z:number}){
      // Off-map references appear in the locator on the full map.
      const outside=point.x<bounds.minX||point.x>bounds.maxX||point.z<bounds.minZ||point.z>bounds.maxZ;
      x=point.x;z=point.z;
      zoom=outside?1:Math.max(zoom,3);
    },
  };
}
