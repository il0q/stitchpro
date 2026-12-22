/* StitchPro — محرك الغرز داخل المتصفح: Fill / Satin / Running + كاتبا PES و DST (منقولان عن منطق pyembroidery) */
(function(){
const PAL=[[14,31,124],[10,85,163],[0,135,119],[75,107,175],[237,23,31],[209,92,0],[145,54,151],[228,154,203],[145,95,172],[158,214,125],[232,169,0],[254,186,53],[255,255,0],[112,188,31],[186,152,0],[168,168,168],[125,111,0],[255,255,179],[79,85,86],[0,0,0],[11,61,145],[119,1,118],[41,49,51],[42,19,1],[246,74,138],[178,118,36],[252,187,197],[254,55,15],[240,240,240],[106,28,138],[168,221,196],[37,132,187],[254,179,67],[255,243,107],[208,166,96],[209,84,0],[102,186,73],[19,74,70],[135,135,135],[216,204,198],[67,86,7],[253,217,222],[249,147,188],[0,56,34],[178,175,212],[104,106,176],[239,227,185],[247,56,102],[181,75,100],[19,43,26],[199,1,86],[254,158,50],[168,222,235],[0,103,62],[78,41,144],[47,126,32],[255,204,204],[255,217,17],[9,91,166],[240,249,112],[227,243,91],[255,153,0],[255,240,141],[255,200,200]],NS='http://www.w3.org/2000/svg',K=25.4/96;
const rgb=s=>{const m=(s||'').match(/rgba?\(([^)]+)\)/);if(!m)return null;const v=m[1].split(/[ ,\/]+/).map(Number);return{c:v.slice(0,3),a:v.length>3?v[3]:1}};
/* ---------- قراءة الأشكال من SVG ---------- */
function shapes(svgText){
  const host=document.createElement('div');host.style.cssText='position:absolute;left:-9999px;top:0;visibility:hidden';host.innerHTML=svgText;document.body.appendChild(host);
  const root=host.querySelector('svg'),out=[];
  try{
    if(!root)throw new Error('ملف SVG غير صالح');
    const vb=(root.getAttribute('viewBox')||'').split(/[ ,]+/).map(Number);
    if(!root.getAttribute('width')&&vb.length==4){root.setAttribute('width',vb[2]);root.setAttribute('height',vb[3])}
    root.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line').forEach(el=>{
      if(el.closest('defs,clipPath,mask,pattern,symbol'))return;
      const cs=getComputedStyle(el),m=el.getCTM();if(!m)return;
      const sc=Math.sqrt(Math.abs(m.a*m.d-m.b*m.c))*K,op=parseFloat(cs.opacity)||1;
      const f=rgb(cs.fill),s=rgb(cs.stroke),fa=f?f.a*parseFloat(cs.fillOpacity)*op:0,sa=s?s.a*parseFloat(cs.strokeOpacity)*op:0;
      const sw=(parseFloat(cs.strokeWidth)||0)*sc,doF=f&&fa>.05&&el.tagName!='line'&&el.tagName!='polyline',doS=s&&sa>.05&&sw>0;
      if(!doF&&!doS)return;
      const T=(x,y)=>[(m.a*x+m.c*y+m.e)*K,(m.b*x+m.d*y+m.f)*K];
      const parts=el.tagName=='path'&&/M[^]*M/.test(el.getAttribute('d'))?el.getAttribute('d').split(/(?=M)/):[null],rings=[];
      for(const d of parts){
        let t=el;if(d!==null){t=document.createElementNS(NS,'path');t.setAttribute('d',d);root.appendChild(t)}
        const L=t.getTotalLength();if(!(L>0))continue;
        const n=Math.min(5000,Math.max(8,Math.ceil(L*sc/.35))),pts=[];
        for(let i=0;i<=n;i++){const p=t.getPointAtLength(L*i/n);pts.push(T(p.x,p.y))}
        if(d!==null)root.removeChild(t);rings.push(pts)}
      out.push({rings,fill:doF?f.c:null,stroke:doS?s.c:null,sw})
    });
  }finally{document.body.removeChild(host)}
  return out}
