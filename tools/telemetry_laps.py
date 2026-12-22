import json,glob,numpy as np
from scipy.interpolate import CubicSpline,UnivariateSpline
from scipy.spatial import cKDTree
T=['interlagos','monza','spa','suzuka','monaco'];REAL=dict(interlagos=4309,monza=5793,spa=7004,suzuka=5807,monaco=3337)
def laps(t):
    out=[]
    for f in sorted(glob.glob(f'{t}/???_*.json')):
        d=json.load(open(f));q=d['tel'];a=np.array([[float(v) if isinstance(v,(int,float)) else np.nan for v in q[k]] for k in('time','x','y','z','speed','distance')]).T
        a=a[~np.isnan(a).any(1)];a[:,1:4]/=10
        k=np.r_[True,np.linalg.norm(np.diff(a[:,1:3],axis=0),axis=1)>.3];a=a[k]
        if len(a)>150:out.append((f,d['t'],a))
    return sorted(out,key=lambda r:r[1])
if __name__=='__main__':
    for t in T:
        L=laps(t);f,tt,a=L[0];p=a[:,1:3];s=np.r_[0,np.linalg.norm(np.diff(p,axis=0),axis=1).cumsum()]
        gap=np.linalg.norm(p[-1]-p[0])
        # elevation agreement between drivers: compare z at the same place
        zs=[]
        tr=cKDTree(p)
        for _,_,b in L[1:30]:
            d,i=tr.query(b[:,1:3]);dz=b[:,3]-a[i,3];zs.append(np.median(dz[d<6]))
        print(t,'voltas',len(L),'melhor',f.split('/')[1],round(tt,3),'comprimento',round(s[-1]+gap),'real',REAL[t],'fecha com',round(gap,1),'m | relevo',round(np.ptp(a[:,3]),1),'m | desvio de z entre pilotos',np.round(np.percentile(zs,[5,50,95]),2),'| passo medio',round(np.diff(s).mean(),1),'m')
