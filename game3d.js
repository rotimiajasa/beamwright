/* Beamwright 3D table. Exposes window.Table3D.mount(el, level, options).
   One WebGL renderer is shared and moved between the home, play and workshop boards. */
(function(){
const T=window.THREE;if(!T)return;
const AMB=new T.Color(1,.43,.05),CYN=new T.Color(.1,.78,1),BEAM_Y=.3;
// One look per group of ten stages: tile stone, table wood, key light
const THEMES=[
  {tile:0x3d5a86,wood:0xb98258,key:0xffd9a8,gap:0x0b111d},
  {tile:0x5d6d74,wood:0x9b8b78,key:0xd9e6ff,gap:0x0c1012},
  {tile:0x2f6b5c,wood:0xa85f43,key:0xffd2a0,gap:0x07130f},
  {tile:0x66505f,wood:0x8f6a58,key:0xffc9b8,gap:0x120a12},
  {tile:0x48587a,wood:0x6d5a55,key:0xcfd4ff,gap:0x090a18},
  {tile:0x2c3d4c,wood:0xc08a4c,key:0xffcf94,gap:0x05090d}];
let R=null;

// ---------- procedural textures
function noiseGrid(s,seed){let a=seed;const r=()=>{a=(a*16807)%2147483647;return a/2147483647;};const g=new Float32Array(s*s);for(let i=0;i<g.length;i++)g[i]=r();return g;}
const NS=64,NG=noiseGrid(NS,48271);
function vn(x,y,px,py){ // value noise that repeats every px,py
  const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
  const m=(a,p)=>((a%p)+p)%p,g=(a,b)=>NG[(m(b,py)%NS)*NS+(m(a,px)%NS)];
  const a=g(xi,yi),b=g(xi+1,yi),c=g(xi,yi+1),d=g(xi+1,yi+1);
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
}
function fbm(x,y,px,py,o){let s=0,a=.5,t=0;for(let i=0;i<o;i++){s+=a*vn(x,y,px,py);t+=a;x*=2;y*=2;px*=2;py*=2;a*=.5;}return s/t;}
// Stone and wood are ready-made images in tex/, so start-up does no heavy work
const TEX={};let loading=null;
function load(){
  return loading||(loading=Promise.all(['stone','wood'].map(async n=>{const o={};
    await Promise.all(['map','normal'].map(async k=>{const im=new Image();im.src='tex/'+n+'-'+k+'.webp';await im.decode();
      const t=new T.Texture(im);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;if(k==='map')t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;o[k]=t;}));
    TEX[n]=o;})).then(()=>{api.ready=!!init();return api.ready;}));
}
function gradTex(fn,w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),d=x.createImageData(w,h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const v=Math.max(0,Math.min(1,fn((i+.5)/w,(j+.5)/h)))*255,k=(j*w+i)*4;d.data[k]=d.data[k+1]=d.data[k+2]=v;d.data[k+3]=255;}
  x.putImageData(d,0,0);return new T.CanvasTexture(c);}

// ---------- shared renderer
function init(){
  if(R!==null)return R;
  let gl;try{gl=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});}catch(e){R=false;return R;}
  gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.05;
  gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;gl.shadowMap.autoUpdate=false;
  gl.domElement.className='gl';gl.domElement.setAttribute('aria-hidden','true');
  // A dark room with one warm window, a cool skylight and a few lamps. Metal and glass reflect this.
  const room=new T.Scene();room.background=new T.Color(0x070a12);
  const card=(col,p,w,h,z)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(col).multiplyScalar(z),side:T.DoubleSide}));m.position.set(...p);m.lookAt(0,0,0);room.add(m);};
  card(0xffc98a,[-6,4,-3],3.2,4.5,9);card(0x9fc4ff,[3,7,3],5,3,4);card(0xbdd4ff,[7,2.5,-2],1.2,5,6);card(0xffb070,[0,2,8],6,1.2,3);card(0x35507e,[0,1.5,-9],12,3,1.6);
  card(0x9db4d6,[0,-5,0],14,14,.9);
  const pm=new T.PMREMGenerator(gl),env=pm.fromScene(room,.02).texture;
  const stone=TEX.stone,wood=TEX.wood;
  const M={
    brass:new T.MeshStandardMaterial({color:0xd9a441,metalness:1,roughness:.24}),
    brassDark:new T.MeshStandardMaterial({color:0x8a6228,metalness:1,roughness:.42}),
    steel:new T.MeshStandardMaterial({color:0x2b3038,metalness:1,roughness:.4}),
    mirror:new T.MeshStandardMaterial({color:0xf4f8ff,metalness:1,roughness:.04,envMapIntensity:2.4,emissive:0x8fa8cc,emissiveIntensity:.16}),
    gold:new T.MeshStandardMaterial({color:0xffd060,metalness:1,roughness:.05,envMapIntensity:2.4,emissive:0xb07818,emissiveIntensity:.35}),
    glass:new T.MeshPhysicalMaterial({color:0xffffff,metalness:0,roughness:.04,transparent:true,opacity:.2,clearcoat:1,envMapIntensity:2.2,depthWrite:false,side:T.DoubleSide}),
    split:new T.MeshPhysicalMaterial({color:0xb98cff,emissive:0x6a35d8,emissiveIntensity:.55,metalness:.2,roughness:.05,transparent:true,opacity:.62,clearcoat:1,envMapIntensity:2,depthWrite:false,side:T.DoubleSide}),
    rock:new T.MeshStandardMaterial({color:0x99a0a4,map:stone.map,normalMap:stone.normal,normalScale:new T.Vector2(1.6,1.6),roughness:.78})
  };
  const strip=gradTex((u,v)=>Math.pow(Math.max(0,1-Math.abs(v-.5)*2),2.6),4,64);
  const dash=gradTex((u,v)=>Math.pow(Math.max(0,1-Math.abs(v-.5)*2),2.6)*(u>.12&&u<.72?1:.16),64,64);dash.wrapS=T.RepeatWrapping;
  const spot=gradTex((u,v)=>Math.pow(Math.max(0,1-Math.hypot(u-.5,v-.5)*2),2.2),64,64);
  // A few boulder shapes
  const rocks=[0,1,2].map(s=>{let g=new T.IcosahedronGeometry(.4,9);g.deleteAttribute('uv');g.deleteAttribute('normal');g=T.mergeVertices(g);const p=g.attributes.position,a=new T.Vector3();
    for(let i=0;i<p.count;i++){a.fromBufferAttribute(p,i);const q=a.clone().normalize();
      const f=.74+.42*fbm(q.x*1.6+5+s*7,q.y*1.6+q.z*1.9+9,64,64,2)+.12*fbm(q.x*6+q.z*5+20,q.y*6+20+s,64,64,3);a.multiplyScalar(f);a.y=Math.max(-.02,a.y*.82+.1);p.setXYZ(i,a.x,a.y,a.z);}
    const u=new Float32Array(p.count*2);for(let i=0;i<p.count;i++){u[i*2]=p.getX(i)*.9+p.getY(i)*.4;u[i*2+1]=p.getZ(i)*.9+p.getY(i)*.5;}g.setAttribute('uv',new T.BufferAttribute(u,2));g.computeVertexNormals();return g;});
  const camera=new T.PerspectiveCamera(24,1,.1,100);
  const rt=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:4});
  const comp=new T.EffectComposer(gl,rt),rp=new T.RenderPass(new T.Scene(),camera),bloom=new T.UnrealBloomPass(new T.Vector2(4,4),.5,.55,1);
  comp.addPass(rp);comp.addPass(bloom);comp.addPass(new T.OutputPass());
  R={gl,env,stone,wood,M,strip,dash,spot,rocks,camera,comp,rp,bloom,cur:null,level:startLevel(gl)};
  gl.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();});
  gl.domElement.addEventListener('webglcontextrestored',()=>{if(R.cur){R.cur.dirty=true;R.gl.shadowMap.needsUpdate=true;}});
  requestAnimationFrame(loop);
  return R;
}
// Quality steps: 0 full, 1 lighter, 2 no bloom and 30 frames a second, 3 redraws only when something changes
const DPR=[2,1.5,1.25,1.1];
function startLevel(gl){
  if(window.BEAM_HQ)return 0;let g='';try{const c=gl.getContext(),e=c.getExtension('WEBGL_debug_renderer_info');g=String(c.getParameter(e?e.UNMASKED_RENDERER_WEBGL:c.RENDERER));}catch(e){}
  if(/swiftshader|llvmpipe|software|basic render/i.test(g))return 3;
  if(/intel|mali-[gt]?[1-6]\d\b|adreno \(tm\) [3-5]\d\d|powervr/i.test(g))return 2;
  return 1;
}
const still=()=>(R&&R.level>=3)||window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches;
let last=0,slow=0,frames=0;
function loop(t){
  requestAnimationFrame(loop);const c=R.cur;if(!c||document.hidden||!c.el.isConnected||!c.el.offsetWidth)return;
  const box=c.el.getBoundingClientRect();if(box.bottom<0||box.top>innerHeight)return;
  const calm=still();if(calm&&!c.dirty)return;
  if(R.level===2&&t-last<30)return;
  const raw=t-last,dt=Math.min(.05,raw/1000);last=t;
  // Step quality down on slower devices so taps stay quick. A pause of over 2 s is a hidden tab, not slowness.
  if(!window.BEAM_HQ&&!calm&&raw<2000){frames++;slow+=raw;if(slow>1600){if(slow/frames>(R.level===2?48:26)&&R.level<3){R.level++;c.size(true);}frames=slow=0;}}
  c.tick(t/1000,dt,calm);R.comp.render(dt);
}

