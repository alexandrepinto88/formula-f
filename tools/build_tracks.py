import json,os,numpy as np,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from telemetry_laps import laps,REAL
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d as gf
SRC=dict(interlagos='SaoPaulo',monza='Monza',spa='Spa',suzuka='Suzuka')
STEP=5.
def closed(p):return np.vstack([p,p[:1]])
def resample(p,w,step=STEP):
    q=closed(p);W=closed(w);s=np.r_[0,np.linalg.norm(np.diff(q,axis=0),axis=1).cumsum()];n=int(round(s[-1]/step));u=np.linspace(0,s[-1],n,endpoint=False)
    return CubicSpline(s,q,bc_type='periodic')(u),np.c_[np.interp(u,s,W[:,0]),np.interp(u,s,W[:,1])],s[-1]
def base(t):
    if t=='monaco':
        c=np.array(json.load(open('../mc-1929.json'))['features'][0]['geometry']['coordinates'])[:,:2];la=np.radians(c[:,1].mean())
        p=np.c_[(c[:,0]-c[0,0])*111320*np.cos(la),(c[:,1]-c[0,1])*110574]
        if np.linalg.norm(p[0]-p[-1])<1:p=p[:-1]
        return p,np.full((len(p),2),5.)
    a=np.loadtxt(f'../{SRC[t]}.csv',delimiter=',');return a[:,:2],a[:,2:]
def project(P,q,f,win=.05):
    """nearest point of closed polyline P for each q, searching near lap fraction f"""
    n=len(P);T=np.roll(P,-1,0)-P;L=np.linalg.norm(T,axis=1);s0=np.r_[0,L.cumsum()];out=np.zeros((len(q),2))
    w=int(win*n)
    for i,(x,fr) in enumerate(zip(q,f)):
        k=(int(fr*n)+np.arange(-w,w+1))%n;a=P[k];d=T[k];u=np.clip(((x-a)*d).sum(1)/(L[k]**2),0,1);r=x-a-u[:,None]*d;m=np.argmin((r**2).sum(1));j=k[m]
        cr=T[j,0]*(x-P[j])[1]-T[j,1]*(x-P[j])[0];out[i]=[s0[j]+u[m]*L[j],np.sign(cr)*np.linalg.norm(r[m])]
    return out
def fit(A,B): # rigid + scale: A -> B
    ma,mb=A.mean(0),B.mean(0);a,b=A-ma,B-mb;U,S,Vt=np.linalg.svd(b.T@a);D=np.diag([1,np.sign(np.linalg.det(U@Vt))]);R=U@D@Vt;sc=np.trace(np.diag(S)@D)/(a**2).sum();return sc,R,mb-sc*R@ma
