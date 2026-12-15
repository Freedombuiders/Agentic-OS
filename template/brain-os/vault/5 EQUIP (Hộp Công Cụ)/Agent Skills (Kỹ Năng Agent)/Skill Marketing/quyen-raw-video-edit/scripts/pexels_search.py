"""Search Pexels photos; keep credentials outside artifacts and stdout."""
import argparse,json,os,urllib.request,urllib.parse
from pathlib import Path

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('query');p.add_argument('--output',required=True,type=Path);p.add_argument('--count',type=int,default=8);a=p.parse_args()
    if a.output.exists(): p.error('Output exists; choose a new manifest path')
    key=os.environ.get('PEXELS_API_KEY','').strip();cfg=Path.home()/'.config/pexels/api-key'
    if not key and cfg.exists():key=cfg.read_text().strip()
    if not key: p.error('Set PEXELS_API_KEY or ~/.config/pexels/api-key')
    url='https://api.pexels.com/v1/search?'+urllib.parse.urlencode({'query':a.query,'per_page':max(1,min(a.count,80))})
    req=urllib.request.Request(url,headers={'Authorization':key,'User-Agent':'QuyenVideoEditor/1.0'})
    with urllib.request.urlopen(req,timeout=45) as r: data=json.load(r)
    result={'query':a.query,'photos':[{k:ph[k] for k in ('id','url','photographer','photographer_url','alt','width','height','src')} for ph in data.get('photos',[])]}
    a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2))
    print(json.dumps({'photos':len(result['photos']),'manifest':str(a.output)}))
if __name__=='__main__':main()
