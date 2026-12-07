import json, subprocess, sys
MUSIC=float(sys.argv[1]) if len(sys.argv)>1 else 0.12
A='/tmp/claude-0/s/124883650249/scratchpad/dec/audio'; t=json.load(open('timing.json'))['ev']; S=t['S']; END=t['END']
D3=S[3]-S[2]; D7=END-S[6]
it=[(f'{A}/clip-01-vc.mp3',0,1.0,'atrim=1.2:5.616,asetpts=PTS-STARTPTS,'),
(f'{A}/scene-02-vo.mp3',S[1]+0.2,1.0,''),(f'{A}/scene-03-vo.mp3',S[2]+0.2,1.0,''),(f'{A}/scene-04-vo.mp3',S[3]+0.2,1.0,''),(f'{A}/scene-06-vo.mp3',S[5]+0.2,1.0,''),
(f'{A}/clip-07-vc.mp3',S[6],1.0,'atrim=0:5.97,'),
(f'{A}/sfx-whoosh.mp3',S[1]-0.25,0.5,''),
(f'{A}/sfx-clock.mp3',S[2],0.25,f'atrim=0:{D3},afade=t=out:st={D3-0.3}:d=0.3,'),
(f'{A}/sfx-pen.mp3',S[4]+0.95,0.8,''),(f'{A}/sfx-chime.mp3',t['choose'],0.55,''),(f'{A}/sfx-sparkle.mp3',t['stick'],0.5,''),
(f'{A}/sfx-music.mp3',S[6],MUSIC,f'atrim=0:{D7},afade=t=in:d=0.6,afade=t=out:st={D7-1.0}:d=1.0,')]
for p in [t['corr'],t['text'],t['files'],t['time'],S[4]+2.1,S[5]+0.15]: it.append((f'{A}/sfx-pop.mp3',p,0.6,''))
inp=' '.join(f'-i {f}' for f,*_ in it)
fl=';'.join(f'[{i}:a]{x}volume={v},aresample=44100,adelay={int(p*1000)}:all=1[a{i}]' for i,(f,p,v,x) in enumerate(it))
fl+=';'+''.join(f'[a{i}]' for i in range(len(it)))+f'amix=inputs={len(it)}:normalize=0:duration=longest,atrim=0:{END},loudnorm=I=-12.3:TP=-1.5:LRA=11[a]'
subprocess.run(f'ffmpeg -v error -y {inp} -filter_complex "{fl}" -map "[a]" -ar 48000 -c:a aac -b:a 192k mix.m4a',shell=True,check=True)
subprocess.run('ffmpeg -v error -y -i video.mp4 -i mix.m4a -map 0:v -map 1:a -c:v copy -c:a copy -shortest -movflags +faststart draft.mp4',shell=True,check=True)
