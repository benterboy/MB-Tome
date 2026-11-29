import asyncio, base64, io
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
R='/home/claude/mbyou/android/app/src/main/res/'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(); await pg.goto('http://localhost:8765/_icon.html'); await pg.wait_for_function('window.out', timeout=30000)
        out = await pg.evaluate('window.out'); await b.close()
    im={k:Image.open(io.BytesIO(base64.b64decode(v.split(',')[1]))).convert('RGBA') for k,v in out.items()}
    im['full'].save('/tmp/icon_full.png')
    for d,s in dict(mdpi=48,hdpi=72,xhdpi=96,xxhdpi=144,xxxhdpi=192).items():
        sq=im['full'].resize((s,s),Image.LANCZOS)
        rr=Image.new('L',(s*4,s*4),0); ImageDraw.Draw(rr).rounded_rectangle((0,0,s*4-1,s*4-1),radius=int(s*4*0.2),fill=255); rr=rr.resize((s,s),Image.LANCZOS)
        a=sq.copy(); a.putalpha(rr); a.save(R+f'mipmap-{d}/ic_launcher.png')
        circ=Image.new('L',(s*4,s*4),0); ImageDraw.Draw(circ).ellipse((0,0,s*4-1,s*4-1),fill=255); circ=circ.resize((s,s),Image.LANCZOS)
        c=sq.copy(); c.putalpha(circ); c.save(R+f'mipmap-{d}/ic_launcher_round.png')
        f=int(s*108/48); comp=Image.alpha_composite(im['bg'],im['fg']).resize((f,f),Image.LANCZOS)
        im['fg'].resize((f,f),Image.LANCZOS).save(R+f'mipmap-{d}/ic_launcher_foreground.png')
        im['bg'].resize((f,f),Image.LANCZOS).convert('RGB').save(R+f'mipmap-{d}/ic_launcher_background.png')
    import glob
    for path in glob.glob(R+'drawable*/splash.png'):
        w,h=Image.open(path).size
        src=im['spl'] if w>h else im['sp']
        sw,sh=src.size; sc=max(w/sw,h/sh); r=src.resize((int(sw*sc)+1,int(sh*sc)+1),Image.LANCZOS)
        r=r.crop(((r.width-w)//2,(r.height-h)//2,(r.width-w)//2+w,(r.height-h)//2+h)); r.convert('RGB').save(path)
    print('ok')
asyncio.run(main())
