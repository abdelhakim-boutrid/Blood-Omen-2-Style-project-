import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import base64,json,subprocess,os,glob
G=ROOT
b=lambda p:base64.b64encode(open(p,'rb').read()).decode()
man=json.load(open(G+'/audio/manifest.json'))
assets={'sevran':b(G+'/out/sevran.glb'),'warden':b(G+'/out/warden.glb'),'anim':json.load(open(G+'/out/sevran_anim.json')),
 'tex':{n:b(f'{G}/web/{n}.webp') for n in ('cobble_col','cobble_nrm','stone_col','stone_nrm')},
 'audio':{k:[b(f'{G}/audio/{f}') for f in v] for k,v in man.items()}}
subprocess.run('npx esbuild game.js --bundle --minify --format=iife --outfile=bundle.js --log-level=warning',shell=True,cwd=G+'/web',check=True)
font=lambda pat:b(glob.glob(f'{G}/web/node_modules/@fontsource/{pat}')[0])
html=open(G+'/web/shell.html').read()
html=html.replace('__CINZEL__',font('cinzel/files/cinzel-latin-600-normal.woff2')).replace('__FELL__',font('im-fell-english/files/im-fell-english-latin-400-normal.woff2'))
js=open(G+'/web/bundle.js').read().replace('</script','<\\/script')
html=html.replace('/*ASSETS*/','window.ASSETS='+json.dumps(assets)+';').replace('/*GAME*/',js)
os.makedirs(G+'/dist',exist_ok=True); open(G+'/dist/Marrowbell.html','w').write(html); print(len(html)/1e6,'MB')
