import {ringtone} from "../client/phone-ring";
import {callPanel} from "./call-panel";
import type {CampaignState} from "./types";

export type PhoneCall={who:string;listen():void;id?:string;message:string;subject?:string;voiceMessage?:boolean};
type Hooks={state():CampaignState;save():void;sound():boolean;describe(id:string):PhoneCall|undefined;
  locked():boolean;clearVoice():void;notice(text:string):void;};
const pending="phonePending:",retry="phoneRetry:";

const missedKey=(call:PhoneCall)=>"Missed call · "+call.who+(call.subject?" · "+call.subject:"");

export function campaignCalls(h:Hooks){
  let ringing:PhoneCall|undefined,connected:PhoneCall|undefined,ringLeft=0,pulseIn=0;
  let stopPulse:(()=>void)|undefined;
  const panel=callPanel(answer,decline);
  function silence(){stopPulse?.();stopPulse=undefined;}
  function pulse(){silence();if(h.sound())stopPulse=ringtone();pulseIn=2.4;}
  function present(call:PhoneCall){
    if(ringing||connected)return false;
    ringing=call;ringLeft=18;panel.show(call.who,"ringing");pulse();return true;
  }
  function connect(call:PhoneCall){
    if(connected)return;
    // Léo may have left his companion between the first ring and picking up.
    const current=call.id?h.describe(call.id)??call:call;
    silence();h.clearVoice();ringing=undefined;connected=current;panel.show(current.who,"connected",current.voiceMessage);
    current.listen();
  }
  function answer(){if(ringing)connect(ringing);}
  function missed(call:PhoneCall){
    const s=h.state();
    (s.notes??={})[missedKey(call)]=call.message;
    if(call.id)s.steps[retry+call.id]=s.minutes+30;
    h.save();
  }
  function decline(){
    if(!ringing)return;
    const call=ringing;ringing=undefined;silence();panel.hide();missed(call);
    h.notice("Missed call · "+call.who+" · Return it from Phone → Notes");
  }
  function finish(){
    if(!connected)return;
    const call=connected,s=h.state();
    if(call.id){delete s.flags[pending+call.id];delete s.steps[retry+call.id];if(s.messages)delete s.messages[call.id];}
    if(s.notes?.[missedKey(call)]===call.message)delete s.notes[missedKey(call)];
    connected=undefined;panel.hide();h.save();
  }
  function interrupt(){
    const call=ringing??connected;if(!call)return;
    if(connected)h.clearVoice();
    silence();ringing=connected=undefined;panel.hide();missed(call);
  }
  function cancel(id:string){
    const call=h.describe(id),s=h.state();
    if(connected?.id===id){h.clearVoice();finish();return;}
    if(ringing?.id===id){ringing=undefined;silence();panel.hide();}
    delete s.flags[pending+id];delete s.steps[retry+id];if(s.messages)delete s.messages[id];
    if(call&&s.notes?.[missedKey(call)]===call.message)delete s.notes[missedKey(call)];
  }
  function next(){
    const s=h.state();
    for(const key in s.flags){
      if(!key.startsWith(pending)||!s.flags[key])continue;
      const id=key.slice(pending.length);if((s.steps[retry+id]??0)>s.minutes)continue;
      const call=h.describe(id);if(call)return call;
    }
  }
  function update(dt:number,canStart:boolean){
    if(ringing){
      if(!h.sound())silence();
      if((ringLeft-=dt)<=0){decline();return;}
      if((pulseIn-=dt)<=0)pulse();
    }else if(!connected&&canStart){
      const call=next();if(call)present(call);
    }
  }
  function dismiss(e:KeyboardEvent){
    if(!ringing||e.code!=="KeyJ"||e.repeat||e.altKey||e.metaKey||e.ctrlKey||h.locked())return;
    const target=e.target;
    if(target instanceof HTMLElement&&(target.isContentEditable||target.closest("input,textarea,dialog")))return;
    e.preventDefault();e.stopImmediatePropagation();decline();
  }
  window.addEventListener("keydown",dismiss,true);
  return {get ringing(){return ringing;},get connected(){return connected;},get busy(){return !!(ringing||connected);},
    present,connect,answer,finish,interrupt,update,cancel,hush(){silence();pulseIn=0;},
    schedule(id:string){h.state().flags[pending+id]=true;h.save();},
    recall(key:string){for(const flag in h.state().flags){
      if(connected||!flag.startsWith(pending)||!h.state().flags[flag])continue;
      const id=flag.slice(pending.length);
      const call=h.describe(id);if(call&&missedKey(call)===key){connect(call);return true;}
    }return false;},
    dispose(){silence();panel.dispose();window.removeEventListener("keydown",dismiss,true);}
  };
}
