set -e
C=/tmp/claude-0/s/124883650249/scratchpad/dec/clips; cd /tmp/claude-0/s/124883650249/scratchpad/dec/build
V="scale=1080:1920,fps=24,format=yuv420p,setsar=1"
e(){ ffmpeg -v error -y $1 -filter_complex "$2" -map "[v]" -an -c:v libx264 -crf 16 -preset fast $3; }
e "-ss 1.05 -t 4.4 -i $C/clip-01.mp4" "[0:v]setpts=PTS-STARTPTS,$V[v]" b1.mp4
e "-i $C/clip-02.mp4" "[0:v]setpts=(8.0/7.93)*PTS,$V,trim=0:8.0[v]" b2.mp4
e "-i $C/clip-03.mp4" "[0:v]setpts=(11.3/7.93)*PTS,$V,trim=0:11.3[v]" b3.mp4
e "-i $C/clip-04.mp4" "[0:v]setpts=(14.0/7.93)*PTS,$V,trim=0:14.0[v]" b4.mp4
e "-t 3.0 -i $C/clip-05.mp4" "[0:v]$V,tpad=stop_mode=clone:stop_duration=2.0,trim=0:5.0[v]" b5.mp4
e "-i $C/clip-06.mp4" "[0:v]setpts=1.75*PTS,$V,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1,trim=0:13.5,setpts=PTS-STARTPTS[v]" b6.mp4
e "-i $C/clip-07.mp4" "[0:v]$V,tpad=stop_mode=clone:stop_duration=1.0,trim=0:6.97[v]" b7.mp4
for i in 1 2 3 4 5 6 7; do ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 b$i.mp4; done