/* ---------- هندسة الغرز ---------- */
function poly(pts){const c=[0];for(let i=1;i<pts.length;i++)c.push(c[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));const L=c[c.length-1];
  return{L,at(t){t=Math.max(0,Math.min(L,t));let lo=0,hi=c.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(c[m]<=t)lo=m;else hi=m}const d=c[hi]-c[lo]||1,f=(t-c[lo])/d;return[pts[lo][0]+(pts[hi][0]-pts[lo][0])*f,pts[lo][1]+(pts[hi][1]-pts[lo][1])*f]}}}
function along(pts,step){const p=poly(pts),n=Math.max(1,Math.ceil(p.L/step)),o=[];for(let i=0;i<=n;i++)o.push(p.at(p.L*i/n));return o}
function satin(pts,w,dens){const p=poly(pts),n=Math.max(2,Math.ceil(p.L/dens)),o=[];
  for(let i=0;i<=n;i++){const t=p.L*i/n,a=p.at(t),b=p.at(t+.1),c=p.at(t-.1),dx=b[0]-c[0],dy=b[1]-c[1],m=Math.hypot(dx,dy)||1,s=i%2?1:-1;o.push([a[0]-dy/m*s*w/2,a[1]+dx/m*s*w/2])}return o}
function hatch(rings,ang,sp,sl,stagger,shrink,grow){
  const a=ang*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),R=rings.map(r=>r.map(([x,y])=>[x*ca+y*sa,-x*sa+y*ca]));
  let y0=1e9,y1=-1e9;R.forEach(r=>r.forEach(p=>{y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1])}));
  const out=[];let k=0;
  for(let y=y0+sp/2;y<y1;y+=sp,k++){
    const xs=[];for(const r of R)for(let i=0;i<r.length;i++){const p=r[i],q=r[(i+1)%r.length];if((p[1]<=y&&q[1]>y)||(q[1]<=y&&p[1]>y))xs.push(p[0]+(y-p[1])*(q[0]-p[0])/(q[1]-p[1]))}
    xs.sort((u,v)=>u-v);let segs=[];
    for(let i=0;i+1<xs.length;i+=2){const u=xs[i]-grow+shrink,v=xs[i+1]+grow-shrink;if(v-u>.2)segs.push([u,v])}
    if(k%2)segs=segs.reverse().map(([u,v])=>[v,u]);
    for(const [u,v] of segs){const d=v>=u?1:-1,L=Math.abs(v-u),row=[u];let t=sl-(stagger?(k*.37*sl)%sl:0);while(t<L){row.push(u+d*t);t+=sl}row.push(v);
      out.push(row.map(x=>[x*ca-y*sa,x*sa+y*ca]))}}
  return out}
