"""After --write: nothing already in the game may disappear."""
import json,subprocess,glob
def old(p):
    r=subprocess.run(["git","show","HEAD:"+p],capture_output=True);return json.loads(r.stdout) if r.returncode==0 else []
added=0
for p in glob.glob("src/world/data/blocks/*.json"):
    a={r[0] for r in old(p)};b={r[0] for r in json.load(open(p))}
    assert a<=b,f"{p} lost {len(a-b)} buildings";added+=len(b-a)
for name in ("babilonia-roof-mask","babilonia-paving"):
    p=f"src/world/data/{name}.json";new=json.load(open(p))
    for j,row in old(p).items():
        have={i for a,b in zip(new[j][::2],new[j][1::2]) for i in range(a,b+1)}
        assert {i for a,b in zip(row[::2],row[1::2]) for i in range(a,b+1)}<=have,name+" lost cells"
print("OK: added",added,"buildings, nothing removed")
