import {compoundLocationNote} from "./place-names";
import type {CampaignContext} from "./types";

/** The phone owns the ring and pickup. Merely scheduling a call never speaks its lines. */
export function rideCall(ctx:CampaignContext,beat:number,withNando=true) {
  switch(beat){
    case 0:return {who:"Tomé",listen(){
      ctx.say("Tomé","Can you hear me, Léo? Good. I want you to remember the number. One hundred thousand reais. Tomorrow night, ten o'clock.");
      ctx.say("Léo","I've got forty in my pocket. You heard me. Forty. Let me hear her.");
      ctx.say("Tomé","You can spend tonight telling me what you haven't got, or you can use it to find my money. Luana, your man's on the phone.");
      ctx.say("Luana","Léo? I'm here. Please listen. Farofa, no! Leave his collar alone!");
      ctx.say("Farofa","[A scuffle. Farofa barks and snarls. A boot lands. He yelps, then whimpers.]");
      ctx.say("Luana","No! Don't hurt him! Please, he's only a dog! Please!");
      ctx.say("Léo","Hey! Don't you touch him! That's my dog! I'll get your money, just don't hurt my dog!");
      ctx.say("Tomé","He doesn't like me much. She asked for water for him before she'd take a glass herself. We'll take good care of her. I promise.");
      ctx.say("Luana","Tomé, give him some water.");
      ctx.say("Tomé","Tell him, Lu.");
      ctx.say("Luana","Just do what he says, Léo.");
      ctx.say("Tomé","When you've got the hundred thousand, call this number. I'll tell you where to meet. Until ten tomorrow, you have my word.");
      (ctx.state.notes??={})["Tomé · ransom"]="R$ 100,000 by 22:00 on Day 2. Luana and Farofa were both on the line. Call Tomé from the phone when the money is ready.";
    }};
    case 1:return {who:"Mãe",listen(){
      ctx.state.flags.lunchCall=true;
      ctx.say("Mãe","Leonardo, have you taken up swimming in your good trousers? They're dripping on the lady downstairs.");
      ctx.say("Léo","Mãe. You're on speaker.");
      if(withNando){
        ctx.say("Nando","Morning, dona. I'm the one who hung them up. You can blame me.");
        ctx.say("Mãe","Nando! In that case bring them in before it rains. Léo, is Luana coming for lunch? I made her beans the way she likes.");
      }else{
        ctx.say("Mãe","I was joking about the trousers. Come for lunch, son. Bring Luana. I made enough.");
      }
      ctx.say("Léo","Save us a plate, Mãe.");
      if(withNando)ctx.say("Mãe","Three plates, then. I can hear that boy smiling. Love you, filho.");
    }};
    case 2:return {who:"Dani",listen(){
      ctx.say("Dani","Remember the owl banner up in Babilônia? That's Tomé's place. Alto da Coruja. A whole crew between the road and that gate.");
      ctx.say("Léo","I know that banner. I’ve seen it plenty of times on my way through Leme.");
      ctx.say("Dani","Then you know which hill. I'll put it on your map. If you go up there, call me when you're back down, yeah?");
      (ctx.state.notes??={})["Alto da Coruja"]=compoundLocationNote;
    }};
  }
}

export function openingRide(ctx:CampaignContext,dt:number,riding:boolean,ready:boolean,offerCall:(beat:number)=>void) {
  const s=ctx.state;
  if(s.opening==="bike"||s.ending)return;
  if(s.opening==="routes" && !s.flags.openingRideStarted && s.steps.rideSeconds===undefined)return;
  const time=s.steps.rideSeconds=(s.steps.rideSeconds??0)+dt;
  if(!ready)return;
  const beat=s.steps.rideBeat??0;
  // Keep the original four checkpoint indices so an existing rider resumes at the same conversation.
  if(beat<3 && time>=[9,53,99][beat]){
    offerCall(beat);
    s.steps.rideBeat=beat+1;
    ctx.save();return;
  }
  if(!riding || s.opening==="routes")return;
  if(beat===1 && s.notes?.["Tomé · ransom"] && !s.flags.heardDogRide && time>=22)nandoChat(ctx,"dog");
  else if(beat===2 && s.flags.lunchCall && !s.flags.platesRide && time>=66)nandoChat(ctx,"mum");
  else if(beat===3 && time>=120 && !s.flags.hillRide)nandoChat(ctx,"hill");
  else if(beat===3 && time>=145){nandoChat(ctx,"leads");s.steps.rideBeat=4;}
  else if(beat===4 && time>=185 && s.flags.lunchCall){nandoChat(ctx,"home");s.steps.rideBeat=5;}
  else return;
  ctx.save();
}

export function nandoChat(ctx:CampaignContext,topic:"dog"|"mum"|"hill"|"leads"|"home"){
  switch(topic){
  case "dog":
    ctx.state.flags.heardDogRide=true;
    ctx.say("Nando","I heard him too. Remember when Farofa could fit inside my helmet? You carried him all the way home like an egg.");
    ctx.say("Léo","He still tries to get in. Sits there with one paw hanging out.");
    ctx.say("Nando","Course he does. That's his helmet. I'm just borrowing it.");
    break;
  case "mum":
    ctx.state.flags.platesRide=true;
    ctx.say("Nando","Three plates. Last time your mum said that I went home with six tubs and a whole pineapple.");
    ctx.say("Léo","She's been asking for those tubs back, you know.");
    ctx.say("Nando","Ah. We'll have to go together, then. I can't face her alone.");
    break;
  case "hill":
    ctx.state.flags.hillRide=true;
    ctx.say("Léo","You ever been up that hill?");
    ctx.say("Nando","Played keeper against a kid from Babilônia. He could take a corner straight into the net. His uncle drives deliveries up there. That's how I know about that gate.");
    ctx.say("Léo","I keep thinking I could just ride in and bring them home.");
    ctx.say("Nando","If you want a look, I'm coming with you. If you want my honest opinion, let's get a name first.");
    break;
  case "leads":
    ctx.say("Léo","The police have radios and cars. What if we just put the chain on Ferraz's desk?");
    ctx.say("Nando","If we go to Ferraz, keep hold of the chain till he gives you a case number. I can introduce you to Aurélio instead. He grew up with half that hill.");
    ctx.say("Léo","And if I pay? Who's paying me a hundred grand by tomorrow?");
    ctx.say("Nando","Duda at Farol do Lido pays cash per run. We can do the sums together. Whichever door you pick, you still get to call me.");
    break;
  case "home":
    ctx.say("Nando","Hey. When Lu calls again, tell her about the plates. That's the kind of thing I'd want to hear from home.");
    ctx.say("Léo","I'll tell her you owe my mother a pineapple.");
    ctx.say("Nando","Now you sound like yourself again.");
    break;
  }
}
