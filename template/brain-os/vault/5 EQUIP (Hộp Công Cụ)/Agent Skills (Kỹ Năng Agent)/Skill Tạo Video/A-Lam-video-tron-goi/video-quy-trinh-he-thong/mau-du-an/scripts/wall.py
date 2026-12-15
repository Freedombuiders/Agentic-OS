import subprocess,os,random
random.seed(7)
tiles=sorted(os.listdir('work/tile'))
COLS,ROWS=25,8
order=tiles[:]; random.shuffle(order)
seq=(order*3)[:COLS*ROWS]
os.makedirs('work/plates',exist_ok=True)
rows=[]
for r in range(ROWS):
    ins=[];f=[]
    for c in range(COLS):
        t=seq[r*COLS+c]
        ins+=['-stream_loop','-1','-ss',str((r*0.37+c*0.61)%5),'-t','10','-i',f'work/tile/{t}']
        f.append(f'[{c}:v]scale=108:192,pad=116:200:4:4:color=0x141210,setsar=1[t{c}]')
    f.append(''.join(f'[t{c}]' for c in range(COLS))+f'hstack=inputs={COLS}[o]')
    out=f'work/plates/row{r}.mp4'
    subprocess.run(['ffmpeg','-nostats','-loglevel','error','-y',*ins,'-filter_complex',';'.join(f),'-map','[o]','-t','10','-r','30','-c:v','libx264','-preset','veryfast','-crf','18',out],check=True)
    rows.append(out)
ins=[];
for o in rows: ins+=['-i',o]
subprocess.run(['ffmpeg','-nostats','-loglevel','error','-y',*ins,'-filter_complex',''.join(f'[{i}:v]' for i in range(ROWS))+f'vstack=inputs={ROWS},pad=2900:1600:0:0:color=0x141210[o]','-map','[o]','-c:v','libx264','-preset','medium','-crf','20','-pix_fmt','yuv420p','-g','15','work/plates/wall.mp4'],check=True)
print('ok')
