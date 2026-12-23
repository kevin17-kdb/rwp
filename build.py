from pathlib import Path
import subprocess, os, base64, json
os.chdir(Path(__file__).parent)
src = Path('src')
if os.getenv('WASM_REBUILD'):
    for name, symbols in [('gate','init ingest status watermark freshness'),
                          ('book','clearBook level seal coverage priceAt sizeAt')]:
        subprocess.run([os.getenv('ZIG','zig'),'c++','-target','wasm32-freestanding',
                        '-nostdlib','-fno-exceptions','-fno-rtti','-O3','-Wl,--no-entry',
                        *['-Wl,--export='+s for s in symbols.split()],'-s',
                        f'src/{name}.cpp','-o',name+'.wasm'],check=True)
def wasm(name):
    return base64.b64encode(Path(name+'.wasm').read_bytes()).decode()
html=(src/'template.html').read_text()
frames=json.loads(Path('book.json').read_text())
assets={'LAB':(src/'lab.html').read_text(),'STYLE':(src/'style.css').read_text(),
        'CODE':'\n'.join((src/file).read_text() for file in ['replay.js','app.js','book.js','lab.js']),
        'ENGINE':wasm('gate'),'BOOK':wasm('book'),
        'FRAMES':json.dumps(frames,separators=(',',':')).replace('<',r'\u003c'),
        'TRACE':Path('BTCUSDT.csv').read_text().strip()}
for name,value in assets.items():
    html=html.replace('@@'+name+'@@',value)
Path('index.html').write_text(html)
