"""Optional Python collector. Only sequence metadata is persisted."""
import argparse, json, time, csv, sys
import websocket

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--symbol",choices=["BTCUSDT","ETHUSDT","SOLUSDT"],default="BTCUSDT")
    p.add_argument("--count",type=int,default=600)
    args = p.parse_args()
    ws = websocket.create_connection("wss://data-stream.binance.vision/ws/"+args.symbol.lower()+"@depth@100ms", timeout=12)
    out = csv.writer(sys.stdout, lineterminator="\n")
    out.writerow(["receive_ms","type","first","last","event_ms"])
    try:
        for _ in range(args.count):
            packet = ws.recv()
            now = time.time_ns()//1000000
            data = json.loads(packet)
            assert data["s"] == args.symbol and data["e"] == "depthUpdate"
            out.writerow([now,"update",data["U"],data["u"],data["E"]])
            sys.stdout.flush()
    finally:
        ws.close()
if __name__=="__main__":
    main()
