import subprocess,json,os,sys
from concurrent.futures import ThreadPoolExecutor
G={'monaco':'Monaco Grand Prix','suzuka':'Japanese Grand Prix','spa':'Belgian Grand Prix','monza':'Italian Grand Prix','interlagos':'São Paulo Grand Prix'}
def show(p):
    r=subprocess.run(['git','show','HEAD:'+p],capture_output=True)
    return json.loads(r.stdout) if r.returncode==0 else None
for t,g in G.items():
    os.makedirs('../'+t,exist_ok=True)
    c=show(f'{g}/Qualifying/corners.json');json.dump(c,open(f'../{t}/corners.json','w'))
    print(t,[(n,round(d)) for n,d in zip(c['CornerNumber'],c['Distance'])],c.get('Rotation'))
    ds=subprocess.run(['git','ls-tree','--name-only',f'HEAD:{g}/Qualifying'],capture_output=True,text=True).stdout.split('\n')
    ds=[d for d in ds if len(d)==3];jobs=[]
    def lt(d):return d,show(f'{g}/Qualifying/{d}/laptimes.json')
    with ThreadPoolExecutor(4) as ex:
        for d,l in ex.map(lt,ds):
            if not l:continue
            v=sorted((x,n) for x,n in zip(l['time'],l['lap']) if isinstance(x,(int,float)))
            if not v:continue
            for x,n in v[:3]:
                if x<v[0][0]*1.04:jobs.append((d,n,x))
    def tl(j):
        d,n,x=j;return j,show(f'{g}/Qualifying/{d}/{int(n)}_tel.json')
    k=0
    with ThreadPoolExecutor(4) as ex:
        for (d,n,x),q in ex.map(tl,jobs):
            if q:json.dump({'t':x,'tel':q.get('tel',q)},open(f'../{t}/{d}_{int(n)}.json','w'));k+=1
    print('  voltas',k)
