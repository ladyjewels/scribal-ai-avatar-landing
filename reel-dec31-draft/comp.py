import numpy as np, subprocess, json, sys, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
R='/tmp/claude-0/s/124883650249/scratchpad/dec'; B=R+'/build'; A=R+'/audio'; G=R+'/gfx'
FPS=24; Wd,Ht=1080,1920
NF=[106,192,271,335,120,324,167]; ST=[sum(NF[:i]) for i in range(7)]; TOT=sum(NF)
S=[s/FPS for s in ST]; END=TOT/FPS
VO=0.2  # voiceover start offset inside each VO scene
SERIF='/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'; SANS='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
PLUM=(59,16,85); MAG=(200,0,110); GOLD=(212,160,23); CREAM=(250,244,232)
def F(p,s): return ImageFont.truetype(p,s)
masks={'01':np.load(R+'/masks/clip-01.npy'),'07':np.load(R+'/masks/clip-07.npy')}
card=Image.open(G+'/proof-card.png'); sticker=Image.open(G+'/sticker.png'); logo=Image.open('/home/user/scribal-ai-avatar-landing/brand/g2f-logo-transparent-hd.png')
def sync(scene,word):
    for w in json.load(open(f'{A}/scene-{scene}-stt.json'))['words']:
        if w['type']=='word' and w['text'].strip('.,?').lower()==word: return w['start']
T_CORR=S[1]+VO+sync('02','corrections'); T_REL=S[2]+VO+sync('03','release')
T_TEXT=S[3]+VO+sync('04','text'); T_FILES=S[3]+VO+sync('04','files'); T_TIME=S[3]+VO+sync('04','time')
T_CHOOSE=S[5]+VO+sync('06','choose')
def vcw(c,k):
    for w in json.load(open(f'{A}/clip-{c}-audio-stt.json'))['words']:
        if w['type']=='word' and w['text'].strip('"').lower()==k: return w['start']
T_COMMENT=S[6]+vcw('07','comment'); T_YOUR=S[6]+vcw('07','your')
T_STICK=S[6]+5.0; T_BRAND=END-1.0
EV={'corr':T_CORR,'rel':T_REL,'text':T_TEXT,'files':T_FILES,'time':T_TIME,'choose':T_CHOOSE,'comment':T_COMMENT,'stick':T_STICK,'brand':T_BRAND,'S':S,'END':END}
# captions
def words(js,off,src_off=0.0):
    out=[]
    for w in json.load(open(js))['words']:
        if w['type']!='word': continue
        st=w['start']-src_off
        if st<0: continue
        out.append([st+off,w['end']-src_off+off,w['text']])
    return out
ws=words(f'{A}/clip-01-vc-stt.json',S[0],1.2)+words(f'{A}/scene-02-stt.json',S[1]+VO)+words(f'{A}/scene-03-stt.json',S[2]+VO)+words(f'{A}/scene-04-stt.json',S[3]+VO)+words(f'{A}/scene-06-stt.json',S[5]+VO)+words(f'{A}/clip-07-vc-stt.json',S[6])
# merge "book bound"
m=[]
for w in ws:
    if w[2].startswith('"book'): w[2]='BOOKBOUND'
    elif w[2].startswith('bound'): m[-1][1]=w[1]; m[-1][2]='BOOKBOUND'+w[2][len('bound"'):]; continue
    m.append(w)
chunks=[];cur=[]
for w in m:
    cur.append(w)
    if len(cur)>=3 or w[2][-1] in '.?,': chunks.append(cur);cur=[]
if cur: chunks.append(cur)
caps=[]
for i,c in enumerate(chunks):
    st=c[0][0]; en=c[-1][1]+0.15
    if i+1<len(chunks): en=min(en,chunks[i+1][0][0])
    caps.append((st,en,' '.join(x[2] for x in c).rstrip(',.')))
json.dump({'ev':EV,'caps':caps},open(B+'/timing.json','w'),indent=1)
fc=F(SANS,82)
def caption(img,t):
    for st,en,tx in caps:
        if st<=t<en:
            d=ImageDraw.Draw(img); lines=[tx]
            if d.textlength(tx,font=fc)>900:
                p=tx.split(); k=len(p)//2 if len(p)>2 else 1; lines=[' '.join(p[:k]),' '.join(p[k:])]
            for i,l in enumerate(lines):
                w=d.textlength(l,font=fc); d.text(((Wd-w)/2,(1290 if len(lines)==1 else 1240)+i*100),l,font=fc,fill='white',stroke_width=8,stroke_fill='black')
def zoom(img,z,cx=540,cy=960):
    if z<=1.001: return img
    w,h=Wd/z,Ht/z; x=min(max(cx-w/2,0),Wd-w); y=min(max(cy-h/2,0),Ht-h)
    return img.resize((Wd,Ht),Image.BICUBIC,box=(x,y,x+w,y+h))
