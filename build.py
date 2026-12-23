from pathlib import Path
import subprocess, os, base64
os.chdir(Path(__file__).parent)
src = Path('src')
if os.getenv('WASM_REBUILD'):
    subprocess.run([os.getenv('ZIG','zig'),'c++','-target','wasm32-freestanding','-nostdlib','-fno-exceptions','-fno-rtti','-O3','-Wl,--no-entry',*['-Wl,--export='+s for s in ['init','ingest','status','watermark','freshness']],'-s','src/gate.cpp','-o','gate.wasm'],check=True)
html=(src/'template.html').read_text()
for name,value in [('STYLE',(src/'style.css').read_text()),('CODE',(src/'replay.js').read_text()+(src/'app.js').read_text()),('ENGINE',base64.b64encode(Path('gate.wasm').read_bytes()).decode()),('TRACE',Path('BTCUSDT.csv').read_text().strip())]:
    html=html.replace('@@'+name+'@@',value)
Path('index.html').write_text(html)
