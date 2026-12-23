import socket,struct,sys,threading
# usage: ip tcp|udp recsize key serial
ip,proto,rs,key,sn=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),sys.argv[5]
from zk.base import make_commkey
import datetime
now=datetime.datetime.now().replace(microsecond=0)
def enc(d): return ((d.year%100)*372+(d.month-1)*31+d.day-1)*86400+(d.hour*60+d.minute)*60+d.second
N=int(sys.argv[6]) if len(sys.argv)>6 else 5
rows=[(i%3+1,now-datetime.timedelta(seconds=(N-i)*7)) for i in range(N)]
IDS={1:'12',2:'345',3:'7'}   # slot -> typed ID
def users():
    b=b''
    for u,i in IDS.items():
        b+= struct.pack('<HB5s8sIxBhI',u,0,b'',b'N%d'%u,0,1,0,int(i)) if rs==8 else struct.pack('<HB8s24sIx7sx24s',u,0,b'',b'N%d'%u,0,b'1',i.encode())
    return struct.pack('<I',len(b))+b
def att():
    b=b''
    for u,t in rows:
        e=struct.pack('<I',enc(t))
        b+= struct.pack('<HB4sB',u,15,e,0) if rs==8 else struct.pack('<I4sBB2sI',int(IDS[u]),e,15,0,b'',0) if rs==16 else struct.pack('<H24sB4sB8s',u,IDS[u].encode(),15,e,0,b'')
    return struct.pack('<I',len(b))+b
def cs(b):
    s=0
    if len(b)%2:b+=b'\0'
    for i in range(0,len(b),2): s+=struct.unpack_from('<H',b,i)[0]
    while s>65535:s-=65535
    s=~s
    while s<0:s+=65535
    return s
class Sess:
    def __init__(s,send): s.send=send;s.id=0x1234;s.ok=False;s.buf=b''
    def r(s,cmd,rep,d=b''): s.send(struct.pack('<4H',cmd,cs(struct.pack('<4H',cmd,0,s.id,rep)+d),s.id,rep)+d)
    def on(s,p):
        cmd,c,sid,rep=struct.unpack('<4H',p[:8]);d=p[8:]
        prev=rep-1 if rep>0 else 65534
        if cs(struct.pack('<4H',cmd,0,sid,prev)+d)!=c: print('BAD CHECKSUM',cmd,file=sys.stderr)
        if cmd==1000:
            s.ok=key==0; s.r(2000 if s.ok else 2005,rep)
        elif cmd==1102:
            s.ok=d[:4]==make_commkey(key,s.id); s.r(2000 if s.ok else 2005,rep)
        elif not s.ok: s.r(2005,rep)
        elif cmd==11: s.r(2000,rep,b'~SerialNumber='+sn.encode()+b'\0')
        elif cmd==50:
            f=[0]*20;f[4]=len(IDS);f[8]=len(rows);s.r(2000,rep,struct.pack('<20i',*f))
        elif cmd==1503:
            t=struct.unpack('<bhii',d)[1];s.buf=users() if t==9 else att()
            if len(s.buf)<1000: s.r(1501,rep,s.buf)
            else: s.r(2000,rep,b'\0'+struct.pack('<II',len(s.buf),0))
        elif cmd==1504:
            a,n=struct.unpack('<ii',d);x=s.buf[a:a+n]
            s.r(1500,rep,struct.pack('<II',n,1024))
            for i in range(0,len(x),1024) if proto=='udp' else [0]: s.r(1501,rep,x[i:i+1024] if proto=='udp' else x)
            s.r(2000,rep)
        else: s.r(2000,rep)
if proto=='udp':
    k=socket.socket(socket.AF_INET,socket.SOCK_DGRAM);k.bind((ip,4370));ss={}
    while 1:
        p,a=k.recvfrom(65535)
        if a not in ss: ss[a]=Sess(lambda b,a=a:k.sendto(b,a))
        ss[a].on(p)
else:
    k=socket.socket();k.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1);k.bind((ip,4370));k.listen(8)
    def h(c):
        s=Sess(lambda b:c.sendall(b'PP\x82\x7d'+struct.pack('<I',len(b))+b));f=c.makefile('rb')
        try:
            while 1:
                t=f.read(8)
                if len(t)<8:return
                s.on(f.read(struct.unpack('<I',t[4:])[0]))
        except OSError:pass
    while 1: threading.Thread(target=h,args=(k.accept()[0],),daemon=True).start()