def pop(t,t0,dur=3/24):
    if t<t0: return 0
    k=(t-t0)/dur
    if k>=1: return 1.0
    return 1.18*k if k<0.75 else 1.18-(k-0.75)/0.25*0.18
def paste_scaled(img,src,cx,cy,s,width):
    if s<=0: return
    w=int(width*s); h=int(src.height*w/src.width)
    if w<4: return
    im=src.resize((w,h),Image.LANCZOS); img.alpha_composite(im,(int(cx-w/2),int(cy-h/2)))
def behind(base,mask,lines,font,fill,ys,shadow=True):
    layer=Image.new('RGBA',(Wd,Ht),(0,0,0,0)); d=ImageDraw.Draw(layer)
    for tx,y in zip(lines,ys):
        w=d.textlength(tx,font=font); d.text(((Wd-w)/2,y),tx,font=font,fill=fill,stroke_width=3,stroke_fill=(255,255,255,255))
    out=base.copy(); out.alpha_composite(layer)
    mk=Image.fromarray(mask).resize((Wd,Ht),Image.BILINEAR)
    out.paste(base,(0,0),mk); return out
fH=F(SERIF,118); fC=F(SERIF,112)
def boxlines(img,lines,cy,s,fill,color,size):
    if s<=0: return
    f=F(SERIF,int(size*s)); d=ImageDraw.Draw(img); lh=int(size*s*1.25); pad=int(30*s)
    ws=[d.textlength(t,font=f) for t in lines]; W=max(ws); H=lh*len(lines)
    d.rounded_rectangle(((Wd-W)/2-pad,cy-H/2-pad*0.7,(Wd+W)/2+pad,cy+H/2+pad*0.7),radius=int(22*s),fill=fill+(245,))
    for i,(t,w) in enumerate(zip(lines,ws)): d.text(((Wd-w)/2,cy-H/2+i*lh+int(6*s)),t,font=f,fill=color)
def textbox(img,tx,cy,s,fill=PLUM,size=96):
    if s<=0: return
    f=F(SERIF,int(size*s)); d=ImageDraw.Draw(img); w=d.textlength(tx,font=f); h=int(size*s*1.15); pad=int(34*s)
    d.rounded_rectangle(((Wd-w)/2-pad,cy-h/2-pad*0.6,(Wd+w)/2+pad,cy+h/2+pad*0.6),radius=int(22*s),fill=fill+(240,))
    d.text(((Wd-w)/2,cy-h/2+int(4*s)),tx,font=f,fill='white')
LIST=['Finish manuscript edits','Review interior and cover files','Check the proof copy','Choose your milestone date']
fL=F(SERIF,46)
def listpanel(img,s,checked):
    if s<=0: return
    pw,ph=980,560; pnl=Image.new('RGBA',(pw,ph),(0,0,0,0)); d=ImageDraw.Draw(pnl)
    d.rounded_rectangle((0,0,pw-1,ph-1),radius=34,fill=CREAM+(250,),outline=GOLD,width=6)
    for i,tx in enumerate(LIST):
        y=70+i*120; d.rounded_rectangle((50,y,110,y+60),radius=10,outline=GOLD,width=6)
        if i==3 and checked>0:
            d.rounded_rectangle((50,y,110,y+60),radius=10,fill=GOLD,outline=GOLD,width=6)
            if checked>0.5: d.line([(62,y+30),(77,y+46),(100,y+14)],fill='white',width=9)
        d.text((140,y+4),tx,font=fL,fill=PLUM)
    paste_scaled(img,pnl,540,560,s,pw)
fN=F(SERIF,92)
def newdate(img,s):
    if s<=0: return
    lay=Image.new('RGBA',(1000,300),(0,0,0,0)); d=ImageDraw.Draw(lay)
    for i,tx in enumerate(['FINAL PROOF','JAN 15']):
        w=d.textlength(tx,font=fN); d.text(((1000-w)/2,i*120),tx,font=fN,fill=MAG)
    lay=lay.rotate(10,resample=Image.BICUBIC,expand=True)
    paste_scaled(img,lay,500,965,s,lay.width)
def strike(img,k):
    if k<=0: return
    x0,y0,x1,y1=60,662,840,522
    d=ImageDraw.Draw(img); d.line([(x0,y0),(x0+(x1-x0)*k,y0+(y1-y0)*k)],fill=MAG,width=14)
def barwipe(img,t):
    t0,t1=S[1]-0.18,S[1]+0.18
    if not(t0<=t<=t1): return
    k=(t-t0)/(t1-t0); x=-500+k*(Wd+1000); d=ImageDraw.Draw(img)
    d.polygon([(x,0),(x+420,0),(x+300,Ht),(x-120,Ht)],fill=GOLD+(255,)); d.polygon([(x+420,0),(x+470,0),(x+350,Ht),(x+300,Ht)],fill=MAG+(255,))
