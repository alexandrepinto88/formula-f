import numpy as np,json,scipy.sparse as sp
from scipy.optimize import lsq_linear
def load(n):
    if n=='Monaco':
        c=np.array(json.load(open('mc-1929.json'))['features'][0]['geometry']['coordinates'])[:,:2]
        la=np.radians(c[:,1].mean());p=np.c_[(c[:,0]-c[0,0])*111320*np.cos(la),(c[:,1]-c[0,1])*110574]
        if np.allclose(p[0],p[-1]):p=p[:-1]
        return p,np.full((len(p),2),5.0)
    a=np.loadtxt(n+'.csv',delimiter=',');return a[:,:2],a[:,2:]
from scipy.interpolate import CubicSpline
def res(p,w,ds=5.):
    q=np.vstack([p,p[:1]]);W=np.vstack([w,w[:1]]);s=np.r_[0,np.linalg.norm(np.diff(q,axis=0),axis=1).cumsum()]
    n=int(s[-1]/ds);u=np.linspace(0,s[-1],n,endpoint=False);return CubicSpline(s,q,bc_type='periodic')(u),np.c_[np.interp(u,s,W[:,0]),np.interp(u,s,W[:,1])]
def geo(p):
    a=np.roll(p,1,0);b=np.roll(p,-1,0);d1=p-a;d2=b-p;l1=np.linalg.norm(d1,axis=1);l2=np.linalg.norm(d2,axis=1)
    k=2*(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0])/(l1*l2*np.linalg.norm(b-a,axis=1));return k,l2
def smooth(k,r):return np.convolve(np.r_[k[-r:],k,k[:r]],np.ones(2*r+1)/(2*r+1),'valid')
def lap(p,g):
    k,l=geo(p);k=np.maximum(np.abs(smooth(k,2)),1e-4)
    den=k-g*.0045;v=np.where(den>0,np.sqrt(g*20/np.maximum(den,1e-9)),88.);v=np.minimum(v,88.);n=len(v)
    for i in range(2*n,0,-1):
        a=(i-1)%n;b=i%n;v[a]=min(v[a],np.sqrt(v[b]**2+2*g*(24+.003*v[b]**2)*l[a]))
    for i in range(2*n):
        a=i%n;b=(i+1)%n;ac=min(13,700/max(v[a],1))-.00103*v[a]**2;v[b]=min(v[b],np.sqrt(max(1,v[a]**2+2*ac*l[a])))
    return (l/((v+np.roll(v,-1))/2)).sum(),v
def mincurv(p,w,m=1.35,it=6):
    n=len(p);q=p.copy();off=np.zeros(n);t=np.roll(p,-1,0)-np.roll(p,1,0);t/=np.linalg.norm(t,axis=1)[:,None];N=np.c_[-t[:,1],t[:,0]] # left normal
    I=sp.identity(n,format='csr');P=sp.csr_matrix((np.ones(n),(np.arange(n),(np.arange(n)+1)%n)),(n,n));D=P+P.T-2*I
    A=sp.vstack([D@sp.diags(N[:,0]),D@sp.diags(N[:,1]),.004*I]).tocsr();b=np.r_[-(D@p[:,0]),-(D@p[:,1]),np.zeros(n)]
    lo=-np.maximum(w[:,0]-m,.05);hi=np.maximum(w[:,1]-m,.05)
    r=lsq_linear(A,b,(lo,hi),max_iter=200,tol=1e-9);return p+N*r.x[:,None]
f=lambda t:f'{int(t//60)}:{t%60:05.2f}'
for n in('SaoPaulo','Monaco','Spa','Monza','Suzuka','Silverstone'):
    p,w=res(*load(n));L=np.linalg.norm(np.roll(p,-1,0)-p,axis=1).sum();q=mincurv(p,w)
    kk,_=geo(p);sz=p.max(0)-p.min(0)
    o=[f(lap(p,.78)[0])]+[f(lap(q,g)[0]) for g in(.6,.78,.9,1.)]
    print(n,round(L),'m caixa',sz.round(),'largura media',round(w.sum(1).mean(),1),'raio min',round(1/np.abs(smooth(kk,1)).max(),1),'| centro .78',o[0],'| tracado ideal .60/.78/.90/1.0',o[1:])
