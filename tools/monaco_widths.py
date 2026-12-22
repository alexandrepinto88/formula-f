"""Apply the estimated Monaco widths, place by place, to data/tracks/monaco.json. Usage: monaco_widths.py track.json research.json"""
import json,sys,numpy as np
from scipy.ndimage import gaussian_filter1d as gf
d=json.load(open(sys.argv[1]));r=json.load(open(sys.argv[2]));p=np.array(d['points']);n=len(p);ds=d['length_m']/n;s=np.arange(n)*ds;w=np.full(n,r['width']['overall']['typical_m'],float)
for q in r['width']['places']:
    a,b=q['from'],q['to'];w[((s>=a)&(s<=b)) if a<=b else ((s>=a)|(s<=b))]=q['width_m']
w=gf(w,3,mode='wrap');p[:,3]=p[:,4]=w/2;lim=w/2-1.0;print('racing line clipped at',int((np.abs(p[:,5])>lim+.05).sum()),'of',n,'points, up to',round(float((np.abs(p[:,5])-lim).max()),2),'m')
p[:,5]=np.clip(p[:,5],-lim,lim);d['points']=[[round(float(v),2) for v in q] for q in p];d['sources']['widths']='estimate, place by place, 8 to 12 m; no published figure found (docs/research/monaco.json)'
json.dump(d,open(sys.argv[1],'w'),separators=(',',':'));print('width',w.min().round(1),w.max().round(1))
