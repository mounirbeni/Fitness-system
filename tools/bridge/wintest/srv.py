import http.server,collections,json
got=collections.defaultdict(list)
class H(http.server.BaseHTTPRequestHandler):
    def do(s):
        b=s.rfile.read(int(s.headers.get('content-length')or 0)).decode()
        if s.path=='/dump': o=json.dumps(got).encode()
        else:
            sn=s.path.split('SN=')[1].split('&')[0]; bad=sn=='UNKNOWN01'
            if not bad: got[sn].append([s.command,s.path,b])
            o=b'ERROR' if bad else b'OK'; 
            if bad: s.send_response(403);s.send_header('content-length','5');s.end_headers();s.wfile.write(o);return
        s.send_response(200);s.send_header('content-length',str(len(o)));s.end_headers();s.wfile.write(o)
    do_GET=do_POST=do
    def log_message(*a):pass
http.server.ThreadingHTTPServer(('127.0.0.1',9099),H).serve_forever()
