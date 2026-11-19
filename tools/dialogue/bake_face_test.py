import hashlib
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest
import wave

from bake_face import bake


class FaceBakeTest(unittest.TestCase):
    def test_exact_master_sent_and_bound_result_written(self):
        with TemporaryDirectory() as temp:
            wav, output = Path(temp)/"line.wav", Path(temp)/"face.json"
            with wave.open(str(wav),"wb") as master:
                master.setparams((1,2,48000,48000,"NONE","PCM"))
                master.writeframes(bytes(96000))
            audio = wav.read_bytes()
            reply = {"model":{"name":"audio2face-3d-v2.3.1-claire"},"audio":{"sha256":hashlib.sha256(audio).hexdigest()},
                     "channels":["jawOpen"],"weights":[[0]]}
            captured = []
            class Handler(BaseHTTPRequestHandler):
                def do_POST(self):
                    captured.append((self.path,self.headers.get("Authorization"),self.rfile.read(int(self.headers["Content-Length"]))))
                    self.send_response(200); self.send_header("Content-Type","application/json"); self.end_headers()
                    self.wfile.write(json.dumps(reply).encode())
                def log_message(self,*args):
                    pass
            with HTTPServer(("127.0.0.1",0),Handler) as server:
                thread=Thread(target=server.serve_forever,daemon=True); thread.start()
                try:
                    url=f"http://127.0.0.1:{server.server_port}/api/v1/face/generate"
                    bake(wav,output,url,"local-test")
                    before=output.read_bytes()
                    reply["audio"]["sha256"]="different"
                    with self.assertRaises(ValueError):
                        bake(wav,output,url)
                    self.assertEqual(output.read_bytes(),before)
                finally:
                    server.shutdown();thread.join()
            route, auth, data = captured[0]
            self.assertEqual(route,"/api/v1/face/generate")
            self.assertEqual(auth,"Bearer local-test");self.assertIn(b'name="audio"',data)
            self.assertIn(audio,data)


if __name__=="__main__":
    unittest.main()