// ---------- one board
function mount(el,L,opt){
  if(!api.ready||!init())return null;
  opt=opt||{};const n=L.n,th=THEMES[(opt.theme||0)%6],{M}=R,scene=new T.Scene(),own=[];
  const keep=o=>{own.push(o);return o;};
  if(R.cur)R.cur.dispose();
  scene.background=new T.Color(0x060a14);scene.fog=new T.Fog(0x060a14,n*2.6+4,n*5+9);scene.environment=R.env;scene.environmentIntensity=.42;
  const X=i=>i%n-n/2+.5,Z=i=>((i/n)|0)-n/2+.5;
  const key=new T.SpotLight(th.key,n*n*5+60,0,.7,.9,1.7);key.position.set(-n*.75,n*1.25+2,-n*.55);key.target.position.set(0,0,0);
  key.castShadow=true;key.shadow.mapSize.setScalar(R.level>0?1024:2048);key.shadow.radius=5;key.shadow.bias=-.0004;key.shadow.normalBias=.02;key.shadow.camera.near=1;key.shadow.camera.far=n*4+6;
  const moon=new T.DirectionalLight(0x7fa6ff,.55);moon.position.set(4,6,5);scene.add(key,key.target,moon);
  const pool=[];for(let i=0;i<6;i++){const l=new T.PointLight(0xffffff,0,3.4,1.8);scene.add(l);pool.push(l);}

  // Table, brass rim and stone tiles
  const wt=R.wood.map.clone(),wn=R.wood.normal.clone();[wt,wn].forEach(x=>{x.repeat.set(.16,.16);keep(x);});
  const tableM=keep(new T.MeshStandardMaterial({map:wt,normalMap:wn,color:th.wood,roughness:.46,normalScale:new T.Vector2(.7,.7)}));
  const table=new T.Mesh(keep(new T.PlaneGeometry(60,60)),tableM);
  const uv=table.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*60,uv.getY(i)*60);
  table.rotation.x=-Math.PI/2;table.position.y=-.2;table.receiveShadow=true;scene.add(table);
  const bed=new T.Mesh(keep(new T.BoxGeometry(n+.1,.12,n+.1)),keep(new T.MeshStandardMaterial({color:th.gap,roughness:.9})));bed.position.y=-.14;bed.receiveShadow=true;scene.add(bed);
  const rim=(w,d,x,z,h,m,y)=>{const bg=keep(new T.RoundedBoxGeometry(w,h,d,3,.035)),bp=bg.attributes.position,bu=bg.attributes.uv;for(let k=0;k<bp.count;k++){const a=w>d?bp.getX(k):bp.getZ(k),q=w>d?bp.getZ(k):bp.getX(k);bu.setXY(k,a+x*.7,q+bp.getY(k)+z*.7+3);}const b=new T.Mesh(bg,m);b.position.set(x,y,z);b.castShadow=b.receiveShadow=true;scene.add(b);};
  const o=n/2+.13,ow=n/2+.4,fw=keep(new T.MeshStandardMaterial({map:wt,normalMap:wn,color:new T.Color(th.wood).multiplyScalar(.62),roughness:.34}));
  for(const s of[-1,1]){rim(n+.36,.1,0,s*o,.32,M.brass,-.04);rim(.1,n+.16,s*o,0,.32,M.brass,-.04);rim(n+1.24,.44,0,s*ow,.36,fw,-.05);rim(.44,n+.36,s*ow,0,.36,fw,-.05);}
  for(const a of[-1,1])for(const b of[-1,1]){const s=new T.Mesh(keep(new T.SphereGeometry(.09,24,12)),M.brass);s.scale.y=.5;s.position.set(a*ow,.135,b*ow);s.castShadow=true;scene.add(s);}
  const parts=[];for(let i=0;i<n*n;i++){const g=new T.RoundedBoxGeometry(.93,.14,.93,3,.035),p=g.attributes.position,u=g.attributes.uv,ox=((i*37)%97)/97,oy=((i*61)%89)/89;
    for(let k=0;k<p.count;k++)u.setXY(k,p.getX(k)*.34+ox,p.getZ(k)*.34+oy);
    const sh=.82+.36*((i*53%31)/31),c=new Float32Array(p.count*3).fill(sh);g.setAttribute('color',new T.BufferAttribute(c,3));g.translate(X(i),-.07,Z(i));parts.push(g);}
  const tiles=new T.Mesh(keep(T.mergeGeometries(parts)),keep(new T.MeshPhysicalMaterial({map:R.stone.map,normalMap:R.stone.normal,normalScale:new T.Vector2(.55,.55),color:th.tile,vertexColors:true,roughness:.52,clearcoat:.22,clearcoatRoughness:.38})));
  parts.forEach(g=>g.dispose());tiles.receiveShadow=true;scene.add(tiles);

  // Drifting dust that catches the light
  const dn=90,dp=new Float32Array(dn*3);for(let i=0;i<dn;i++){dp[i*3]=(Math.random()-.5)*(n+3);dp[i*3+1]=Math.random()*1.8+.2;dp[i*3+2]=(Math.random()-.5)*(n+3);}
  const dg=keep(new T.BufferGeometry());dg.setAttribute('position',new T.BufferAttribute(dp,3));
  const dust=new T.Points(dg,keep(new T.PointsMaterial({map:R.spot,size:.045,color:0xffe2b8,transparent:true,opacity:.35,blending:T.AdditiveBlending,depthWrite:false})));scene.add(dust);

  const G={};const geo=(k,f)=>G[k]||(G[k]=keep(f()));
  const mesh=(g,m,p,cast)=>{const x=new T.Mesh(g,m);x.position.set(...p);x.castShadow=cast!==false;x.receiveShadow=true;return x;};
  let pieces=new T.Group(),lans=[],sig='';scene.add(pieces);
  function lamp(d,col){
    const g=new T.Group(),c=col===1?AMB:CYN,sides=col===1?40:4,tw=col===1?0:Math.PI/4;
    g.add(mesh(geo('lb'+sides,()=>new T.CylinderGeometry(.33,.37,.07,sides).rotateY(tw)),M.brassDark,[0,.035,0]));
    g.add(mesh(geo('lp',()=>new T.CylinderGeometry(.06,.09,.16,20)),M.brass,[0,.13,0]));
    const br=geo('br'+sides,()=>new T.CylinderGeometry(.21,.17,.42,sides).rotateY(tw).rotateX(-Math.PI/2));g.add(mesh(br,M.brass,[0,BEAM_Y,.0]));
    g.add(mesh(geo('bk'+sides,()=>sides===4?new T.BoxGeometry(.2,.2,.1):new T.SphereGeometry(.165,28,16)),M.steel,[0,BEAM_Y,.21]));
    g.add(mesh(geo('bz'+sides,()=>new T.CylinderGeometry(.25,.25,.07,sides).rotateY(tw).rotateX(Math.PI/2)),M.brassDark,[0,BEAM_Y,-.2]));
    const em=keep(new T.MeshBasicMaterial({color:c.clone().multiplyScalar(2)}));
    g.add(mesh(geo('ln'+sides,()=>new T.CylinderGeometry(.2,.2,.02,sides).rotateY(tw).rotateX(Math.PI/2)),em,[0,BEAM_Y,-.235],false));
    g.add(mesh(geo('bd'+sides,()=>new T.CylinderGeometry(.212,.2,.06,sides).rotateY(tw).rotateX(-Math.PI/2)),em,[0,BEAM_Y,.02],false));
    g.rotation.y=-d*Math.PI/2;return g;
  }
  function lantern(ch){
    const g=new T.Group(),sides=ch==='a'?40:4,tw=ch==='c'?Math.PI/4:0,r=ch==='a'?1:1.16,plates=[];
    g.add(mesh(geo('pt'+ch,()=>new T.CylinderGeometry(.42*r,.44*r,.04,sides).rotateY(tw)),M.brassDark,[0,.02,0]));
    const plate=(c,bit,a,len)=>{const m=keep(new T.MeshStandardMaterial({color:c.clone().multiplyScalar(.55),emissive:c,emissiveIntensity:.5,roughness:.25,metalness:.1}));
      g.add(mesh(geo('pl'+ch+a,()=>new T.CylinderGeometry(.36*r,.36*r,.03,len<4?sides/2:sides,1,false,a,len).rotateY(tw)),m,[0,.036,0],false));plates.push({m,bit});};
    if(ch==='w'){plate(AMB,1,Math.PI,Math.PI);plate(CYN,2,0,Math.PI);}else plate(ch==='a'?AMB:CYN,ch==='a'?1:2,0,Math.PI*2+.0001);
    g.add(mesh(geo('fb'+ch,()=>new T.CylinderGeometry(.19*r,.22*r,.07,sides).rotateY(tw)),M.brass,[0,.085,0]));
    const col=ch==='a'?AMB:ch==='c'?CYN:new T.Color(1,.93,.8);
    const bm=keep(new T.MeshStandardMaterial({color:col.clone().multiplyScalar(.35),emissive:col,emissiveIntensity:.3,roughness:.2}));
    const bulb=mesh(geo('bu',()=>new T.SphereGeometry(.1,24,18).scale(1,1.35,1)),bm,[0,.28,0],false);g.add(bulb);
    const gl=mesh(geo('gl'+ch,()=>new T.CylinderGeometry(.15*r,.185*r,.34,sides,1,true).rotateY(tw)),M.glass,[0,.285,0],false);gl.renderOrder=3;g.add(gl);
    g.add(mesh(geo('cr'+ch,()=>new T.TorusGeometry(.15*r,.018,10,sides).rotateX(Math.PI/2).rotateY(sides===4?tw:0)),M.brass,[0,.455,0]));
    for(let k=0;k<4;k++){const a=k*Math.PI/2+(ch==='c'?Math.PI/4:ch==='w'?0:Math.PI/4);g.add(mesh(geo('ps',()=>new T.CylinderGeometry(.011,.011,.36,8)),M.brass,[Math.sin(a)*.18*r,.28,Math.cos(a)*.18*r]));}
    const h=mesh(geo('hd',()=>new T.TorusGeometry(.11,.012,8,28,Math.PI)),M.brass,[0,.46,0]);g.add(h);
    // Soft halo for quality steps that run without bloom
    const halo=new T.Sprite(keep(new T.SpriteMaterial({map:R.spot,color:col.clone().multiplyScalar(1.5),transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:false,fog:false})));
    halo.position.y=.32;halo.scale.setScalar(1.25);halo.visible=false;halo.renderOrder=5;g.add(halo);
    return {g,plates,bm,col,bulb,halo};
  }
  function pane(kind){
    const g=new T.Group(),m=kind==='s'?M.split:kind==='lock'?M.gold:M.mirror;
    const p=mesh(geo('pn',()=>new T.BoxGeometry(.8,.4,.035)),m,[0,.29,0],kind!=='s');if(kind==='s')p.renderOrder=3;g.add(p);
    const fr=kind==='s'?M.steel:M.brass,bar=geo('ba',()=>new T.CylinderGeometry(.024,.024,.84,14).rotateZ(Math.PI/2)),post=geo('po',()=>new T.CylinderGeometry(.032,.036,.5,16));
    g.add(mesh(bar,fr,[0,.495,0]),mesh(bar,fr,[0,.085,0]),mesh(post,fr,[-.41,.25,0]),mesh(post,fr,[.41,.25,0]));
    const kn=geo('kn',()=>new T.SphereGeometry(.045,16,12));g.add(mesh(kn,fr,[-.41,.52,0]),mesh(kn,fr,[.41,.52,0]));
    g.add(mesh(geo('ft',()=>new T.CylinderGeometry(.13,.15,.04,28)),fr,[0,.02,0]));return g;
  }
  function build(){
    pieces.clear();lans=[];
    for(let i=0;i<n*n;i++){const ch=L.cells[i];let g=null;
      if(EM[ch])g=lamp(EM[ch][0],EM[ch][1]);
      else if(NEED[ch]){const l=lantern(ch);l.i=i;l.need=NEED[ch];l.on=0;lans.push(l);g=l.g;}
      else if(SPL[ch]){g=pane('s');g.rotation.y=(SPL[ch]==='/'?1:-1)*Math.PI/4;}
      else if(ch==='#'){g=new T.Group();const m=mesh(R.rocks[i%3],M.rock,[0,0,0]);m.rotation.y=i*2.4;m.scale.setScalar(1.02+.12*((i*7%5)/5));g.add(m);}
      if(g){g.position.set(X(i),0,Z(i));pieces.add(g);}
    }
  }
  // Beams: a white-hot core, a soft halo and the light they throw on the stone
  const beams=new T.Group();scene.add(beams);
  const add=(c,tex,k)=>keep(new T.MeshBasicMaterial({color:c.clone().multiplyScalar(k),map:tex,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,fog:false}));
  const bm=[null,AMB,CYN].map((c,k)=>c&&{core:keep(new T.MeshBasicMaterial({color:c.clone().lerp(new T.Color(1,1,1),k===2?.25:.12).multiplyScalar(k===2?1.9:2.3)})),halo:add(c,k===2?R.dash:R.strip,.9),floor:add(c,R.strip,.34),spot:add(c,R.spot,1.1)});
  const flat=keep(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)),cyl=keep(new T.CylinderGeometry(1,1,1,10,1).rotateZ(Math.PI/2));
  function drawBeams(segs){
    beams.children.forEach(b=>{if(b.userData.own)b.geometry.dispose();});beams.clear();
    for(const s of segs){
      let [x1,z1,x2,z2,c]=s;const h=z1===z2,dir=Math.sign(h?x2-x1:z2-z1);if(!dir)continue;
      const end=h?x2:z2;if(Number.isInteger(end)){if(h)x2+=dir*.06;else z2+=dir*.06;}
      const len=Math.abs(h?x2-x1:z2-z1),cx=(x1+x2)/2-n/2,cz=(z1+z2)/2-n/2,m=bm[c],ry=h?0:Math.PI/2;
      const put=(g,mt,y,sx,sy,sz)=>{const b=new T.Mesh(g,mt);b.position.set(cx,y,cz);b.rotation.y=ry;b.scale.set(sx,sy,sz);b.renderOrder=2;beams.add(b);return b;};
      if(c===1)put(cyl,m.core,BEAM_Y,len,.02,.02);
      else for(let q=.0;q<len;q+=.25){const l=Math.min(.15,len-q),b=put(cyl,m.core,BEAM_Y,l,.02,.02),pos=(h?x1:z1)+dir*(q+l/2)-n/2;if(h)b.position.x=pos;else b.position.z=pos;}
      const hg=flat.clone();if(c===2){const u=hg.attributes.uv;for(let k=0;k<u.count;k++)u.setX(k,u.getX(k)*len*4);}
      put(hg,m.halo,BEAM_Y,len,1,.34).userData.own=true;
      put(flat,m.floor,.012,len,1,1.25);
      const sp=new T.Mesh(flat,m.spot);sp.position.set(x2-n/2,BEAM_Y+.03,z2-n/2);sp.scale.setScalar(.42);sp.renderOrder=2;beams.add(sp);
    }
  }
  // Mirrors, with a small drop and turn when placed
  const mirs={},mg=new T.Group();scene.add(mg);
  function syncMirrors(mir,locked){
    for(const k in mirs)if(!mir[k]||mirs[k].lock!==!!locked[k]){mg.remove(mirs[k].g);delete mirs[k];}
    for(const k in mir){const a=(mir[k]==='/'?1:-1)*Math.PI/4;
      if(!mirs[k]){const g=pane(locked[k]?'lock':'m');g.position.set(X(+k),0,Z(+k));g.rotation.y=a;mg.add(g);mirs[k]={g,lock:!!locked[k],a,d:first||still()?0:1};if(mirs[k].d)g.position.y=.9;}
      else mirs[k].a=a;}
  }
  let first=true,flash=0,wasAll=false;
  const c={el,dirty:true,L,
    draw(mir,locked,tr){
      const s=Array.from(L.cells).join('');if(s!==sig){sig=s;build();}
      syncMirrors(mir,locked||{});drawBeams(tr.segs);let on=0;
      lans.forEach(l=>{l.bits=tr.lit[l.i];l.on=(l.bits&l.need)===l.need;if(l.on)on++;l.plates.forEach(p=>p.m.emissiveIntensity=(l.bits&p.bit)?1.7:.5);});
      const act=lans.filter(l=>l.on);pool.forEach((p,i)=>{const l=act[i];p.userData.k=l?1.7:0;p.intensity=p.userData.k;if(l){p.color.copy(l.col);p.position.set(l.g.position.x,.62,l.g.position.z);}});
      lans.forEach(l=>{l.bm.emissiveIntensity=l.on?3.2:.3;});
      const all=lans.length>0&&on===lans.length;if(all&&!wasAll&&!first)flash=1;wasAll=all;
      first=false;c.dirty=true;R.gl.shadowMap.needsUpdate=true;
    },
    tick(t,dt,calm){
      let moving=false;
      for(const k in mirs){const m=mirs[k],g=m.g;if(calm){g.position.y=0;g.rotation.y=m.a;continue;}
        const f=1-Math.exp(-dt*16);if(Math.abs(g.position.y)>.002||Math.abs(g.rotation.y-m.a)>.004){moving=true;g.position.y*=1-f;g.rotation.y+=(m.a-g.rotation.y)*f;}else{g.position.y=0;g.rotation.y=m.a;}}
      if(moving||c.moved)R.gl.shadowMap.needsUpdate=true;c.moved=moving;
      if(!calm){
        pool.forEach((p,i)=>{if(p.userData.k)p.intensity=p.userData.k*(1+.07*Math.sin(t*7+i*2)+.05*Math.sin(t*13.3+i)+flash*.5);});
        lans.forEach((l,i)=>{if(l.on)l.bm.emissiveIntensity=3.2*(1+.08*Math.sin(t*8+i*3)+flash*.3);});
        dust.rotation.y=t*.012;dust.position.y=Math.sin(t*.25)*.12;flash=Math.max(0,flash-dt*.9);
      }
      lans.forEach(l=>{l.halo.visible=l.on&&!R.bloom.enabled;});
      R.bloom.strength=.4+flash*.16;
      if(opt.cine&&!calm)aim(Math.sin(t*.16)*.16);
      if(c.dirty)c.dirty=calm&&moving;
    },
    size(force){
      const w=el.clientWidth,h=el.clientHeight;if(!w||!h||(!force&&w===c.w&&h===c.h))return;c.w=w;c.h=h;
      const pr=Math.min(window.devicePixelRatio||1,DPR[R.level]);
      R.gl.setPixelRatio(pr);R.gl.setSize(w,h);R.comp.setPixelRatio(pr);R.comp.setSize(w,h);R.bloom.enabled=R.level<2;fit();c.dirty=true;
    },
    // Screen box of a square, as fractions, for the tap targets
    box(i){const v=new T.Vector3();let a=9,b=9,d=-9,e=-9;for(const s of[-.5,.5])for(const q of[-.5,.5]){v.set(X(i)+s,0,Z(i)+q).project(R.camera);a=Math.min(a,v.x);d=Math.max(d,v.x);b=Math.min(b,v.y);e=Math.max(e,v.y);}
      return [(a+1)/2,(1-e)/2,(d-a)/2,(e-b)/2];},
    dispose(){ro.disconnect();own.forEach(x=>x.dispose());beams.children.forEach(b=>{if(b.userData.own)b.geometry.dispose();});key.shadow.map&&key.shadow.map.dispose();if(R.cur===c)R.cur=null;}
  };
  const tgt=new T.Vector3();let dist=10,tilt=opt.cine?.98:.56;
  function aim(yaw){const cam=R.camera;cam.position.set(tgt.x+Math.sin(yaw)*Math.sin(tilt)*dist,tgt.y+Math.cos(tilt)*dist,tgt.z+Math.cos(yaw)*Math.sin(tilt)*dist);cam.lookAt(tgt);cam.updateMatrixWorld();}
  function fit(){
    const cam=R.camera;cam.aspect=c.w/c.h;cam.updateProjectionMatrix();tgt.set(0,0,0);
    if(opt.cine){const wide=cam.aspect>1.3;dist=wide?n*2.15:n*2.5/Math.min(1,cam.aspect);tgt.set(wide?-n*.5:0,0,wide?.1:.2);aim(0);return;}
    const small=c.w<560;tilt=small?.2:.56;const e=n/2+(small?.16:.24),v=new T.Vector3();dist=n*1.4;
    for(let k=0;k<200;k++){aim(0);let mx=0,lo=9,hi=-9;for(const a of[-e,e])for(const b of[-e,e]){v.set(a,.1,b).project(cam);mx=Math.max(mx,Math.abs(v.x));lo=Math.min(lo,v.y);hi=Math.max(hi,v.y);}
      const mid=(lo+hi)/2;tgt.z-=mid*n*.3;if(mx<.985&&hi-lo<1.97&&Math.abs(mid)<.01)break;if(mx>=.985||hi-lo>=1.97)dist+=n*.02;}
    aim(0);if(opt.onFit)opt.onFit(c);
  }
  el.insertBefore(R.gl.domElement,el.firstChild);R.rp.scene=scene;R.cur=c;
  const ro=new ResizeObserver(()=>c.size());ro.observe(el);c.size(true);
  return c;
}
const api=window.Table3D={mount,load,THEMES,ready:false};
})();
