#!/usr/bin/env python3
"""Send a signed-off WAV to the Claire face endpoint at authoring time."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib import request, parse, error
from uuid import uuid4
import wave


class NoRedirect(request.HTTPRedirectHandler):
    # Authentication and unpublished recordings belong only to the selected endpoint.
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def bake(wav, output, endpoint, token=None):
    url = parse.urlparse(endpoint)
    if url.scheme not in ("https","http") or not url.hostname or url.username or url.password:
        raise ValueError("Specify an HTTP(S) face/generate endpoint without embedded credentials")
    if token and url.scheme == "http" and url.hostname not in ("localhost","127.0.0.1","::1"):
        raise ValueError("Use TLS or a loopback tunnel for the bearer credential")
    with wave.open(str(wav),"rb") as stream:
        if stream.getnchannels()!=1 or not 0 < stream.getnframes()/stream.getframerate() <= 120:
            raise ValueError("Claire accepts a mono WAV up to 120 seconds per take")
    audio = wav.read_bytes()
    boundary = "rio-"+uuid4().hex
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="include_raw"\r\n\r\nfalse\r\n'
            f'--{boundary}\r\nContent-Disposition: form-data; name="audio"; filename="line.wav"\r\n'
            'Content-Type: audio/wav\r\n\r\n').encode()+audio+f'\r\n--{boundary}--\r\n'.encode()
    headers = {"Content-Type":"multipart/form-data; boundary="+boundary,"Accept":"application/json"}
    if token:
        headers["Authorization"] = "Bearer "+token
    req = request.Request(endpoint,data=body,headers=headers,method="POST")
    try:
        with request.build_opener(NoRedirect()).open(req,timeout=240) as response:
            result = json.load(response)
    except error.HTTPError as exc:
        raise RuntimeError(f"Face service returned HTTP {exc.code}") from None
    if result.get("audio",{}).get("sha256") != hashlib.sha256(audio).hexdigest():
        raise ValueError("Returned animation references another recording")
    if ("claire" not in str(result.get("model",{}).get("name","")).lower()
            or "jawOpen" not in result.get("channels",[]) or not result.get("weights")):
        raise ValueError("Expected solved ARKit-named Claire curves")
    output.parent.mkdir(parents=True,exist_ok=True)
    with NamedTemporaryFile("w",dir=output.parent,delete=False,encoding="utf-8") as temp:
        temp_path = Path(temp.name)
        try:
            json.dump(result,temp,ensure_ascii=False,separators=(",",":"),allow_nan=False)
            temp.flush()
            os.replace(temp_path,output)
        finally:
            temp_path.unlink(missing_ok=True)
    return result


if __name__ == "__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("wav",type=Path);cli.add_argument("output",type=Path)
    cli.add_argument("--endpoint",default=os.environ.get("FACE_GENERATE_URL"),help="Full face/generate URL (default: FACE_GENERATE_URL)")
    args=cli.parse_args()
    if not args.endpoint:
        cli.error("Supply --endpoint or set FACE_GENERATE_URL")
    result=bake(args.wav,args.output,args.endpoint,os.environ.get("FACE_GENERATE_TOKEN"))
    print(f"{result['model']['name']} — {result['frame_count']} frames → {args.output}")
