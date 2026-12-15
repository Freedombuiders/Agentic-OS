# Tấm nền video dọc trên nền mờ của chính video đó (không crop chủ thể).
import subprocess,os
def run(a): subprocess.run(['ffmpeg','-nostats','-loglevel','error','-y',*a],check=True)
os.makedirs('work/seg',exist_ok=True)
VF="[0:v]split[a][b];[a]scale=1920:3414,crop=1920:1080,boxblur=28:2,eq=brightness=-0.18:saturation=0.8[bg];[b]scale=562:1000[fg];[bg][fg]overlay=679:40,fps=30,setsar=1"
# H1: 12 nhát 0,2667 s từ 12 video thật khác nhau
order=['01','10','15','06','03','12','16','07','02','14','18','09']
segs=[]
for k,i in enumerate(order):
    o=f'work/seg/h1-{k:02d}.mp4'
    run(['-ss','1.2','-t','0.2667','-i',f'comp/assets/rv/r{i}.mp4','-filter_complex',VF,'-frames:v','8','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p',o])
    segs.append(o)
open('work/seg/h1.txt','w').write(''.join(f"file '{os.path.basename(s)}'\n" for s in segs))
run(['-f','concat','-safe','0','-i','work/seg/h1.txt','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-r','30','comp/assets/h1.mp4'])
# K3: 6 quảng cáo đứng cạnh nhau trên nền mờ
ins=[]
for i in range(1,7): ins+=['-i',f'comp/assets/rv/b{i}.mp4']
fc="[4:v]scale=1920:3414,crop=1920:1080,boxblur=30:2,eq=brightness=-0.25:saturation=0.7,trim=0:5,setpts=PTS-STARTPTS[bg];"
fc+=''.join(f"[{i}:v]trim=0:5,setpts=PTS-STARTPTS,scale=282:502[v{i}];" for i in range(6))
fc+="[bg][v0]overlay=72:300[o0];"+''.join(f"[o{i-1}][v{i}]overlay={72+i*302}:300[o{i}];" for i in range(1,6))
fc+="[o5]fps=30,setsar=1[out]"
run([*ins,'-filter_complex',fc,'-map','[out]','-t','5','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','comp/assets/k3ads.mp4'])
print('ok')
