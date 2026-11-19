"""Fetch original CC0 scanned foliage and rock from Poly Haven into an authoring cache."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import md5
import json
from pathlib import Path
from urllib.request import Request, urlopen

def fetch(url):
    with urlopen(Request(url,headers={'User-Agent':'DegenCity-Rio-world-authoring/1.0'}),timeout=180) as response:
        return response.read()
def download(job):
    file,record=job
    if file.exists() and md5(file.read_bytes()).hexdigest()==record["md5"]:return
    file.parent.mkdir(parents=True,exist_ok=True)
    for attempt in range(3):
        try:
            data=fetch(record["url"])
            if md5(data).hexdigest()!=record["md5"]:raise ValueError("Asset checksum mismatch")
            file.write_bytes(data);return
        except Exception:
            if attempt==2:raise
def main():
    ap=argparse.ArgumentParser();ap.add_argument('cache',type=Path);args=ap.parse_args()
    jobs=[]
    for ident in ['island_tree_01','island_tree_02','jacaranda_tree','rock_face_03']:
        source=json.loads(fetch('https://api.polyhaven.com/files/'+ident));folder=args.cache/ident
        if ident=='rock_face_03':
            for field in ['Diffuse','nor_gl']:
                jobs.append((folder/(field+'.jpg'),source[field]['1k']['jpg']))
            continue
        file=source['gltf']['1k']['gltf']; jobs.append((folder/(ident+'.gltf'),file))
        jobs+= [(folder/path,record) for path,record in file['include'].items()]
        jobs += [(folder/'textures/leaves-alpha.png',source['leaves_alpha']['1k']['png'])]
    with ThreadPoolExecutor(max_workers=6) as pool:list(pool.map(download,jobs))
    manifest=[{'file':str(path.relative_to(args.cache)),'url':rec['url'],'md5':rec['md5'],'bytes':rec['size']} for path,rec in jobs]
    (args.cache/'sources.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print('Verified',len(jobs),'CC0 source components.')
if __name__=='__main__':main()
