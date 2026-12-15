"""Validate an agent-selected EDL; optionally assemble matching mono audio."""
import argparse, json, math, subprocess
from pathlib import Path

def validate(data, source_duration=None):
    fps=float(data.get('fps',30)); pos=0.0; ids=set()
    if not math.isfinite(fps) or fps<=0: raise ValueError('Invalid fps')
    clips=data.get('clips',[])
    if not clips: raise ValueError('No kept clips')
    for c in clips:
        ident=c['id']
        if not ident or ident in ids: raise ValueError('Missing/duplicate clip id')
        ids.add(ident)
        start,end,at,dur=[float(c[k]) for k in ('source_in','source_out','timeline_start','duration')]
        if not all(math.isfinite(v) for v in (start,end,at,dur)): raise ValueError('Nonfinite timing')
        if start<0 or dur<=0 or abs(end-start-dur)>0.00002: raise ValueError(f'{ident}: source range/duration mismatch')
        if abs(at-pos)>0.00002: raise ValueError(f'{ident}: timeline gap/overlap')
        if abs(dur*fps-round(dur*fps))>0.0001: raise ValueError(f'{ident}: duration not frame aligned')
        if float(c.get('rate',1))!=1: raise ValueError('Helper supports rate=1 only')
        if source_duration is not None and end>source_duration+0.00002: raise ValueError(f'{ident}: beyond source')
        pos+=dur
    if abs(float(data['duration'])-pos)>0.00002: raise ValueError('Total duration mismatch')
    return pos

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('edl',type=Path);p.add_argument('--source',type=Path)
    p.add_argument('--output',type=Path);p.add_argument('--overwrite',action='store_true')
    a=p.parse_args();data=json.loads(a.edl.read_text());sd=None
    if a.source:
        meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_format','-show_streams','-of','json',str(a.source)]))
        if not any(s['codec_type']=='audio' for s in meta['streams']): raise ValueError('Source has no audio')
        sd=float(meta['format']['duration'])
    total=validate(data,sd)
    if a.output:
        if not a.source: p.error('--output requires --source')
        if a.source.resolve()==a.output.resolve(): p.error('Output must not overwrite source')
        a.output.parent.mkdir(parents=True,exist_ok=True)
        chains=[f"[0:a]atrim=start={c['source_in']}:duration={c['duration']},asetpts=PTS-STARTPTS[a{i}]" for i,c in enumerate(data['clips'])]
        chains.append(''.join(f'[a{i}]' for i in range(len(data['clips'])))+f"concat=n={len(data['clips'])}:v=0:a=1[out]")
        subprocess.run(['ffmpeg','-v','error','-y' if a.overwrite else '-n','-i',str(a.source),'-filter_complex',';'.join(chains),'-map','[out]','-ac','1','-ar','48000','-c:a','pcm_s24le',str(a.output)],check=True)
    print(json.dumps({'ok':True,'clips':len(data['clips']),'duration':round(total,6)}))
if __name__=='__main__': main()