def sparkles(img,k,cx,cy):
    d=ImageDraw.Draw(img)
    for i in range(12):
        ang=i*math.pi/6+0.3; r=80+k*360; x=cx+r*math.cos(ang); y=cy+r*math.sin(ang); s=max(0,22*(1-k))
        if s>1: d.polygon([(x,y-s),(x+s*0.3,y),(x,y+s),(x-s*0.3,y)],fill=GOLD+(255,)); d.polygon([(x-s,y),(x,y+s*0.3),(x+s,y),(x,y-s*0.3)],fill=GOLD+(255,))
def brand(t):
    img=Image.new('RGBA',(Wd,Ht),(255,255,255,255)); s=min(1,(t-T_BRAND)/0.25)
    paste_scaled(img,logo,540,880,0.9+0.1*s,940)
    f=F(SERIF,52); d=ImageDraw.Draw(img)
    for i,tx in enumerate(['Finish. Publish.','Build Beyond the Book.']): w=d.textlength(tx,font=f); d.text(((Wd-w)/2,1220+i*72),tx,font=f,fill=PLUM)
    d.rectangle((0,0,Wd,18),fill=MAG); d.rectangle((0,Ht-18,Wd,Ht),fill=GOLD)
    return img
def frame(gi,fr):
    t=gi/FPS; sc=max(i for i in range(7) if ST[i]<=gi); li=gi-ST[sc]; lt=li/FPS
    img=Image.fromarray(fr).convert('RGBA')
    if sc==0:
        mi=min(int(round((1.05+lt)*24)),len(masks['01'])-1)
        img=zoom(img,1.35 if lt>=2.0 else 1.0,540,700)
        boxlines(img,['WHAT IF','DECEMBER 31 COMES?'],1130,pop(lt,0.0),GOLD,PLUM,64)
    elif sc==1:
        paste_scaled(img,card,700,420,pop(t,T_CORR,4/24),620)
    elif sc==2:
        z=1.0+0.4*lt/(NF[2]/FPS)
        if t>=T_REL: z=z*1.45
        img=zoom(img,z,540,900)
    elif sc==3:
        lab=None
        for tt,tx in [(T_TEXT,'TEXT'),(T_FILES,'FILES'),(T_TIME,'TIMING')]:
            if t>=tt: lab=(tt,tx)
        if lab: textbox(img,lab[1],340,pop(t,lab[0]),PLUM,110)
    elif sc==4:
        strike(img,min(1,max(0,(lt-1.0)/1.0)))
        newdate(img,pop(lt,2.1))
        img=zoom(img,1.0+0.06*lt/5.0,540,800)
    elif sc==5:
        listpanel(img,pop(lt,0.15,4/24),1 if t>=T_CHOOSE else 0)
    elif sc==6:
        if t>=T_BRAND: img=brand(t)
        else:
            mi=min(li,len(masks['07'])-1)
            img=zoom(img,1.35 if t<T_YOUR else 1.0,540,700)
            if t>=T_COMMENT: boxlines(img,['COMMENT','BOOKBOUND'],1020,pop(t,T_COMMENT),MAG,'white',80)
            if t>=T_STICK:
                k=min(1,(t-T_STICK)/0.6); sparkles(img,k,905,800); paste_scaled(img,sticker,905,800,pop(t,T_STICK,5/24),250)
    if not(sc==6 and t>=T_BRAND): caption(img,t)
    barwipe(img,t)
    return np.asarray(img.convert('RGB'))
if __name__=='__main__':
    prev=[float(x) for x in sys.argv[1:]]
    src=subprocess.Popen(f'ffmpeg -v error -f concat -safe 0 -i {B}/list.txt -f rawvideo -pix_fmt rgb24 -',shell=True,stdout=subprocess.PIPE)
    sink=None if prev else subprocess.Popen(f'ffmpeg -v error -y -f rawvideo -pix_fmt rgb24 -s 1080x1920 -r 24 -i - -c:v libx264 -crf 19 -preset medium -pix_fmt yuv420p {B}/video.mp4',shell=True,stdin=subprocess.PIPE)
    want={int(round(p*FPS)) for p in prev}
    for gi in range(TOT):
        buf=src.stdout.read(Wd*Ht*3)
        if len(buf)<Wd*Ht*3: print('short at',gi); break
        if prev:
            if gi in want: Image.fromarray(frame(gi,np.frombuffer(buf,np.uint8).reshape(Ht,Wd,3))).resize((270,480)).save(f'{B}/p{gi:05d}.jpg')
            continue
        sink.stdin.write(frame(gi,np.frombuffer(buf,np.uint8).reshape(Ht,Wd,3)).tobytes())
    if sink: sink.stdin.close(); sink.wait()
    print('ok',TOT,EV)
