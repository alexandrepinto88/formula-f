import numpy as np
rng=np.random.default_rng(3);N=20000
f=lambda t:f'{int(t//60)}:{t%60:04.1f}'
def sim(best,worst,ply,psd=.7,loss=.35,err=.10,laps=3,drv=21,n=N):
    """rivals spread from best to worst pace; every lap has small noise and a chance of a mistake. Player starts last."""
    pace=np.linspace(best,worst,drv)
    lap=pace[None,:,None]+rng.normal(0,.45,(n,drv,laps))+(rng.random((n,drv,laps))<err)*rng.uniform(1.2,3.5,(n,drv,laps))
    # fastest rivals tend to start in front, but not always
    order=np.argsort(np.argsort(pace[None,:]+rng.normal(0,1.2,(n,drv)),1),1)
    grid=order*.14                                    # 8 m between cars
    R=(lap.sum(2)+grid)
    P=(ply+rng.normal(0,psd,(n,laps))).sum(1)+drv*.14
    passed=(R>P[:,None]).sum(1);P=P+passed*loss       # each pass costs a little time
    pos=1+(R<P[:,None]).sum(1);return [(pos==1).mean(),(pos<=3).mean(),np.median(pos)]
print('piloto com ritmo medio de corrida | vitoria % | podio % | posicao mediana')
for name,b,w in(('1:13 a 1:15',73,75),('1:15 a 1:19',75,79),('1:16 a 1:21',76,81),('1:17 a 1:22',77,82),('1:18 a 1:24',78,84)):
    print(name,' | '.join(f"{f(p)} -> {a[0]*100:.0f}% / {a[1]*100:.0f}% / P{a[2]:.0f}" for p in(71.5,72.5,73.5,75,77) for a in[sim(b,w,p)]))
print('sensibilidade do 1:16-1:21 ao custo de ultrapassar (ritmo 1:12,5):',[(l,[round(x*100) if x<=1 else x for x in sim(76,81,72.5,loss=l)[:2]]) for l in(.2,.35,.5,.7)])
print('medio 1:24-1:32',[(f(p),[round(x*100) for x in sim(84,92,p)[:2]]) for p in(76,80,84)])
