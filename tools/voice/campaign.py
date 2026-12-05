"""Render campaign dialogue using the project's ElevenLabs cast. Keep receipts and masters private."""
import argparse
import concurrent.futures
import datetime
import hashlib
import json
import subprocess
from pathlib import Path
import story
import audition

ROOT=story.ROOT
OUT=ROOT/"public/sound/campaign"
INDEX=ROOT/"src/campaign/voice-index.json"
WORK=story.VOICES/"campaign-takes"
# Previously designed Rio ensemble voices are also cast in the smaller roles.
ROLES={"Duda":"duda/A","Rider":"rafa/A","Ferraz":"ferraz/A","Pinho":"beto/A",
       "Seu Aurélio":"gilvan/A","Aurélio":"gilvan/A","Seu Moacir":"serginho/A",
       "Collector":"caixa/A","Coruja lookout":"caio/A","Kiosk owner":"marlene/A",
       "Luz":"marlene/A","Dona Bete":"joana/A","Sabiá":"caio/A","Marcher":"carol/A","Teo":"rafa/A","Ícaro":"davi/A","Ícaro’s voicemail":"bia/A",
       # 2026-12-03, cast by the lead at the owner's "hit them all now"; swap here and re-run to recast.
       "Coronel Bastos":"duda/A","Pilot":"taxi/A","Tank driver":"faisca/A","Van driver":"serginho/A","Beto":"disque/A",
       "Courier":"caio/A","Gil do Farol":"gilvan/A"}
# Lines that need acting are recorded with eleven_v3 and audio tags; the caption stays as the game writes it.
# Keyed by speaker and the start of the line.
ACTED={("Luana","Léo? I'm here"):"[breathless] {}",("Luana","Don't come alone"):"[breathless] {}",
       ("Luana","No! Don't hurt him!"):"[screaming, panicked, crying] No! Don't hurt him! [sobbing] Please, he's only a dog! [crying] Please!",
       ("Léo","Hey! Don't you touch him!"):"[shouting, furious] Hey! Don't you touch him! That's my dog! [desperate, voice breaking] I'll get your money, just don't hurt my dog!",
       ("Tomé","He doesn't like me much."):"[amused, mocking] He doesn't like me much. [chuckles] She asked for water for him before she'd take a glass herself. [slow, dripping with sarcasm] We'll take good care of her. [menacing whisper] I promise."}
def request(who,text):
    req={"text":text,"model_id":story.SPEECH,"seed":71,"language_code":"en"}
    for (speaker,start),acted in ACTED.items():
        if who==speaker and text.startswith(start):req.update(model_id="eleven_v3",text=acted.format(text))
    return req
def run(speakers,partial=False):
    sheet=json.loads(story.SHEET.read_text())["cast"]
    voices={speaker.title():info["voice_id"] for speaker,info in sheet.items() if info.get("voice_id")}
    ride_cast=json.loads((story.VOICES/"campaign-audition"/"selected.json").read_text())
    for who in ("Mãe","Nando"):
        voices[who]=ride_cast[who]["voice_id"]
    for who,pick in ROLES.items():
        src=story.VOICES/pick/"candidate.json"
        if src.exists():voices[who]=json.loads(src.read_text())["voice_id"]
    rows=json.loads(subprocess.check_output(["node","tools/voice/campaign-lines.mjs"],cwd=ROOT))
    if speakers:
        rows=[r for r in rows if r["who"] in speakers]
        if not rows:raise SystemExit("No dialogue matched the selected speakers")
    OUT.mkdir(parents=True,exist_ok=True);WORK.mkdir(parents=True,exist_ok=True)
    previous=json.loads(INDEX.read_text()) if INDEX.exists() else {}
    index={}
    def record(row):
        who,text=row["who"],row["text"]
        if who not in voices:return
        req=request(who,text)
        pioneer=who in ROLES
        if pioneer:req={"text":text,"voice_id":voices[who]}
        stamp=hashlib.sha256(json.dumps([voices[who],req],sort_keys=True).encode()).hexdigest()[:16]
        master,out=WORK/(stamp+(".wav" if pioneer else ".mp3")),OUT/(stamp+".ogg")
        key=who+"|"+text
        existing=previous.get(key)
        if existing and existing[0]==out.name and out.is_file() and existing[1]>0:
            return key,existing
        if not master.exists():
            raw=audition.post("/api/v1/tts",req) if pioneer else story.post("/text-to-speech/"+voices[who]+"?output_format=mp3_44100_192",req,raw=True)
            temp=master.with_suffix(".pending");temp.write_bytes(raw);temp.replace(master)
            receipt={"speaker":who,"voice_id":voices[who],"request":req,"tool":"alpha.pioneers.dev /api/v1/tts" if pioneer else "ElevenLabs","date":str(datetime.date.today()),"master":master.name,"sha256":hashlib.sha256(raw).hexdigest(),"permission":"owner-authorized campaign dialogue, Rio cast"}
            (WORK/(stamp+".json")).write_text(json.dumps(receipt,ensure_ascii=False,indent=2))
        if not out.exists():
            tmp=out.with_suffix(".pending.ogg")
            subprocess.run(["ffmpeg","-v","error","-y","-i",str(master),"-af","loudnorm=I=-18:TP=-2:LRA=11","-ac","1","-ar","48000","-c:a","libopus","-b:a","36k",str(tmp)],check=True)
            tmp.replace(out)
        seconds=float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",str(out)]))
        return key,[out.name,round(seconds,2)]
    # Publish only a complete cast so a failed recast never silently keeps the former actor.
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        tasks={pool.submit(record,row):row for row in rows}
        for future in concurrent.futures.as_completed(tasks):
            try:
                item=future.result()
                if item:index[item[0]]=item[1]
            except (Exception,SystemExit) as error:
                print("Take failed",tasks[future]["who"],str(error)[:200],flush=True)
    # ponytail: --partial publishes what recorded; the failed lines stay captions until a later full run.
    if len(index)!=len(rows):
        print(f"Only {len(index)} of {len(rows)} lines were recorded",flush=True)
        if not partial:raise SystemExit(1)
    if speakers:
        print(f"{len(index)} / {len(rows)} selected lines staged. Run without --speaker to publish the complete index.",flush=True)
        return
    if index:
        INDEX.write_text(json.dumps(dict(sorted(index.items())),indent=1,ensure_ascii=False)+"\n")
    print(f"{len(index)} / {len(rows)} spoken lines",flush=True)
if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--partial", action="store_true", help="Publish the index even if some takes failed; those lines stay captions.")
    parser.add_argument("--speaker", action="append", help="Prepare this speaker’s audio without replacing the campaign index.")
    args=parser.parse_args();run(args.speaker,args.partial)
