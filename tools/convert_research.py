"""Convert the research files from telemetry lap distance to the distance scale of data/tracks, turn by turn."""
import json,os,sys,numpy as np
HERE=os.path.dirname(os.path.abspath(__file__));SRC,TEL,TRK,OUT=sys.argv[1:5]
KEYS={'s','from','to','from_s','to_s','entry_s','exit_s','speed_limit_start_s','speed_limit_end_s','start_line_s','s_to','start_s','end_s'}
OFF=dict(monza='track edge to the nearest face of the object',spa='track edge to the nearest face of the object',suzuka='track centre line to the centre of the object',monaco='track centre line to the centre of the object')
def corners(t):
    c=json.load(open(f'{TEL}/{t}/corners.json'))
    if isinstance(c,dict):n,d=c.get('CornerNumber',c.get('Number')),c.get('Distance')
    else:n=[x.get('CornerNumber',x.get('Number')) for x in c];d=[x['Distance'] for x in c]
    return {str(int(float(a))):float(b) for a,b in zip(n,d)}
for t in ('monza','spa','suzuka','monaco'):
    f=f'{SRC}/{t}.json'
    if not os.path.exists(f):print(t,'missing');continue
    d=json.load(open(f));tr=json.load(open(f'{TRK}/{t}.json'));L=tr['length_m'];c=corners(t)
    m=[(c[str(k['n'])],k['s']) for k in tr['turns'] if str(k['n']) in c];a=[x for x,_ in m];b=[y for _,y in m]
    end=max(a[-1]+(L-b[-1]),max((x.get('to',0) or 0) for x in d['edges']))
    xs=[0]+a+[end];ys=[0]+b+[L];mx=max(abs(x-y) for x,y in zip(a,b))
    def cv(o):
        if isinstance(o,dict):return {k:(round(float(np.interp(v,xs,ys))) if k in KEYS|{'start_range','end_range'} and isinstance(v,(int,float)) and not isinstance(v,bool) else [round(float(np.interp(x,xs,ys))) for x in v] if k in ('start_range','end_range','range','range_m') and isinstance(v,list) else cv(v)) for k,v in o.items()}
        return [cv(x) for x in o] if isinstance(o,list) else o
    e=cv(d);T={str(k['n']):k for k in tr['turns']}
    for k in e['turns']:k['s']=T[str(k['n'])]['s'];k['dir']=T[str(k['n'])]['dir']
    e['offset_m_measured_from']=OFF[t]
    e['distance_scale']=f'Converted to the scale of data/tracks/{t}.json, lap {L} m. Sources marked "estimate" were not confirmed on any page.'
    if isinstance(e.get('track'),dict) and isinstance(e['track'].get('conventions'),dict):e['track']['conventions'].pop('scale_warning',None);e['track']['conventions']['s']='Lap distance in metres on the scale of the track file.'
    e=json.loads(json.dumps(e,ensure_ascii=False).replace(os.path.join(os.path.dirname(os.path.abspath(SRC)),''),''))
    if t=='spa':e['gaps']=[g for g in e['gaps'] if not g.startswith(('A range whose','The local tracks/spa'))]
    if t=='monza':e['conflicts']=[c for c in e['conflicts'] if c.get('topic')!='distance scale']
    json.dump(e,open(f'{OUT}/{t}.json','w'),ensure_ascii=False,indent=1);print(t,'max shift at turns',round(mx,1),'turns',len(e['turns']),'edges',len(e.get('edges',[])),'scenery',len(e.get('scenery',[])))
