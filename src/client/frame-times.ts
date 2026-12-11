// Enough for five seconds even on a 480 Hz display. Reuse both buffers during play.
const capacity=4096;

export const longFrameMs=33;

export class FrameTimes {
  private readonly times=new Float64Array(capacity);
  private readonly spans=new Float64Array(capacity);
  private readonly scratch=new Float64Array(capacity);
  private head=0;
  private count=0;

  clear(){this.head=0;this.count=0;}

  push(time:number,ms:number){
    this.times[this.head]=time;
    this.spans[this.head]=ms;
    this.head=(this.head+1)%capacity;
    this.count=Math.min(this.count+1,capacity);
  }

  read(since:number){
    let size=0,totalMs=0,longFrames=0;
    this.forEachSince(since,ms=>{
      this.scratch[size++]=ms;
      totalMs+=ms;
      if(ms>longFrameMs)longFrames++;
    });
    const sorted=this.scratch.subarray(0,size).sort();
    const pick=(q:number)=>size?sorted[Math.ceil(size*q)-1]:0;
    return {size,totalMs,longFrames,sorted,fps:totalMs?size*1000/totalMs:0,
      current:this.last(since),p50:pick(.5),p95:pick(.95),p99:pick(.99),max:pick(1)};
  }

  private last(since:number){
    const index=(this.head+capacity-1)%capacity;
    return this.count&&this.times[index]>since?this.spans[index]:0;
  }

  forEachSince(since:number,visit:(ms:number,time:number)=>void){
    for(let offset=1;offset<=this.count;offset++){
      const index=(this.head+capacity-offset)%capacity,time=this.times[index];
      if(time<=since)break;
      visit(this.spans[index],time);
    }
  }
}
