import json,subprocess,os,sys
src=sys.argv[1]; out=sys.argv[2]
p=json.load(open('out/plan.json'))
ts=[l['end']-0.35 for l in p['lines']]
N=len(ts)
os.makedirs('qc/f',exist_ok=True)
for i,t in enumerate(ts):
    subprocess.run(['ffmpeg','-v','error','-y','-ss',f'{t:.2f}','-i',src,'-frames:v','1','-vf','scale=640:360',f'qc/f/{i:02d}.png'])
args=[]
for i in range(N): args+=['-i',f'qc/f/{i:02d}.png']
lay='|'.join(f'{(i%3)*640}_{(i//3)*360}' for i in range(N))
subprocess.run(['ffmpeg','-v','error','-y',*args,'-filter_complex',f'xstack=inputs={N}:layout={lay}',out])
subprocess.run(['ffmpeg','-v','error','-y','-i',out,'-vf','crop=1920:1080:0:0','qc/sheet-a.png'])
subprocess.run(['ffmpeg','-v','error','-y','-i',out,'-vf','crop=1920:1080:0:1080','qc/sheet-b.png'])
subprocess.run(['ffmpeg','-v','error','-y','-i',out,'-vf','crop=1920:360:0:2160','qc/sheet-c.png'])
