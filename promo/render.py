"""Render the Good Business concept teaser with Pillow, NumPy and FFmpeg."""
from pathlib import Path
import math
import os
import subprocess
import tempfile
import wave

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

HERE = Path(__file__).resolve().parent
ART = HERE.parent / "docs/concept-art"
W, H, FPS = 1280, 720, 24
SHOTS = [
    ("good-business/cash-only-target.png", "COPACABANA  /  AFTER HOURS", "Davi owes her crew.", 4, .30),
    ("good-business/cash-only-target.png", "MARÉ ALTA  /  CASH ROOM", "Lia collects.", 4, .69),
    ("gym-labs/marina-party.png", "MARINA DA GLÓRIA  /  GUEST DECK", "The money goes aboard.", 5, .50),
    ("good-business/family-table-target.png", "CASA VIDRO  /  SERVICE ENTRANCE", "Dinner is by invitation.", 5, .63),
    ("good-business/family-table-target.png", "DAWN  /  THE OFFER", "So is a board seat.", 5, .82),
    (None, "GOOD BUSINESS", "DEGENCITY RIO", 7, .50),
]
def font(env, preferred, size):
    override = os.getenv(env)
    if override:
        return ImageFont.truetype(override, size)
    for name in (preferred, "DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)

headline = font("PROMO_HEADLINE_FONT", "DIN Condensed Bold.ttf", 88)
label = font("PROMO_LABEL_FONT", "Arial Bold.ttf", 19)
small = font("PROMO_LABEL_FONT", "Arial Bold.ttf", 26)
paper, amber = "#fff3de", "#ffc56e"

def audio(path):
    rate = 48000
    score = np.zeros(rate * 30)
    rng = np.random.default_rng(42)
    for beat in range(58):
        start = int(rate * beat * .5)
        t = np.arange(int(rate * .45)) / rate
        freq = [55, 55, 65.406, 49][beat // 8 % 4]
        pulse = .16 * np.sin(2 * math.pi * freq * t) * np.exp(-9*t)
        if beat % 2 == 0:
            pulse += .25*np.sin(2*math.pi*(49*t + 1.9*(1-np.exp(-28*t))))*np.exp(-17*t)
        else:
            pulse += .085*rng.normal(size=len(t))*np.exp(-40*t)
        score[start:start+len(t)] += pulse
    with wave.open(str(path), "wb") as wav:
        wav.setparams((1, 2, rate, 0, "NONE", ""))
        wav.writeframes((score * 32767).astype("<i2").tobytes())

def render():
    with tempfile.TemporaryDirectory() as folder:
        folder = Path(folder)
        sound = folder/"score.wav"
        audio(sound)
        process = subprocess.Popen(["ffmpeg","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","pipe:0","-i",str(sound),"-c:v","libx264","-preset","veryfast","-crf","20","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-movflags","+faststart",str(HERE/"good-business-concept.mp4")], stdin=subprocess.PIPE)
        for index, (source, slug, line, seconds, anchor) in enumerate(SHOTS):
            still = ImageOps.fit(Image.open(ART/source).convert("RGB"), (W,H)) if source else None
            overlay = Image.new("RGBA", (W,H))
            ink = ImageDraw.Draw(overlay)
            if still:
                for y in range(390,H):
                    ink.line((0,y,W,y), fill=(9,17,20,int(220*((y-390)/(H-390))**.75)))
                ink.rectangle((55,47,244,82), fill="#182627")
                ink.text((68,54),"CONCEPT FILM",font=label,fill=paper)
                ink.text((60,525),slug,font=label,fill=amber)
                ink.text((56,554),line,font=headline,fill=paper)
            else:
                ink.rectangle((60,156,206,163), fill=amber)
                ink.text((60,196),slug,font=small,fill=amber)
                ink.text((55,247),line,font=headline,fill=paper)
                ink.text((60,390),"CONCEPT FILM  /  GAME IN DEVELOPMENT",font=label,fill=paper)
                ink.text((60,496),"Read the devblog",font=small,fill=amber)
                ink.text((60,540),"degencity.ai/devblog/",font=small,fill=paper)
            for frame in range(seconds*FPS):
                if still:
                    progress = frame/(seconds*FPS-1)
                    zoom = 1.02 + .075*progress + (.24 if index in (1,4) else 0)
                    cw, ch = W/zoom, H/zoom
                    x, y = (W-cw)*anchor, (H-ch)*.43
                    img = still.resize((W,H), Image.Resampling.BILINEAR, (x,y,x+cw,y+ch))
                else:
                    img = Image.new("RGB",(W,H),"#102322")
                img.paste(overlay, mask=overlay.getchannel("A"))
                process.stdin.write(img.tobytes())
        process.stdin.close()
        if process.wait():
            raise RuntimeError("FFmpeg encode failed")

if __name__ == "__main__":
    render()