os.makedirs('../tracks',exist_ok=True)
for t in(sys.argv[1:] or['interlagos','monza','spa','suzuka','monaco']):
    P,W=base(t);P,W,Lc=resample(P,W);n=len(P);Ls=laps(t)
    best=Ls[0][2];q=best[:,1:3];sq=np.r_[0,np.linalg.norm(np.diff(q,axis=0),axis=1).cumsum()];f=sq/(sq[-1]+np.linalg.norm(q[0]-q[-1]))
    # find start offset and direction by trying shifts, then refine
    bestfit=None
    for rev in(0,1):
        PP=P[::-1] if rev else P
        for sh in range(0,n,max(1,n//120)):
            idx=(sh+f*n).astype(int)%n;sc,R,tr=fit(q,PP[idx]);e=np.sqrt((((sc*(R@q.T).T+tr)-PP[idx])**2).sum(1).mean())
            if bestfit is None or e<bestfit[0]:bestfit=(e,rev,sh,sc,R,tr)
    e,rev,sh,sc,R,tr=bestfit
    if rev:P=P[::-1].copy();W=W[::-1,::-1].copy()
    for it in range(25):
        z=sc*(R@q.T).T+tr;pr=project(P,z,(sh/n+f)%1,.08);s=pr[:,0];i=(s/Lc*n).astype(int)%n;u=(s/Lc*n)%1;foot=P[i]*(1-u[:,None])+P[(i+1)%n]*u[:,None]
        off=np.abs(pr[:,1]);k=off<np.percentile(off,90);sc,R,tr=fit(q[k],foot[k])
    s_start=project(P,(sc*(R@q[:1].T).T+tr),np.array([(sh/n)%1]),.08)[0,0]
    # start the lap at the timing line
    roll=int(round(s_start/Lc*n))%n;P=np.roll(P,-roll,0);W=np.roll(W,-roll,0)
    S=[];D=[];Z=[];lap=[]
    for j,(fn,tt,a) in enumerate(Ls):
        qq=a[:,1:3];ss=np.r_[0,np.linalg.norm(np.diff(qq,axis=0),axis=1).cumsum()];ff=ss/(ss[-1]+np.linalg.norm(qq[0]-qq[-1]))
        pr=project(P,sc*(R@qq.T).T+tr,ff,.04);S.append(pr[:,0]);D.append(pr[:,1]);Z.append(a[:,3]*1.0);lap.append(np.full(len(pr),j))
    S=np.concatenate(S);D=np.concatenate(D);Z=np.concatenate(Z);lap=np.concatenate(lap);ok=np.abs(D)<14
    u=np.arange(n)*Lc/n;z=np.zeros(n);line=np.zeros(n);iqr=np.zeros(n)
    for i in range(n):
        d=np.abs((S-u[i]+Lc/2)%Lc-Lc/2);k=ok&(d<9);kk=k if k.sum()>8 else ok&(d<22);w=np.exp(-(d[kk]/5)**2);z[i]=(Z[kk]*w).sum()/w.sum()
        m=ok&(d<7)&(lap<30);line[i]=np.median(D[m]) if m.sum()>4 else np.nan;iqr[i]=np.subtract(*np.percentile(D[m],[90,10])) if m.sum()>4 else np.nan
    z=gf(z,2.,mode='wrap');b=np.isnan(line);line[b]=np.interp(u[b],u[~b],line[~b]);line=gf(line,2.5,mode='wrap')
    z-=z.min();gr=np.gradient(np.r_[z[-1],z,z[0]],Lc/n)[1:-1]*100
    c=json.load(open(f'{t}/corners.json'));C=sc*(R@(np.c_[c['X'],c['Y']]/10).T).T+tr;cd=np.array(c['Distance']);cp=project(P,C,(cd/cd.max()*cd.max()/REAL[t])%1,.05)
    tg=np.roll(P,-3,0)-np.roll(P,3,0);an=np.unwrap(np.arctan2(tg[:,1],tg[:,0]))
    dr=[]
    for x in cp[:,0]:
        i=int(x/Lc*n);dl=(np.angle(np.exp(1j*(an[(i+8)%n]-an[(i-8)%n]))));dr.append('left' if dl>0 else 'right')
    out=np.abs(D[ok])
    json.dump(dict(id=t,length_m=round(Lc,1),step_m=round(Lc/n,4),pole_s=Ls[0][1],points=[[round(float(v),2) for v in r] for r in np.c_[P-P[0],z,W,line]],
        columns=['x_east_m','y_north_m','z_up_m','width_right_m','width_left_m','racing_line_offset_left_m'],turns=[dict(n=int(k),s=round(float(x)),dir=q_) for k,x,q_ in zip(c['CornerNumber'],cp[:,0],dr)]),open(f'../tracks/{t}.json','w'),separators=(',',':'))
    print(f"{t:10s} n={n} comp={Lc:.0f} (real {REAL[t]}) escala={sc:.4f} erro mediano={np.median(out):.1f} p95={np.percentile(out,95):.1f} m | relevo={np.ptp(z):.1f} rampa max +{gr.max():.1f}% {gr.min():.1f}% | largada z={z[0]:.1f} | fora da pista na mediana: {np.mean((line>W[:,1])|(-line>W[:,0]))*100:.0f}% | espalhamento {np.nanmedian(iqr):.1f} m")
    print('   curvas',[(int(k),round(float(x)),d[0]) for k,x,d in zip(c['CornerNumber'],cp[:,0],dr)])
