"""List scenery boxes that would land on the road if drawn as straight boxes."""
import json,numpy as np
import os;R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'
for t in('monza','spa','suzuka','monaco'):
    d=json.load(open(R+f'data/tracks/{t}.json'));r=json.load(open(R+f'docs/research/{t}.json'));p=np.array(d['points']);n=len(p);ds=d['length_m']/n
    T=np.roll(p[:,:2],-1,0)-np.roll(p[:,:2],1,0);T/=np.linalg.norm(T,axis=1)[:,None];N=np.c_[-T[:,1],T[:,0]];bad=[]
    for o in r['scenery']:
        if o['s'] is None or o['side'] in('over','both') or not o.get('offset_m'):continue
        z=o['size_m'];l,w=(z[0],z[1]) if isinstance(z,list) else (z.get('l',z.get('length')),z.get('w',z.get('depth')))
        i=int(o['s']/ds)%n;sg=1 if o['side']=='left' else -1;hw=p[i,4 if sg>0 else 3];off=o['offset_m']+(hw+w/2 if 'edge' in r['offset_m_measured_from'] else 0)
        c=p[i,:2]+sg*off*N[i];q=p[:,:2]-c;u=np.abs(q@T[i])-l/2;v=np.abs(q@N[i])-w/2;g=np.hypot(np.maximum(u,0),np.maximum(v,0))-np.maximum(p[:,3],p[:,4]);k=g.argmin()
        if g[k]<0:bad.append((o['id'],o['s'],round(float(g[k]),1),'road at s',round(k*ds),'len',l))
    print(t,len(bad));[print('  ',b) for b in bad]
