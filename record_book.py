"""Capture paired public Binance depth streams for the offline recovery lab."""
import json
from decimal import Decimal
from pathlib import Path

def levels(rows):
    out=[]
    for price,qty in rows:
        p=Decimal(price)*100
        q=Decimal(qty)*100000000
        if p!=int(p) or q!=int(q) or not (0<p<2**31 and 0<=q<2**53):
            raise ValueError("Unsupported BTCUSDT precision")
        out.append([int(p),int(q)])
    return out

def pair(messages):
    snapshots,updates={},{}
    for raw in messages:
        d=json.loads(raw)['data']
        if 'lastUpdateId' in d:
            snapshots[d['lastUpdateId']]=d
        else:
            updates[d['u']]=d
    frames=[]
    for end in sorted(snapshots.keys() & updates.keys()):
        s,d=snapshots[end],updates[end]
        if frames and d['U']!=frames[-1][1]+1:
            raise ValueError("Incomplete paired capture. Retry.")
        frames.append([d['U'],end,d['E'],levels(d['b']),levels(d['a']),levels(s['bids']),levels(s['asks'])])
    if len(frames)<60:
        raise ValueError("Need 60 paired frames")
    return frames

def save(messages):
    frames=pair(messages)
    Path('book.json').write_text(json.dumps(frames,separators=(',',':'))+'\n')
    print(len(frames),'paired frames')

if __name__=='__main__':
    import websocket
    ws=websocket.create_connection('wss://data-stream.binance.vision/stream?streams=btcusdt@depth@100ms/btcusdt@depth20@100ms',timeout=15)
    try:
        save(ws.recv() for _ in range(400))
    finally:
        ws.close()
