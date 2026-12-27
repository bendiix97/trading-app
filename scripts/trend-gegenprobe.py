# Alle Trades der Trendfolge aus dem getrennten Python-Programm: Einstieg, Not-Stop, jede 10-Tage-Marke, Ausstieg. Quelle: Stundenkerzen im Archiv public/kerzen. Schreibt tests/trendTrades.json.
import json,os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/';D=86400;out={}
N=json.load(open(R+'public/kerzen/index.json'))
for c in('btc','eth','sol'):
    day={}
    for i in range(N[c]):
        j=json.load(open(f'{R}public/kerzen/{c}-{i}.json'));k=10**j['digits'];b=j['start']
        for q in range(0,len(j['d']),4):
            o=b+j['d'][q];z=o+j['d'][q+1];h=max(o,z)+j['d'][q+2];l=min(o,z)-j['d'][q+3];t=j['t']+q//4*3600;day.setdefault(t//D*D,{})[t]=(o/k,h/k,l/k,z/k);b=z
    B=[]
    for t in sorted(day):
        x=[day[t][u] for u in sorted(day[t])]
        if len(x)>=23:B.append((t,x[0][0],max(y[1] for y in x),min(y[2] for y in x),x[-1][3]))
    C=[b[4] for b in B];e=sum(C[:200])/200;a=None;pos=None;T=[]
    E={199:e};A={}
    for i in range(200,len(B)):e+=(C[i]-e)*2/201;E[i]=e
    tr=[0]+[max(B[i][2],C[i-1])-min(B[i][3],C[i-1]) for i in range(1,len(B))]
    a=sum(tr[1:21])/20;A[20]=a
    for i in range(21,len(B)):a+=(tr[i]-a)/20;A[i]=a
    for i in range(200,len(B)):
        t,o,h,l,z=B[i]
        if pos:
            s=pos['s'];m=min(b[3] for b in B[i-10:i]) if s>0 else max(b[2] for b in B[i-10:i]);pos['m'].append(m);end=None
            if (l<=pos['stop']) if s>0 else (h>=pos['stop']):end=('stop',min(o,pos['stop']) if s>0 else max(o,pos['stop']))
            elif (z<m) if s>0 else (z>m):end=('trail',z)
            if end:T.append(['long' if s>0 else 'short',pos['t'],pos['en'],round(pos['stop'],6),t,end[0],round(end[1],6),pos['m']]);pos=None
        if not pos:
            hi=max(b[2] for b in B[i-20:i]);lo=min(b[3] for b in B[i-20:i]);s=1 if z>hi and z>E[i] else -1 if z<lo and z<E[i] else 0
            if s:pos=dict(s=s,t=t,en=z,stop=z-s*2*A[i],m=[])
    out[c]=T;print(c,len(T),B[-1][0])
json.dump(out,open(R+'tests/trendTrades.json','w'),separators=(',',':'))
