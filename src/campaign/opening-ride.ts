import type {CampaignContext} from "./types";

export function openingRide(ctx:CampaignContext,dt:number,riding:boolean,ready:boolean) {
  const s=ctx.state;
  if(s.opening==="bike"||s.opening==="routes"||!riding||ctx.player.speedKmh<8)return;
  const time=s.steps.rideSeconds=(s.steps.rideSeconds??0)+dt;
  if(!ready)return;
  const beat=s.steps.rideBeat??0;
  switch(beat){
    case 0:
      if(time<9)return;
      ctx.say("Tomé","You were going to call. I got tired of waiting. Here, say something to him.");
      ctx.say("Luana","Léo? I'm here. Please listen. Farofa, no! Leave his collar alone!");
      ctx.say("Farofa","[A scuffle. Farofa barks, then whimpers.]");
      ctx.say("Tomé","We'll take good care of her. I promise.");
      ctx.say("Luana","Don't come alone, Léo. Promise me that at least.");
      ctx.say("Léo","Lu? Lu, I'm here. I heard you.");
      break;
    case 1:
      if(time<53)return;
      ctx.say("Mãe","Leonardo! Your laundry's dripping onto my neighbour's Sunday shirt. Tell me those aren't the good trousers.");
      ctx.say("Léo","Mãe. You're on speaker.");
      ctx.say("Nando","Bom dia, dona! I'll bring the trousers up tonight.");
      ctx.say("Mãe","I was joking about the trousers. Come for lunch, son. Bring Luana. I made enough.");
      ctx.say("Léo","Save us a plate, Mãe.");
      break;
    case 2:
      if(time<99)return;
      ctx.say("Dani","Remember the owl banner over Vila do Mirante? That's Tomé's place. Alto da Coruja. A whole crew between the road and that gate.");
      ctx.say("Nando","I marked the approach on your map. We can ride up and look, but after that call I'd talk to somebody first.");
      (s.notes??={})["Alto da Coruja"]="Tomé's compound above Vila do Mirante. Its owl banner looks out over Santa Marta. The approach is marked on the map.";
      break;
    case 3:
      if(time<145)return;
      ctx.say("Léo","The police have radios and cars. What if we just put the chain on Ferraz's desk?");
      ctx.say("Nando","Ask him to show you the paperwork before you hand him anything. Aurélio knows who's been driving up to the compound. Duda pays cash, if you want a decision nobody else gets to make.");
      ctx.say("Léo","Whatever we do, I'm getting both of them home.");
      break;
    default:return;
  }
  s.steps.rideBeat=beat+1;
  ctx.save();
}
