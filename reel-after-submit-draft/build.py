import json, subprocess, os
R='/tmp/claude-0/s/124883650249/scratchpad/reel'; C=R+'/clips'; A=R+'/audio'; S=R+'/stills'; B=R+'/build'
os.chdir(B)
V='scale=1080:1920,fps=24,format=yuv420p,setsar=1'
def run(cmd): subprocess.run(cmd, shell=True, check=True)
def enc(inp, flt, out): run(f'ffmpeg -v error -y {inp} -filter_complex "{flt}" -map "[v]" -an -c:v libx264 -crf 19 -preset medium {out}')
def dur(f): return float(subprocess.check_output(f'ffprobe -v error -show_entries format=duration -of csv=p=0 {f}',shell=True))
# segments
enc(f'-i {C}/clip-01.mp4', f'[0:v]{V}[v]', 's1.mp4')
f2=(11.34+0.4)/7.84; enc(f'-i {C}/clip-02a.mp4 -i {C}/clip-02b.mp4', f'[0:v][1:v]concat=n=2:v=1[c];[c]setpts={f2}*PTS,{V}[v]', 's2.mp4')
f3=(12.28+0.4)/7.84; enc(f'-i {C}/clip-03a.mp4 -i {C}/clip-03b.mp4', f'[0:v][1:v]concat=n=2:v=1[c];[c]setpts={f3}*PTS,{V}[v]', 's3.mp4')
f4=(9.32+0.5)/(3.92+5.13); enc(f'-i {C}/clip-04.mp4 -ss 2.8 -i {C}/clip-04b.mp4', f'[0:v]{V}[a];[1:v]{V}[b];[a][b]concat=n=2:v=1[c];[c]setpts={f4}*PTS,{V}[v]', 's4.mp4')
# stills with crossfades
ins=' '.join(f'-loop 1 -t 1.4 -i {S}/still-{i}.png' for i in range(1,6))
fl=';'.join(f'[{i}:v]scale=1080:1920,fps=24,format=yuv420p,setsar=1[p{i}]' for i in range(5))
prev='p0'
for i in range(1,5):
    fl+=f';[{prev}][p{i}]xfade=transition=fade:duration=0.2:offset={i*1.2:.2f}[x{i}]'; prev=f'x{i}'
fl+=f';[{prev}]null[v]'; enc(ins, fl, 's5.mp4')
enc(f'-i {C}/clip-06a.mp4 -ss 1.35 -i {C}/clip-06b-v2.mp4', f'[0:v]{V}[a];[1:v]crop=iw/1.18:ih/1.18:(iw-ow)/2:ih-oh,setpts=0.85*PTS,{V}[b];[a][b]concat=n=2:v=1[v]', 's6.mp4')
enc(f'-i {C}/clip-07.mp4', f'[0:v]{V}[v]', 's7.mp4')
segs=[f's{i}.mp4' for i in range(1,8)]; D=[dur(s) for s in segs]
T=[sum(D[:i]) for i in range(7)]; print('durations',[round(d,2) for d in D],'starts',[round(t,2) for t in T],'total',round(sum(D),2))
open('list.txt','w').write(''.join(f"file '{s}'\n" for s in segs))
run('ffmpeg -v error -y -f concat -safe 0 -i list.txt -c copy video.mp4')
# captions
fix={'publish':'Publish','bookshelf':'Bookshelf','bookshelf.':'Bookshelf.','"book':'BOOKBOUND','bound"':None}
def words(js, off):
    out=[]
    for w in json.load(open(js))['words']:
        if w['type']!='word': continue
        t=w['text']
        if t in fix:
            t=fix[t]
            if t is None: out[-1]=(out[-1][0],w['end']+off,out[-1][2]); continue
        out.append((w['start']+off,w['end']+off,t))
    return out