/* ---------- ترميز PEC / PES / DST ---------- */
const le16=v=>[v&255,(v>>8)&255],str=s=>[...s].map(c=>c.charCodeAt(0));
function bounds(ev){let a=1e9,b=1e9,c=-1e9,d=-1e9;ev.forEach(e=>{a=Math.min(a,e[0]);c=Math.max(c,e[0]);b=Math.min(b,e[1]);d=Math.max(d,e[1])});return[a,b,c,d]}
function palIdx(cols){const used={};return cols.map(c=>{let b=-1,bd=1e18;PAL.forEach((p,i)=>{if(used[i])return;const d=(p[0]-c[0])**2+(p[1]-c[1])**2+(p[2]-c[2])**2;if(d<bd){bd=d;b=i}});used[b]=1;return b+1})}
function pec(ev,cols){
  const B=[],ex=bounds(ev),sp=n=>{for(let i=0;i<n;i++)B.push(32)};
  B.push(...str('LA:'+'Untitled'.padEnd(16)+'\r'));sp(12);B.push(0xFF,0,6,38);sp(12);
  const idx=palIdx(cols);B.push(idx.length-1,...idx);sp(463-idx.length);
  const st=B.length;B.push(0,0,0,0,0,0x31,0xFF,0xF0,...le16(Math.round(ex[2]-ex[0])),...le16(Math.round(ex[3]-ex[1])),...le16(0x1E0),...le16(0x1B0));
  const val=(v,long,flag)=>{if(!long&&v>-64&&v<63)B.push(v&0x7F);else{v=(v&0xFFF)|0x8000|(flag<<8);B.push((v>>8)&255,v&255)}};
  let xx=0,yy=0,jumping=true,init=true,two=true;
  for(const [x,y,c] of ev){const dx=Math.round(x-xx),dy=Math.round(y-yy);xx+=dx;yy+=dy;
    if(c==0){if(jumping){if(dx!=0&&dy!=0){val(0);val(0)}jumping=false}val(dx);val(dy)}
    else if(c==1){jumping=true;const f=init?0x10:0x20;val(dx,1,f);val(dy,1,f)}
    else if(c==5){if(jumping){val(0);val(0);jumping=false}B.push(0xFE,0xB0,two?2:1);two=!two}
    init=false}
  B.push(0xFF);const len=B.length-st;B[st+2]=len&255;B[st+3]=(len>>8)&255;B[st+4]=(len>>16)&255;
  for(let i=0;i<(1+cols.length)*228;i++)B.push(0);return B}
function pes(ev,cols){return Uint8Array.from([...str('#PES0001'),0x16,0,0,0,0,0,0,0,0,0,0,0,0,0,...pec(ev,cols)])}
function dstRec(x,y,f){y=-y;let b0=0,b1=0,b2=0;const bit=n=>1<<n;
  if(f==1)b2+=bit(7);
  if(f==0||f==1){b2+=bit(0)+bit(1);
    if(x>40){b2+=bit(2);x-=81}if(x<-40){b2+=bit(3);x+=81}if(x>13){b1+=bit(2);x-=27}if(x<-13){b1+=bit(3);x+=27}if(x>4){b0+=bit(2);x-=9}if(x<-4){b0+=bit(3);x+=9}
    if(x>1){b1+=bit(0);x-=3}if(x<-1){b1+=bit(1);x+=3}if(x>0){b0+=bit(0);x-=1}if(x<0){b0+=bit(1);x+=1}
    if(y>40){b2+=bit(5);y-=81}if(y<-40){b2+=bit(4);y+=81}if(y>13){b1+=bit(5);y-=27}if(y<-13){b1+=bit(4);y+=27}if(y>4){b0+=bit(5);y-=9}if(y<-4){b0+=bit(4);y+=9}
    if(y>1){b1+=bit(7);y-=3}if(y<-1){b1+=bit(6);y+=3}if(y>0){b0+=bit(7);y-=1}if(y<0){b0+=bit(6);y+=1}}
  else if(f==5)b2=0xC3;else if(f==4)b2=0xF3;
  return[b0,b1,b2]}
function dst(ev){
  const ex=bounds(ev),last=ev[ev.length-1],cc=ev.filter(e=>e[2]==5).length,H=[];
  const pad=(n,w)=>String(n).padStart(w,' '),sg=n=>(n>=0?'+':'-')+pad(Math.abs(n),5);
  H.push(...str('LA:'+'Untitled'.padEnd(16)+'\r'+'ST:'+pad(ev.length,7)+'\rCO:'+pad(cc,3)+'\r+X:'+pad(Math.abs(Math.round(ex[2])),5)+'\r-X:'+pad(Math.abs(Math.round(ex[0])),5)+'\r+Y:'+pad(Math.abs(Math.round(ex[3])),5)+'\r-Y:'+pad(Math.abs(Math.round(ex[1])),5)+'\rAX:'+sg(Math.round(last[0]))+'\rAY:'+sg(-Math.round(last[1]))+'\rMX:+'+pad(0,5)+'\rMY:+'+pad(0,5)+'\rPD:******\r'),0x1A);
  while(H.length<512)H.push(32);
  let xx=0,yy=0;
  for(const [x,y,c] of ev){const dx=Math.round(x-xx),dy=Math.round(y-yy);xx+=dx;yy+=dy;
    if(c==0||c==1){const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/121));let px=0,py=0;
      for(let i=1;i<=n;i++){const tx=Math.round(dx*i/n),ty=Math.round(dy*i/n);H.push(...dstRec(tx-px,ty-py,c));px=tx;py=ty}}
    else H.push(...dstRec(0,0,c))}
  H.push(...dstRec(0,0,4));return Uint8Array.from(H)}
