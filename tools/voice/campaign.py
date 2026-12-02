"""Render campaign dialogue using the project's ElevenLabs cast. Keep receipts and masters private."""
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
ROLES={"Mãe":"joana/A","Nando":"nando/A","Duda":"duda/A","Rider":"rafa/A","Ferraz":"ferraz/A","Pinho":"beto/A",
       "Seu Aurélio":"gilvan/A","Aurélio":"gilvan/A","Seu Moacir":"serginho/A",
       "Collector":"caixa/A","Coruja lookout":"caio/A","Kiosk owner":"marlene/A",
       "Luz":"marlene/A","Dona Bete":"joana/A","Sabiá":"caio/A","Marcher":"carol/A","Teo":"rafa/A","Ícaro":"davi/A","Ícaro’s voicemail":"bia/A"}
def run():
    sheet=json.loads(story.SHEET.read_text())["cast"]
    voices={speaker.title():info["voice_id"] for speaker,info in sheet.items() if info.get("voice_id")}
    for who,pick in ROLES.items():
        src=story.VOICES/pick/"candidate.json"
        if src.exists():voices[who]=json.loads(src.read_text())["voice_id"]
    rows=json.loads(subprocess.check_output(["node","tools/voice/campaign-lines.mjs"],cwd=ROOT))
    OUT.mkdir(parents=True,exist_ok=True);WORK.mkdir(parents=True,exist_ok=True)
    previous=json.loads(INDEX.read_text()) if INDEX.exists() else {}
    index={key:item for key,item in previous.items() if (OUT/item[0]).exists() and any(key==r["who"]+"|"+r["text"] for r in rows)}
    def record(row):
        who,text=row["who"],row["text"]
        if who not in voices:return
        req={"text":text,"model_id":story.SPEECH,"seed":71,"language_code":"en"}
        if who=="Luana" and row["text"].startswith(("Léo? I'm here","Don't come alone")):
            req.update(model_id="eleven_v3",text="[breathless] "+text)
        pioneer=who in ROLES
        if pioneer:req={"text":text,"voice_id":voices[who]}
        stamp=hashlib.sha256(json.dumps([voices[who],req],sort_keys=True).encode()).hexdigest()[:16]
        master,out=WORK/(stamp+(".wav" if pioneer else ".mp3")),OUT/(stamp+".ogg")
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
        return who+"|"+text,[out.name,round(seconds,2)]
    # Write the manifest even if an individual take is unavailable; the game always has captions.
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        tasks={pool.submit(record,row):row for row in rows}
        for future in concurrent.futures.as_completed(tasks):
            try:
                item=future.result()
                if item:index[item[0]]=item[1]
            except (Exception,SystemExit) as error:
                print("Take failed",tasks[future]["who"],str(error)[:200],flush=True)
    if index:
        INDEX.write_text(json.dumps(dict(sorted(index.items())),indent=1,ensure_ascii=False)+"\n")
    print(f"{len(index)} / {len(rows)} spoken lines",flush=True)
    if len(index)!=len(rows):raise SystemExit(1)
if __name__=="__main__":run()
