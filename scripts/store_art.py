from PIL import Image, ImageDraw, ImageFont
import os
FONT='/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'
NAVY=(27,27,58); YELLOW=(255,210,63); RED=(238,66,102)
CAP=['ゲームが勝手に\nルールを変えてくる！','ルール変更は\n2秒前に予告','画面が傾く！\nでも操作はそのまま','重力まで\nひっくり返る','11種類のルールと\n組み合わせを集めよう','実績を取ると\nキャラクターが増える']
os.makedirs('/tmp/store/final', exist_ok=True)
for plat in ['ios','android']:
    for i,cap in enumerate(CAP,1):
        shot=Image.open(f'/tmp/store/{plat}-{i}.png').convert('RGB'); W,H=shot.size
        img=Image.new('RGB',(W,H),YELLOW); d=ImageDraw.Draw(img)
        band=int(H*0.2); fs=int(W*0.075)
        f=ImageFont.truetype(FONT,fs,index=0)
        d.multiline_text((W//2+5,band//2+5),cap,font=f,fill=RED,anchor='mm',align='center',spacing=fs*0.25)
        d.multiline_text((W//2,band//2),cap,font=f,fill=NAVY,anchor='mm',align='center',spacing=fs*0.25)
        sh=H-band-int(H*0.03); sw=int(W*sh/H)
        s=shot.resize((sw,sh),Image.LANCZOS)
        mask=Image.new('L',(sw,sh),0); ImageDraw.Draw(mask).rounded_rectangle((0,0,sw,sh),radius=int(sw*0.06),fill=255)
        x=(W-sw)//2; y=band
        d.rounded_rectangle((x-10,y-10,x+sw+10,y+sh+10),radius=int(sw*0.06)+10,fill=NAVY)
        img.paste(s,(x,y),mask)
        img.save(f'/tmp/store/final/{plat}-{i}.png')
# フィーチャーグラフィック（Google Play 1024x500）
g=Image.new('RGB',(1024,500),NAVY); d=ImageDraw.Draw(g)
for k in range(0,1024,64): d.line([(k,0),(k-200,500)],fill=(42,42,85),width=18)
icon=Image.open('/home/claude/rule-houkai/public/icons/icon-512.png').convert('RGB').resize((300,300))
m=Image.new('L',(300,300),0); ImageDraw.Draw(m).rounded_rectangle((0,0,300,300),radius=60,fill=255)
g.paste(icon,(60,100),m)
f1=ImageFont.truetype(FONT,92,index=0); f2=ImageFont.truetype(FONT,40,index=0)
d.text((410+6,170+6),'ルール崩壊！',font=f1,fill=RED,anchor='lm'); d.text((410,170),'ルール崩壊！',font=f1,fill=YELLOW,anchor='lm')
d.text((415,300),'ゲームが勝手に',font=f2,fill=(255,255,255),anchor='lm'); d.text((415,355),'ルールを変えてくる。',font=f2,fill=(255,255,255),anchor='lm')
g.save('/tmp/store/final/feature-graphic.png')
print('ok')
