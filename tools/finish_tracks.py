import json,numpy as np
from scipy.ndimage import gaussian_filter1d as gf
import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
NOTE={}
def smooth_patch(z,a,b,ds):
    i,j=int(a/ds),int(b/ds);z=z.copy();n=len(z);t=np.linspace(0,1,j-i+1);z0,z1=z[i],z[j];m0=(z[i]-z[i-4])/4*(j-i);m1=(z[j+4]-z[j])/4*(j-i)
    h=(2*t**3-3*t**2+1)*z0+(t**3-2*t**2+t)*m0+(-2*t**3+3*t**2)*z1+(t**3-t**2)*m1;z[i:j+1]=h;return z
fig,ax=plt.subplots(2,5,figsize=(26,9),gridspec_kw={'height_ratios':[3,1]})
for k,t in enumerate(('interlagos','monza','spa','suzuka','monaco')):
    d=json.load(open(f'../tracks/{t}.json'));p=np.array(d['points']);L=d['length_m'];n=len(p);ds=L/n;s=np.arange(n)*ds;notes=[]
    if t=='suzuka':
        P=p[:,:2];dd=np.linalg.norm(P[:,None]-P[None],axis=2);ii=np.arange(n);far=np.abs((ii[:,None]-ii[None]+n//2)%n-n//2)>60;dd[~far]=1e9;a,b=np.unravel_index(dd.argmin(),dd.shape);a,b=sorted((a,b))
        up=s[b];p[:,2]=smooth_patch(p[:,2],up-45,up+45,ds);low=s[a]
        if np.abs(np.gradient(p[:,2])[a-10:a+10]/ds*100).max()>9:p[:,2]=smooth_patch(p[:,2],low-45,low+45,ds)
        d['crossover']=dict(lower_s=round(float(low)),upper_s=round(float(up)),lower_z=round(float(p[a,2]),1),upper_z=round(float(p[b,2]),1),clearance_m=round(float(p[b,2]-p[a,2]),1));print('cruzamento',d['crossover']);notes.append('Telemetry height glitches at the crossover; patched with a smooth curve over 90 m.')
    if t!='interlagos':
        T=np.roll(p[:,:2],-1,0)-np.roll(p[:,:2],1,0);T/=np.linalg.norm(T,axis=1)[:,None];N=np.c_[-T[:,1],T[:,0]]
        l=p[:,5];ex=np.maximum(l-(p[:,4]-1),0)-np.maximum(-l-(p[:,3]-1),0)
        if t=='monaco':ex[(s>1540)&(s<1800)]=0;notes.append('In the tunnel (about s 1550-1790) satellite positioning is lost: centre line kept from the map source, racing line set to the middle.')
        ex=gf(ex,3,mode='wrap');p[:,:2]+=N*ex[:,None];p[:,5]=l-ex
        if t=='monaco':w=np.clip(np.minimum((s-1520)/40,(1820-s)/40),0,1);p[:,5]*=1-w
        notes.append(f'Centre line nudged by up to {abs(ex).max():.1f} m where the real racing line fell outside the mapped edges.')
    lim=np.where(p[:,5]>0,p[:,4],p[:,3])-1.0;cl=np.abs(p[:,5])>lim;p[:,5]=np.sign(p[:,5])*np.minimum(np.abs(p[:,5]),lim)
    q=p[:,:2];T=np.roll(q,-1,0)-q;h=np.unwrap(np.arctan2(T[:,1],T[:,0]))
    for c in d['turns']:
        i=int(c['s']/ds);dl=sum(np.angle(np.exp(1j*(h[(i+j+1)%n]-h[(i+j)%n]))) for j in range(-5,5));c['dir']='left' if dl>0 else 'right';c['turn_deg_in_50m']=round(float(np.degrees(abs(dl))))
    g=(np.roll(p[:,2],-1)-np.roll(p[:,2],1))/(2*ds)*100;L2=np.linalg.norm(T,axis=1).sum()
    d.update(points=[[round(float(v),2) for v in r] for r in p],step_m=round(float(L2/n),4),length_m=round(float(L2),1),relief_m=round(float(np.ptp(p[:,2])),1),notes=notes,
      sources=dict(centre_line='bacinger/f1-circuits mc-1929 (MIT)' if t=='monaco' else 'TUMFTM/racetrack-database (LGPL-3.0)',widths='estimate: 5 m each side, refine with research/monaco.json' if t=='monaco' else 'TUMFTM/racetrack-database (LGPL-3.0)',elevation_and_racing_line='TracingInsights/2025 (Apache-2.0), median of the best qualifying laps of 20 drivers, 2025',turn_numbers='TracingInsights/2025 corners.json'))
    json.dump(d,open(f'../tracks/{t}.json','w'),separators=(',',':'))
    print(t,round(L2),'m relevo',d['relief_m'],'rampa',round(g.max(),1),round(g.min(),1),'curvas',' '.join(f"{c['n']}{c['dir'][0]}" for c in d['turns']))
    a=ax[0,k];sc=a.scatter(p[:,0],p[:,1],c=p[:,2],s=6,cmap='viridis');a.plot(*(q+np.c_[-T[:,1],T[:,0]]/np.linalg.norm(T,axis=1)[:,None]*p[:,5:6]).T,'r-',lw=.6);a.set_aspect('equal');a.set_title(f"{t} {L2:.0f} m, relevo {d['relief_m']} m");a.plot(*p[0,:2],'k^',ms=9)
    for c in d['turns']:i=int(c['s']/ds);a.annotate(c['n'],p[i,:2],fontsize=9,xytext=(5,5),textcoords='offset points')
    ax[1,k].plot(s,p[:,2]);ax[1,k].grid(alpha=.3)
plt.tight_layout();plt.savefig('../tracks.png',dpi=55)