const b64=u8=>{let s='';for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));return btoa(s)};
/* ---------- التحويل الكامل ---------- */
function convert(svgText,P){
  const groups=new Map();
  for(const sh of shapes(svgText)){
    const add=(col,runs)=>{runs=runs.filter(r=>r.length>1);if(!runs.length)return;const k=col.join(',');if(!groups.has(k))groups.set(k,{col,runs:[]});groups.get(k).runs.push(...runs)};
    if(sh.fill){let mode=P.mode=='auto'?'fill':P.mode,runs=[];
      if(P.underlay&&mode!='running')runs.push(...hatch(sh.rings,P.angle+90,2.5,3,true,.3,0));
      if(mode=='running')sh.rings.forEach(r=>runs.push(along(r.concat([r[0]]),P.len)));
      else if(mode=='satin')runs.push(...hatch(sh.rings,P.angle,P.dens,6.5,false,0,P.pull));
      else runs.push(...hatch(sh.rings,P.angle,P.dens,P.len,true,0,P.pull));
      add(sh.fill.map(Math.round),runs)}
    if(sh.stroke)add(sh.stroke.map(Math.round),sh.rings.map(r=>(P.mode=='auto'||P.mode=='satin')&&sh.sw>=1.2?satin(r,sh.sw+P.pull*2,P.dens):along(r,P.len)))}
  const all=[];groups.forEach(g=>g.runs.forEach(r=>r.forEach(p=>all.push(p))));
  if(!all.length)throw new Error('لا توجد أشكال قابلة للتطريز. تأكد أن للأشكال لون تعبئة أو حدود.');
  const bx=bounds(all.map(p=>[p[0],p[1]])),cx=(bx[0]+bx[2])/2,cy=(bx[1]+bx[3])/2,ev=[],cols=[];let cur=[0,0],ci=0;
  groups.forEach(g=>{
    if(cols.length)ev.push([Math.round(cur[0]*10),Math.round(cur[1]*10),5]);cols.push(g.col);
    const todo=g.runs.map(r=>r.map(p=>[p[0]-cx,p[1]-cy]));
    while(todo.length){let bi=0,bd=1e18;todo.forEach((r,i)=>{const d=Math.min(Math.hypot(cur[0]-r[0][0],cur[1]-r[0][1]),Math.hypot(cur[0]-r.at(-1)[0],cur[1]-r.at(-1)[1]));if(d<bd){bd=d;bi=i}});
      const r=todo.splice(bi,1)[0];if(Math.hypot(cur[0]-r.at(-1)[0],cur[1]-r.at(-1)[1])<Math.hypot(cur[0]-r[0][0],cur[1]-r[0][1]))r.reverse();
      if(Math.hypot(cur[0]-r[0][0],cur[1]-r[0][1])>3)ev.push([Math.round(r[0][0]*10),Math.round(r[0][1]*10),1]);
      r.forEach(p=>ev.push([Math.round(p[0]*10),Math.round(p[1]*10),0]));cur=r.at(-1)}});
  const st=[];ev.forEach(e=>{st.push([e[0]/10,e[1]/10,e[2],ci]);if(e[2]==5)ci++});
  const n=ev.filter(e=>e[2]==0).length;
  return{stitches:st,colors:cols.map(c=>'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('')),count:n,jumps:ev.filter(e=>e[2]==1).length,stops:cols.length-1,minutes:Math.ceil(n/1050),pes:b64(pes(ev,cols)),dst:b64(dst(ev))}}
window.StitchEngine={convert};
})();
