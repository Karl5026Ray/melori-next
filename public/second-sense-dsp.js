// Second Sense: audio measurements. Runs in a Web Worker and, as a fallback, in the page.
function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
for(let s=2;s<=n;s<<=1){const h=s>>1,wr=Math.cos(2*Math.PI/s),wi=-Math.sin(2*Math.PI/s);for(let i=0;i<n;i+=s){let cr=1,ci=0;for(let k=i;k<i+h;k++){const q=k+h,a=re[q]*cr-im[q]*ci,b=re[q]*ci+im[q]*cr;re[q]=re[k]-a;im[q]=im[k]-b;re[k]+=a;im[k]+=b;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t}}}}
function spec(x,at,n,win,re,im,out){for(let i=0;i<n;i++){re[i]=(x[at+i]||0)*win[i];im[i]=0}fft(re,im);for(let i=0;i<n/2;i++)out[i]=Math.hypot(re[i],im[i])}
const hann=n=>Float64Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/n));
const lv10=(e,t)=>{let s=0;for(let i=t*10;i<t*10+10;i++)s+=e[i]||0;return Math.sqrt(s)};
const LU=e=>e>0?-0.691+10*Math.log10(e):-120,mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
const pct=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s.length?s[Math.min(s.length-1,Math.floor(p*s.length))]:0};
const cl=(x,a,b)=>Math.max(0,Math.min(1,(x-a)/(b-a)));
/* song sections: compare harmony, tone and level second by second, cut where they change, group the parts that match */
function sections(CS,BS,lv,bpm){const n=lv.length;if(n<30)return[];
const raw=lv.map((l,t)=>{const s=CS[t].reduce((a,b)=>a+b,0)||1;return[...Array.from(CS[t],v=>v/s),...Array.from(BS[t],v=>Math.max(-60,10*Math.log10(v+1e-9))),l]});
const D=raw[0].length,F=raw.map(()=>new Float64Array(D));
for(let d=0;d<D;d++){const c=raw.map(v=>v[d]),m=mean(c),sd=Math.sqrt(mean(c.map(v=>(v-m)**2))),k=(d<12?.5:d<18?1:1.3)/Math.max(sd,d<12?.04:d<18?1.5:1);c.forEach((v,t)=>F[t][d]=Math.max(-3,Math.min(3,(v-m)*k)))}
const avg=(a,b)=>{const o=new Float64Array(D);for(let t=a;t<b;t++)for(let d=0;d<D;d++)o[d]+=F[t][d]/(b-a);return o},dist=(a,b)=>Math.sqrt(a.reduce((s,v,i)=>s+(v-b[i])**2,0));
const nov=lv.map((_,t)=>t<4||t>n-4?0:dist(avg(Math.max(0,t-8),t),avg(t,Math.min(n,t+8)))),th=Math.max(1.1,mean(nov)*1.05);
let cut=[0];nov.map((v,t)=>[v,t]).filter(([v,t])=>v>th&&nov.slice(Math.max(0,t-5),t+6).every(x=>x<=v)).forEach(([,t])=>{if(t-cut[cut.length-1]>=6&&n-t>=4)cut.push(t)});cut.push(n);
const least=Math.max(8,Math.min(14,960/bpm))-1;for(;;){let b=-1,d=least;for(let i=1;i<cut.length-2;i++)if(cut[i+1]-cut[i]<d){d=cut[i+1]-cut[i];b=i}if(b<0)break;cut.splice(nov[cut[b]]<nov[cut[b+1]]?b:b+1,1)}
let S=cut.slice(0,-1).map((a,i)=>({a,b:cut[i+1]}));
let G=S.map((x,i)=>[i]);const M=S.map(x=>avg(x.a+(x.b-x.a>6?1:0),x.b-(x.b-x.a>6?1:0)));
for(;;){let B=1.7,q=null;for(let i=0;i<G.length;i++)for(let j=0;j<i;j++){const v=mean(G[i].flatMap(x=>G[j].map(y=>dist(M[x],M[y]))));if(v<B){B=v;q=[i,j]}}if(!q)break;G[q[1]].push(...G[q[0]]);G.splice(q[0],1)}
G.forEach((g,k)=>g.forEach(i=>S[i].g=k));
S=S.reduce((o,x)=>{const l=o[o.length-1];if(l&&l.g===x.g&&x.b-l.a<=40)l.b=x.b;else o.push({...x});return o},[]);
S.forEach(x=>x.l=+mean(lv.slice(x.a,x.b)).toFixed(1));
const by={};S.forEach(x=>(by[x.g]??=[]).push(x));const rep=Object.values(by).filter(v=>v.length>1).sort((a,b)=>mean(b.map(x=>x.l))-mean(a.map(x=>x.l)));
const C=rep.length?rep[0][0].g:-1,cl0=rep.length?mean(rep[0].map(x=>x.l)):0;let seen=0,br=0;
S.forEach((x,i)=>{const len=x.b-x.a,P=S[i-1],X=S[i+1];
if(x.g===C){x.k='Chorus';seen++}
else if(!i&&len<=30)x.k='Intro';
else if(!X&&len<=40)x.k='Outro';
else if(by[x.g].length===1&&(seen>1||seen&&x.a>n*.5)){if(br&&x.l>cl0-1.5)x.k='Chorus';else x.k=br?'Verse':'Bridge';br=1}
else if(X&&X.g===C&&len<=16&&P&&P.k==='Verse')x.k='Pre-chorus';
else x.k='Verse'});
return S.reduce((o,x)=>{const q=o[o.length-1],d=x.b-x.a;if(q&&q.k===x.k){q.l=+((q.l*(q.b-q.a)+x.l*d)/(x.b-q.a)).toFixed(1);q.b=x.b;q.m=Math.max(q.m,d)}else o.push({...x,m:d});return o},[])}
/* L and R must be 48 kHz */
function analyze(L,R){
const tick=x=>{if(typeof self!=='undefined'&&self.onTick)self.onTick(x)};tick(0);
const sr=48000,N=L.length,hop=4800,nb=Math.floor(N/hop),e=new Float64Array(nb);let peak=0,clips=0;
for(const x of R===L?[L,L]:[L,R]){let a1=0,a2=0,b1=0,b2=0,run=0;
for(let i=0;i<N;i++){const v=x[i],av=v<0?-v:v;if(av>peak)peak=av;if(av>=.999){if(++run===3)clips++}else run=0;
const w=v+1.69065929318241*a1-.73248077421585*a2,y=1.53512485958697*w-2.69169618940638*a1+1.19839281085285*a2;a2=a1;a1=w;
const u=y+1.99004745483398*b1-.99007225036621*b2,z=u-2*b1+b2;b2=b1;b1=u;const k=(i/hop)|0;if(k<nb)e[k]+=z*z/hop}}
const blocks=(w,s)=>{const o=[];for(let i=0;i+w<=nb;i+=s){let t=0;for(let j=0;j<w;j++)t+=e[i+j];o.push(t/w)}return o};
const gate=(b,d)=>{const g=b.filter(v=>LU(v)>-70),t=LU(mean(g))+d;return g.filter(v=>LU(v)>t)};
const lufs=LU(mean(gate(blocks(4,1),-10))),st=gate(blocks(30,1),-20).map(LU),lra=st.length?pct(st,.95)-pct(st,.1):0;
let tp=peak;const T=[1,2,3].map(p=>Array.from({length:24},(_,k)=>{const d=k-11-p/4;return Math.sin(Math.PI*d)/(Math.PI*d)*(.5+.5*Math.cos(Math.PI*d/12.5))}));
for(const x of R===L?[L]:[L,R])for(let i=12;i<N-13;i++)if(Math.abs(x[i])>.7*peak)for(const t of T){let s=0;for(let k=0;k<24;k++)s+=x[i+k-11]*t[k];s=Math.abs(s);if(s>tp)tp=s}
const m=new Float32Array(N>>2);for(let i=0;i<m.length;i++){let s=0;for(let k=i*4;k<i*4+4;k++)s+=L[k]+R[k];m[i]=s/8}
tick(1);
/* onset strength and tempo */
let n=1024,w=hann(n),re=new Float64Array(n),im=new Float64Array(n),c=new Float64Array(n/2),p=new Float64Array(n/2);const on=[];
for(let a=0;a+n<m.length;a+=128){spec(m,a,n,w,re,im,c);let f=0;for(let i=2;i<n/2;i++){c[i]=Math.log1p(20*c[i]);const d=c[i]-p[i];if(d>0)f+=d}on.push(a?f/(n/2):0);[c,p]=[p,c]}
const fr=12000/128,o=on.map((v,i)=>{let s=0,q=0;for(let j=Math.max(0,i-24);j<Math.min(on.length,i+25);j++){s+=on[j];q++}return Math.max(0,v-s/q)});
const ac=l=>{let s=0;for(let i=l;i<o.length;i++)s+=o[i]*o[i-l];return s/(o.length-l||1)},a0=ac(0)||1;let bpm=0,best=-1,pulse=0;
const at=l=>{const f=Math.floor(l),r=l-f;return AC(f)*(1-r)+AC(f+1)*r},memo={},AC=l=>memo[l]??(memo[l]=l<o.length-10?ac(l):0);
for(let b=60;b<=180;b+=.5){const l=fr*60/b,s=(at(l)+.5*at(2*l)+.35*at(4*l))*Math.exp(-.5*(Math.log2(b/105)/.8)**2);if(s>best){best=s;bpm=b;pulse=at(l)/a0}}
const th=mean(o)*2.5;let hits=0;for(let i=2;i<o.length-2;i++)if(o[i]>th&&o[i]>=o[i-1]&&o[i]>o[i+1]&&o[i]>=o[i-2]&&o[i]>o[i+2])hits++;
tick(2);
/* key */
n=4096;w=hann(n);re=new Float64Array(n);im=new Float64Array(n);c=new Float64Array(n/2);const ch=new Float64Array(12),ns=Math.floor(N/sr),CS=Array.from({length:ns},()=>new Float64Array(12)),BS=Array.from({length:ns},()=>new Float64Array(6));
for(let a=0;a+n<m.length;a+=4096){spec(m,a,n,w,re,im,c);const f=new Float64Array(12);let t=0;for(let i=Math.ceil(110*n/12000);i<2000*n/12000;i++)if(c[i]>c[i-1]&&c[i]>=c[i+1]){const q=Math.round(69+12*Math.log2(i*12000/n/440))%12;f[q]+=c[i];t+=c[i]}if(t>1e-3){const g=CS[Math.min(ns-1,Math.floor((a+2048)/12000))];for(let i=0;i<12;i++){ch[i]+=Math.sqrt(f[i]/t);g[i]+=f[i]/t}}}
const KM=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],Km=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
const cor=(P,r)=>{const mp=mean(P),mc=mean([...ch]);let s=0,x=0,y=0;for(let i=0;i<12;i++){const a=P[i]-mp,b=ch[(i+r)%12]-mc;s+=a*b;x+=a*a;y+=b*b}return s/Math.sqrt(x*y||1)};
const NM=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'],ks=[];for(let r=0;r<12;r++){ks.push([cor(KM,r),r,1],[cor(Km,r),r,0])}ks.sort((a,b)=>b[0]-a[0]);
const bM=Math.max(...ks.filter(k=>k[2]).map(k=>k[0])),bm=Math.max(...ks.filter(k=>!k[2]).map(k=>k[0]));
/* brightness */
n=2048;w=hann(n);re=new Float64Array(n);im=new Float64Array(n);c=new Float64Array(n/2);let hi=0,lo=0,al=0;const mono=new Float32Array(n);
for(let a=0;a+n<N;a+=9600){for(let i=0;i<n;i++)mono[i]=(L[a+i]+R[a+i])/2;spec(mono,a-a,n,w,re,im,c);for(let i=1;i<n/2;i++){const v=c[i]*c[i],f=i*sr/n;al+=v;if(f<150)lo+=v;if(f>3000)hi+=v;const g=BS[Math.min(ns-1,Math.floor(a/sr))];g[f<120?0:f<300?1:f<800?2:f<2500?3:f<6000?4:5]+=v}}
const hiDb=10*Math.log10((hi+1e-12)/(al+1e-12)),low=lo/(al||1);
tick(3);
/* curve and ending, 0.1 s steps */
const q=Array.from(e,v=>Math.max(-70,LU(v))),all=pct(q.filter(v=>v>-60),.5);let z=nb-1;while(z>0&&q[z]<-55)z--;const body=Math.min(all,pct(q.slice(Math.max(0,z-120),Math.max(1,z-40)),.5));let y=z;const sm=i=>LU(mean([...e.slice(Math.max(0,i-3),i+1)]));while(y>0&&sm(y)<body-3)y--;
const sec=[];for(let i=0;i<nb;i+=10)sec.push(+Math.max(-60,LU(mean([...e.slice(i,i+10)]))).toFixed(1));
const zs=Math.min(ns-1,Math.floor(z/10)),fc=new Float64Array(12);for(let t=Math.max(0,zs-3);t<=zs;t++){const g=lv10(e,t)*3**(t-zs);for(let i=0;i<12;i++)fc[i]+=CS[t][i]*g}
let fb=[-1,0,1];for(let k=0;k<12;k++)for(const M of[1,0]){const v=(fc[k]*1.2+fc[(k+(M?4:3))%12]+fc[(k+7)%12])/(fc.reduce((x,y)=>x+y,0)||1);if(v>fb[0])fb=[v,k,M]}
let cs=0;const cn=Math.min(N,1440);for(let i=N-cn;i<N;i++)cs+=(L[i]*L[i]+R[i]*R[i])/2;
const kr=ks[0][1],kM=ks[0][2],rel=kM?(kr+9)%12:(kr+3)%12,home=fb[1]===kr&&fb[2]===kM?2:fb[1]===kr||(fb[1]===rel&&fb[2]!==kM)?1:0;
return{end:{chord:NM[fb[1]]+(fb[2]?' major':' minor'),clear:fb[0],home,cut:10*Math.log10(cs/cn+1e-12)},segs:sections(CS,BS,sec.slice(0,ns),bpm),dur:N/sr,lufs,lra,tp:20*Math.log10(tp+1e-9),clips,bpm,pulse,hits:hits/(N/sr),key:NM[ks[0][1]]+(ks[0][2]?' major':' minor'),maj:Math.max(-1,Math.min(1,(bM-bm)*5)),hiDb,low,sec,fade:(z-y)/10,tail:(nb-1-z)/10}}
if(typeof WorkerGlobalScope!=="undefined"&&self instanceof WorkerGlobalScope){self.onTick=t=>postMessage({t});onmessage=e=>postMessage(analyze(e.data[0],e.data[1]))}