ws=words(f'{A}/clip-01-vc-stt.json',T[0])+words(f'{A}/scene-02-stt.json',T[1])+words(f'{A}/scene-03-stt.json',T[2])+words(f'{A}/scene-04-stt.json',T[3])+words(f'{A}/scene-06-stt.json',T[5])+words(f'{A}/clip-07-vc-stt.json',T[6])
chunks=[];cur=[]
for w in ws:
    cur.append(w)
    if len(cur)>=3 or w[2][-1] in '.?,':
        chunks.append(cur);cur=[]
if cur: chunks.append(cur)
def ts(t): h=int(t//3600);m=int(t%3600//60);s=t%60; return f'{h}:{m:02d}:{s:05.2f}'
ev=[]
for i,c in enumerate(chunks):
    st=c[0][0]; en=c[-1][1]+0.15
    if i+1<len(chunks): en=min(en,chunks[i+1][0][0])
    txt=' '.join(x[2] for x in c).rstrip(',.')
    ev.append(f'Dialogue: 0,{ts(st)},{ts(en)},Cap,,0,0,0,,{txt}')
ev.append(f'Dialogue: 1,{ts(0)},{ts(T[1])},Top,,0,0,0,,SUBMITTED IS NOT LIVE')
ev.append(f'Dialogue: 1,{ts(T[3]+0.2)},{ts(T[4])},Top,,0,0,0,,CHECK YOUR BOOKSHELF STATUS')
ev.append(f'Dialogue: 1,{ts(T[6]+3.0)},{ts(T[6]+D[6])},CTA,,0,0,0,,COMMENT BOOKBOUND')
hdr='''[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,DejaVu Sans,66,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,5,2,2,90,90,560,1
Style: Top,DejaVu Serif,70,&H00FFFFFF,&H00FFFFFF,&H0055103B,&H0055103B,1,0,0,0,100,100,1,0,3,22,0,8,80,80,250,1
Style: CTA,DejaVu Serif,78,&H00FFFFFF,&H00FFFFFF,&H006E00C8,&H006E00C8,1,0,0,0,100,100,1,0,3,24,0,8,80,80,300,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
'''
open('subs.ass','w').write(hdr+'\n'.join(ev)+'\n')
# audio mix
tot=sum(D)
items=[(f'{A}/clip-01-vc.mp3',T[0],1.0,''),(f'{A}/scene-02-vo.mp3',T[1],1.0,''),(f'{A}/scene-03-vo.mp3',T[2],1.0,''),(f'{A}/scene-04-vo.mp3',T[3],1.0,''),(f'{A}/scene-06-vo.mp3',T[5],1.0,''),(f'{A}/clip-07-vc.mp3',T[6],1.0,''),
 (f'{A}/sfx-clock.mp3',T[2],0.22,f'atrim=0:{D[2]},afade=t=in:d=0.6,afade=t=out:st={D[2]-0.8}:d=0.8,')]
for i in range(5): items.append((f'{A}/sfx-chime.mp3',T[4]+0.1+i*1.2,0.55,''))
items.append((f'{A}/sfx-piano.mp3',T[6]-0.4,0.28,f'atrim=0:{D[6]+0.4},afade=t=in:d=1.0,afade=t=out:st={D[6]-1.2}:d=1.2,'))
inp=' '.join(f'-i {f}' for f,_,_,_ in items)
fl=';'.join(f'[{i}:a]{x}volume={v},aresample=44100,adelay={int(t*1000)}:all=1[a{i}]' for i,(f,t,v,x) in enumerate(items))
fl+=';'+''.join(f'[a{i}]' for i in range(len(items)))+f'amix=inputs={len(items)}:normalize=0:duration=longest,atrim=0:{tot},alimiter=limit=0.95[a]'
run(f'ffmpeg -v error -y {inp} -filter_complex "{fl}" -map "[a]" -c:a aac -b:a 192k mix.m4a')
run(f'ffmpeg -v error -y -i video.mp4 -i mix.m4a -vf "ass=subs.ass" -map 0:v -map 1:a -c:v libx264 -crf 20 -preset medium -c:a copy -shortest -movflags +faststart draft.mp4')
print('done', dur('draft.mp4'))
