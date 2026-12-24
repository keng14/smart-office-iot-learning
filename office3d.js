// 3D office. Needs THREE r128 and OrbitControls. index.html owns all state; view() returns it.
window.Office3D=function({stage,marks,view,select,count}){
const T=THREE,COL=[0xef6262,0x2f6be8,0xf6bb45,0x35b981],calmOS=matchMedia('(prefers-reduced-motion: reduce)'),still={get matches(){return calmOS.matches||document.documentElement.classList.contains('calm')}};
const c=h=>new T.Color(h).convertSRGBToLinear(); // r128 needs this by hand for correct colour with sRGB output
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,matchMedia('(pointer:coarse)').matches?1.5:2));
renderer.outputEncoding=T.sRGBEncoding;renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false; // redrawn only when something that casts a shadow changes
renderer.domElement.setAttribute('aria-hidden','true');stage.prepend(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color();
const camera=new T.PerspectiveCamera(20,1,4,400),ctl=new T.OrbitControls(camera,renderer.domElement);
Object.assign(ctl,{enableDamping:true,dampingFactor:.08,minDistance:12,maxDistance:170,minPolarAngle:.25,maxPolarAngle:1.35,enablePan:false});

let clock=0;
/* builders */
const canvasTex=(w,h,d)=>{const k=document.createElement('canvas');k.width=w;k.height=h;d(k.getContext('2d'),w,h);const x=new T.CanvasTexture(k);x.encoding=T.sRGBEncoding;x.anisotropy=renderer.capabilities.getMaxAnisotropy();return x};
const rand=(s=>()=>(s=s*16807%2147483647)/2147483647)(11);
// Surface textures are painted once and repeat every few metres; bake() lays them out in metres.
const tiled=(metres,d)=>{const x=canvasTex(512,512,d);x.wrapS=x.wrapT=T.RepeatWrapping;x.repeat.setScalar(1/metres);return x};
const speck=(g,n,a,lo,hi)=>{for(let i=0;i<n;i++){const v=lo+rand()*(hi-lo)|0;g.fillStyle=`rgba(${v},${v},${v},${a})`;g.fillRect(rand()*512,rand()*512,1+rand()*2,1+rand()*2)}};
const cloud=(g,n,a)=>{for(let i=0;i<n;i++){const R=40+rand()*90,x=rand()*512,y=rand()*512,v=rand()>.5?255:120;for(const dx of[-512,0,512])for(const dy of[-512,0,512]){const q=g.createRadialGradient(x+dx,y+dy,0,x+dx,y+dy,R);q.addColorStop(0,`rgba(${v},${v},${v},${a})`);q.addColorStop(1,`rgba(${v},${v},${v},0)`);g.fillStyle=q;g.fillRect(0,0,512,512)}}};
const TEX={
  wood:tiled(1.6,g=>{g.fillStyle='#e9d2b2';g.fillRect(0,0,512,512);for(let i=0;i<170;i++){const y=rand()*512,a=4+rand()*8,k=1+(rand()*2|0);g.strokeStyle=`rgba(${120+rand()*40|0},${78+rand()*24|0},38,${.05+rand()*.16})`;g.lineWidth=.6+rand()*2.4;g.beginPath();for(let x=0;x<=512;x+=16)g.lineTo(x,y+Math.sin(x/512*6.283*k+i)*a);g.stroke()}}),
  floor:tiled(3.2,g=>{g.fillStyle='#dcdcdc';g.fillRect(0,0,512,512);cloud(g,34,.13);speck(g,2600,.1,60,255);g.strokeStyle='rgba(70,74,84,.5)';g.lineWidth=2;g.strokeRect(0,0,512,512)}),
  cloth:tiled(.5,g=>{g.fillStyle='#d2d2d2';g.fillRect(0,0,512,512);for(let y=0;y<512;y+=8)for(let x=0;x<512;x+=8){const v=175+((x+y)/8%2)*50+rand()*26|0;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(x,y,7,7)}}),
  rug:tiled(1,g=>{g.fillStyle='#bdbdbd';g.fillRect(0,0,512,512);speck(g,26000,.35,70,255)}),
  wall:tiled(4,g=>{g.fillStyle='#fbfbfb';g.fillRect(0,0,512,512);cloud(g,16,.06);speck(g,5000,.05,150,255)})};
const SURF={0xc3c7ce:{metalness:.75,roughness:.34},0x17181c:{roughness:.32},0xf6f7f9:{roughness:.42},0xd8b083:{map:TEX.wood,bumpMap:TEX.wood,bumpScale:.004,roughness:.5},0x9aa3ad:{metalness:.85,roughness:.25},0x4e535d:{map:TEX.cloth,bumpMap:TEX.cloth,bumpScale:.01,roughness:.95}};
const mats={},mat=(h,o={})=>{const k=h+JSON.stringify(o);if(!mats[k]){const u={...SURF[h],...o};mats[k]=new T.MeshStandardMaterial({color:c(u.map===TEX.wood?0xf0d3ab:h),roughness:.7,...u})}return mats[k]};
const glow=h=>new T.MeshStandardMaterial({color:c(h),emissive:c(h),emissiveIntensity:1,roughness:.4});
const cube=new T.BoxGeometry(1,1,1),ball=new T.SphereGeometry(1,20,14),tube=new T.CylinderGeometry(1,1,1,24);
function add(geo,m,x,y,z,sx,sy,sz,cast=true,parent=scene){
  const o=new T.Mesh(geo,m.isMaterial?m:mat(m));o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=cast;o.receiveShadow=true;parent.add(o);return o}
// Real objects have soft edges that catch light, so every box gets a small rounded edge.
const boxes={};
function rounded(w,h,d,R){
  const key=[w,h,d,R].map(v=>v.toFixed(3)).join();if(boxes[key])return boxes[key];
  const n=5,g=new T.BoxGeometry(1,1,1,n,n,n),p=g.attributes.position,N=g.attributes.normal,H=[w/2,h/2,d/2],v=[0,0,0],q=[0,0,0];
  for(let i=0;i<p.count;i++){let L=0;for(let a=0;a<3;a++){const t=Math.round((p.array[i*3+a]+.5)*n),e=t<=2?-H[a]+R*t/2:H[a]-R*(n-t)/2;q[a]=Math.max(-H[a]+R,Math.min(H[a]-R,e));v[a]=e-q[a];L+=v[a]*v[a]}
    L=Math.sqrt(L)||1;for(let a=0;a<3;a++){N.array[i*3+a]=v[a]/L;p.array[i*3+a]=q[a]+v[a]/L*R}}
  return boxes[key]=g}
const box=(m,x,y,z,w,h,d,cast,p,R)=>{const s=Math.min(w,h,d),flat=m.isMeshBasicMaterial||m.emissiveMap||s<.025;if(flat)return add(cube,m,x,y+h/2,z,w,h,d,cast,p);return add(rounded(w,h,d,R||Math.min(.022,s*.35)),m,x,y+h/2,z,1,1,1,cast,p)};
const soft=(m,x,y,z,w,h,d,R=.08)=>box(m,x,y,z,w,h,d,true,scene,Math.min(R,Math.min(w,h,d)*.48));
// Joins everything that never moves into one mesh per material: far fewer draw calls, so phones can afford the detail.
function bake(root,skip=new Set()){
  root.updateMatrixWorld(true);const inv=root.matrixWorld.clone().invert(),sets=new Map(),M=new T.Matrix4(),NM=new T.Matrix3(),a=new T.Vector3(),b=new T.Vector3();
  (function walk(o){if(skip.has(o)||o.isInstancedMesh)return;if(o.isMesh){const k=[o.material.uuid,o.castShadow,o.receiveShadow,o.renderOrder].join();sets.has(k)||sets.set(k,[]);sets.get(k).push(o)}o.children.forEach(walk)})(root);
  for(const list of sets.values()){
    let nv=0,ni=0;for(const o of list){nv+=o.geometry.attributes.position.count;ni+=o.geometry.index.count}
    const P=new Float32Array(nv*3),N=new Float32Array(nv*3),U=new Float32Array(nv*2),I=new Uint32Array(ni),m=list[0].material,metres=m.map&&m.map.wrapS===T.RepeatWrapping;let v0=0,i0=0;
    for(const o of list){const g=o.geometry,p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv;M.multiplyMatrices(inv,o.matrixWorld);NM.getNormalMatrix(M);
      for(let i=0;i<p.count;i++){a.fromBufferAttribute(p,i).applyMatrix4(M);b.fromBufferAttribute(n,i).applyMatrix3(NM).normalize();a.toArray(P,(v0+i)*3);b.toArray(N,(v0+i)*3);
        if(metres){const x=Math.abs(b.x),y=Math.abs(b.y),z=Math.abs(b.z);y>=x&&y>=z?(U[(v0+i)*2]=a.x,U[(v0+i)*2+1]=a.z):x>=z?(U[(v0+i)*2]=a.z,U[(v0+i)*2+1]=a.y):(U[(v0+i)*2]=a.x,U[(v0+i)*2+1]=a.y)}
        else{U[(v0+i)*2]=u.getX(i);U[(v0+i)*2+1]=u.getY(i)}}
      for(let i=0;i<g.index.count;i++)I[i0+i]=g.index.array[i]+v0;v0+=p.count;i0+=g.index.count;o.parent.remove(o)}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(N,3));g.setAttribute('uv',new T.BufferAttribute(U,2));g.setIndex(new T.BufferAttribute(I,1));
    const o=new T.Mesh(g,m);o.castShadow=list[0].castShadow;o.receiveShadow=list[0].receiveShadow;o.renderOrder=list[0].renderOrder;root.add(o)}}
const cyl=(m,x,y,z,r,h,cast,p)=>add(tube,m,x,y+h/2,z,r,h,r,cast,p);
const glass=new T.MeshStandardMaterial({color:c(0xbfe3ff),transparent:true,opacity:.17,roughness:.03,metalness:.1,envMapIntensity:2,depthWrite:false});
const pane=(x,y,z,w,h,d)=>{const g=box(glass,x,y,z,w,h,d,false);g.receiveShadow=false;return g};
const INK=0x17181c,WALL=0xf4f2ee,WOOD=0xc99a66;

/* building: x=-10 is the window wall, z=-8 is the light wall, the other two sides are cut away */

const ground=box(new T.MeshStandardMaterial({color:c(0xa3a5ab),roughness:1}),0,-1.02,0,400,.5,400,false);
box(0x4b4d52,0,-.5,0,20.8,.5,16.8);
const floor=box(new T.MeshStandardMaterial({color:c(0xc3c7d1),map:TEX.floor,roughness:.36,metalness:.05}),0,0,0,20.4,.02,16.4,false);
const WH=0xf6f7f9,STEEL=0xc3c7ce,OAK=0xd8b083,H=3.5;
const PL=0xf4f6f8;SURF[PL]={map:TEX.wall,roughness:.9};box(PL,0,0,-8.2,20.8,H,.4);box(WH,0,.02,-7.985,20,.1,.03,false);box(WH,-9.985,.02,0,.03,.1,16,false);
box(WH,-10.2,0,0,.4,.5,16.8);box(WH,-10.2,3,0,.4,.5,16.8);
const WZ=[-5.9,-3.7,-1.5,.7,2.9];box(WH,-10.2,.5,-7.6,.4,2.5,1.2);box(WH,-10.2,.5,6.2,.4,2.5,4.4);
for(const z of[-4.8,-2.6,-.4,1.8])box(WH,-10.2,.5,z,.4,2.5,.12);
const city=canvasTex(1024,256,(g,w,h)=>{const k=g.createLinearGradient(0,0,0,h);k.addColorStop(0,'#8fc2f3');k.addColorStop(.7,'#e4f1fd');k.addColorStop(1,'#f6f4ee');g.fillStyle=k;g.fillRect(0,0,w,h);
  for(let L=0;L<3;L++)for(let x=-20;x<w;){const bw=24+rand()*46,bh=h*(.62-L*.13)*(.45+rand()*.65),v=[205,172,138][L],y=h-bh;g.fillStyle=`rgb(${v-10},${v+4},${v+20})`;g.fillRect(x,y,bw,bh);g.fillStyle=`rgba(255,255,255,${.2+L*.1})`;for(let q=y+7;q<h;q+=9)for(let p=x+4;p<x+bw-5;p+=8)if(rand()>.3)g.fillRect(p,q,4,5);x+=bw+rand()*14}});
const day=new T.MeshBasicMaterial({color:0xffffff,map:city,toneMapped:false}),view1=add(new T.PlaneGeometry(1,1),day,-10.42,1.75,-1.5,11.4,2.6,1,false);view1.rotation.y=Math.PI/2;view1.receiveShadow=false;
for(const z of WZ){for(const y of[.5,2.94])box(0xc3c7ce,-10.02,y,z,.08,.06,2.1,false);pane(-10.1,.5,z,.02,2.5,2.08)}
// Roller blinds: one sheet of fabric per window, unrolled from a tube at the top.
const fabric=new T.MeshStandardMaterial({color:c(0xe6e3dc),emissive:c(0xfff1d6),emissiveIntensity:0,roughness:.95,side:T.DoubleSide,transparent:true,opacity:.94});
const TOP=2.9,DROP=2.36,blinds=WZ.map(z=>{
  const r=cyl(0xf6f7f9,-9.93,TOP-.02,z,.06,2.14);r.rotation.x=Math.PI/2;r.position.y=TOP;for(const q of[-1,1])box(0x9aa3ad,-9.94,TOP-.06,z+q*1.07,.14,.15,.03,false);
  cyl(0x9aa3ad,-9.86,1.5,z+1,.006,1.4,false);
  const cloth=add(cube,fabric,-9.94,TOP,z,.008,.1,2.06),rail=box(0x9aa3ad,-9.94,TOP,z,.03,.035,2.08);return{cloth,rail}});
const roof=box(new T.MeshBasicMaterial({colorWrite:false,depthWrite:false}),0,3.55,0,21.4,.1,17.4);roof.receiveShadow=false; // unseen, but shades the room so sun enters by the windows

/* LED strips: a bright line plus a soft painted halo on the wall or floor behind it */
const halo=canvasTex(128,128,(g,w)=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.35,'rgba(255,255,255,.45)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,w,w)});
const led=(h,o)=>({line:new T.MeshBasicMaterial({color:h,toneMapped:false}),halo:new T.MeshBasicMaterial({color:h,map:halo,transparent:true,opacity:o,depthWrite:false}),o});
const cyan=led(0x1fb4ff,.95),green=led(0x2fd95e,.9),flat=new T.PlaneGeometry(1,1);
function glowAt(m,x,y,z,w,h,face){const p=new T.Mesh(flat,m.halo);p.position.set(x,y,z);p.scale.set(w,h,1);if(face==='floor')p.rotation.x=-Math.PI/2;if(face==='side')p.rotation.y=Math.PI/2;p.renderOrder=1;scene.add(p)}
const strip=(m,x,y,z,w,h,d)=>box(m.line,x,y,z,w,h,d,false);
strip(cyan,.4,2.75,-7.97,5.6,.05,.04);glowAt(cyan,.4,2.55,-7.98,7.5,1.7);
for(const x of[3.4,6.5]){strip(cyan,x,.95,-7.97,.05,2.4,.04);glowAt(cyan,x,2,-7.975,1.5,3.6)}
strip(green,8.2,1.05,-7.97,2.6,.04,.04);glowAt(green,8.3,1.7,-7.975,4.4,3.2);glowAt(green,8.5,.035,-6.3,4,3.6,'floor');
strip(cyan,-9.96,.06,-.6,.04,.05,8.6);glowAt(cyan,-9.2,.036,-.6,3.6,11,'floor');glowAt(cyan,-6.9,.037,-.6,3,5.4,'floor');glowAt(cyan,.2,.036,-5.6,7,3.4,'floor');glowAt(cyan,6.6,.036,1.1,5.4,13,'floor');

/* people, chairs, curved screens */
// Soft contact shadows where things meet the floor.
const shade=new T.MeshBasicMaterial({color:0x10182a,transparent:true,opacity:.42,depthWrite:false,map:canvasTex(128,128,(g,w)=>{g.shadowColor='#fff';g.shadowBlur=26;g.shadowOffsetX=w*2;g.fillStyle='#fff';g.fillRect(30-w*2,30,68,68)})});
function blob(x,z,w,d){const p=new T.Mesh(flat,shade);p.rotation.x=-Math.PI/2;p.position.set(x,.026,z);p.scale.set(w*1.55,d*1.55,1);scene.add(p)}
blob(0,-7.9,21,1.5);blob(-9.9,0,1.5,17);
const SHIRT=[0x2f6fde,0xf4f5f7,0x5b6473,0x1fa36a,0xd9534a],SKIN=[0x8d5b3f,0xd9a27a,0xb87b56,0xf0c4a0],HAIR=[0x1d1a1a,0x3b2a20,0x17181c];
const UP=new T.Vector3(0,1,0),torsoGeo=new T.LatheGeometry([[0,0],[.15,.01],[.158,.08],[.14,.2],[.155,.33],[.175,.43],[.165,.5],[.1,.555],[.05,.575],[0,.58]].map(p=>new T.Vector2(...p)),22),capGeo=new T.SphereGeometry(1,22,14,0,Math.PI*2,0,Math.PI*.56);
function limb(g,m,a,b,r1,r2=r1){const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A),o=new T.Mesh(new T.CylinderGeometry(r2,r1,d.length(),12,1,true),mat(m));o.position.copy(A).add(B).multiplyScalar(.5);o.quaternion.setFromUnitVectors(UP,d.normalize());o.castShadow=o.receiveShadow=true;g.add(o);add(ball,m,...a,r1,r1,r1,false,g);add(ball,m,...b,r2,r2,r2,false,g)}
SHIRT.forEach(h=>SURF[h]={roughness:.92});SKIN.forEach(h=>SURF[h]={roughness:.55});
const joint=(x,y,g)=>{const j=new T.Group();j.position.set(x,y,0);g.add(j);return j};
function person(x,z,ry,n,sit=true){
  const g=new T.Group(),y=sit?.5:.9,s=SHIRT[n%5],k=SKIN[n%4],p=[0x2b303b,0x3d4a63,0x6b6257][n%3],hair=HAIR[n%3],lean=sit?.06:0;
  const t=add(torsoGeo,s,0,y-.02,0,1.08,1,.68,true,g);t.rotation.x=lean;
  limb(g,k,[0,y+.53,lean*.5],[0,y+.64,lean*.6],.048);add(ball,k,0,y+.74,.035,.088,.118,.1,true,g);add(ball,k,0,y+.725,.135,.014,.02,.018,false,g);
  const cap=add(capGeo,hair,0,y+.765,.018,.1,.115,.112,true,g);cap.rotation.x=-.42;if(n%2)add(ball,hair,0,y+.7,-.05,.085,.13,.06,false,g);
  for(const q of[-1,1]){
    if(sit){limb(g,s,[q*.185,y+.48,.01],[q*.235,y+.24,.07],.052,.042);limb(g,s,[q*.235,y+.24,.07],[q*.15,y+.3,.34],.042,.032);limb(g,k,[q*.15,y+.3,.34],[q*.13,y+.3,.42],.03,.034);
      limb(g,p,[q*.085,y+.06,.02],[q*.105,y+.05,.43],.085,.065);limb(g,p,[q*.105,y+.05,.43],[q*.105,.13,.46],.062,.045)}
    else{ // standing people walk, so shoulders, hips and knees are joints
      const arm=joint(q*.185,y+.48,g),leg=joint(q*.085,.94,g),shin=joint(q*.01,-.44,leg);(g.userData.j=g.userData.j||[]).push({q,arm,leg,shin});
      limb(arm,s,[0,0,0],[q*.05,-.26,-.02],.052,.043);limb(arm,s,[q*.05,-.26,-.02],[q*.015,-.43,.13],.042,.033);limb(arm,k,[q*.015,-.43,.13],[q*.005,-.46,.19],.03,.035);
      limb(leg,p,[0,0,0],[q*.01,-.44,.02],.085,.062);limb(shin,p,[0,0,.02],[0,-.38,-.01],.06,.045);box(0xf4f5f7,0,-.48,.04,.095,.08,.25,true,shin,.035)}
    if(sit)box(0xf4f5f7,q*.105,.02,.5,.095,.08,.25,true,g,.035)}
  g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);if(!sit)return g;blob(x+Math.sin(ry)*.15,z+Math.cos(ry)*.15,.8,.8);return g}
const shell=(r,h,a)=>new T.CylinderGeometry(r,r,h,20,1,true,-a,2*a),backGeo=shell(.32,.52,.95),scrGeo=shell(1.25,.42,.42),scrBack=shell(1.27,.46,.435);
const two=(h,r=.6)=>mat(h,{side:T.DoubleSide,roughness:r}),meshBack=mat(0x5d626c,{side:T.DoubleSide,transparent:true,opacity:.85});
function chair(x,z,ry){ // faces +z before turning; the back is at -z
  blob(x,z,.7,.7);const g=new T.Group();box(0x4e535d,0,.42,0,.5,.09,.48,true,g,.04);const b=add(backGeo,meshBack,0,.83,.08,1,1,1,true,g);b.rotation.y=Math.PI;box(STEEL,0,.46,-.25,.05,.3,.04,false,g);
  cyl(STEEL,0,.1,0,.035,.34,false,g);for(let k=0;k<5;k++){const a=k*Math.PI*.4,l=box(STEEL,Math.sin(a)*.14,.07,Math.cos(a)*.14,.045,.035,.3,false,g);l.rotation.y=a;add(ball,INK,Math.sin(a)*.29,.04,Math.cos(a)*.29,.04,.04,.04,false,g)}
  for(const k of[-1,1])box(STEEL,k*.27,.62,.02,.05,.03,.26,false,g);
  g.position.set(x,0,z);g.rotation.y=ry;scene.add(g)}
const chart=canvasTex(256,128,(g,w,h)=>{g.fillStyle='#0a0f1a';g.fillRect(0,0,w,h);g.fillStyle='#35506e';for(let i=0;i<9;i++)g.fillRect(12,14+i*11,30+(i*37)%46,4);for(let i=0;i<20;i++){const b=14+(i*i*7+i*13)%62;g.fillStyle=i%5?'#5ac8ff':'#8df0a8';g.fillRect(108+i*7,110-b,4,b)}g.strokeStyle='#fff';g.beginPath();for(let i=0;i<20;i++)g.lineTo(108+i*7,40+Math.sin(i*.8)*10);g.stroke()});
const people=[],screens=[],leds=[];
function seat(x,z,ry){
  const g=new T.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);chair(x,z,ry);people.push(person(x,z,ry,people.length));
  const m=new T.MeshStandardMaterial({color:0x000000,emissive:0xffffff,emissiveMap:chart,side:T.DoubleSide,roughness:.3});
  add(scrGeo,m,0,1.17,-.17,1,1,1,false,g);add(scrBack,two(0xe9ebef),0,1.17,-.17,1,1,1,true,g);screens.push(m);
  box(STEEL,0,.77,1.14,.06,.3,.05,false,g);box(STEEL,0,.77,1.12,.3,.02,.2,false,g);box(0x3b404a,0,.77,.68,.5,.025,.17,false,g);box(0x9fd9e8,0,.795,.68,.46,.01,.13,false,g);box(INK,.38,.77,.7,.07,.03,.11,false,g);
  {const q=people.length,mug=[0xf4f5f7,0x2f6fde,0xf6bb45][q%3];if(q%3){cyl(mug,-.42,.77,.95,.04,.1,true,g);cyl(0x3a2417,-.42,.865,.95,.034,.008,false,g)}else{box(0x2f4a74,-.4,.77,.86,.17,.025,.24,false,g).rotation.y=.25;box(0xffffff,-.38,.795,.87,.15,.008,.21,false,g).rotation.y=.05}if(q%4===1)box(0x20242c,.42,.77,.98,.075,.01,.15,false,g).rotation.y=-.2}
  const l=glow(0x00a05a);add(ball,l,-.52,.79,.62,.045,.03,.045,false,g);leds.push(l)}
const desk=(x,z,w,d)=>{blob(x,z,w*.9,d*.9);box(WH,x,.71,z,w,.06,d);for(const a of[-1,1]){const lx=w>d?a*(w/2-.15):0,lz=w>d?0:a*(d/2-.15);box(STEEL,x+lx,.04,z+lz,.08,.68,.08);box(STEEL,x+lx,.02,z+lz,w>d?.08:w*.8,.04,w>d?d*.8:.08)}};
for(let k=0;k<5;k++){const z=-2.9+k*2;desk(6.6,z,2.3,1.96);seat(5.15,z,Math.PI/2);seat(8.05,z,-Math.PI/2);box(0xd9f3ff,6.6,.77,z,.04,.3,1.7,false)}
desk(-8.9,2.7,1.2,1.9);seat(-7.95,2.7,-Math.PI/2);
desk(2.2,1.5,1,2.6);desk(.75,3.3,3.9,1);seat(3.15,1.2,-Math.PI/2);
for(const x of[-.5,.5,1.5]){cyl(0x4e535d,x,.66,4.35,.2,.07);for(let k=0;k<4;k++){const a=Math.PI*(.25+k*.5),l=cyl(INK,x+Math.sin(a)*.17,.02,4.35+Math.cos(a)*.17,.018,.66,false);l.rotation.set(Math.cos(a)*-.12,0,Math.sin(a)*.12)}}
const order=[9,2,5,11,0,7,4,10,3,8,1,6]; // seats fill up scattered, as in a real office

/* plants: every leaf is one instance of the same shape */
const leaf=new T.Shape();leaf.moveTo(0,0);leaf.bezierCurveTo(.55,.05,.55,.65,0,1);leaf.bezierCurveTo(-.55,.65,-.55,.05,0,0);
const leafGeo=new T.ShapeGeometry(leaf,6);{const p=leafGeo.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,-Math.abs(p.getX(i))*.35-p.getY(i)**2*.3);leafGeo.computeVertexNormals()}
const leaves=[],tmp=new T.Object3D(),rnd=(()=>{let s=7;return()=>(s=s*16807%2147483647)/2147483647})();
const putLeaf=(x,y,z,yaw,pitch,w,h)=>{tmp.position.set(x,y,z);tmp.rotation.set(pitch,yaw,0,'YXZ');tmp.scale.set(w,h,h);tmp.updateMatrix();leaves.push(tmp.matrix.clone())};
function bush(x,y,z,h,n=16){for(let k=0;k<n;k++){const a=k*2.4,q=.25+.75*k/n,r=h*.3*(1.15-q*.6);putLeaf(x+Math.sin(a)*r*.6,y+h*q*.75,z+Math.cos(a)*r*.6,a,.55+rnd()*.7,h*.34,h*.4);if(k%3===0){const s=box(0x3f7a45,x+Math.sin(a)*r*.3,y,z+Math.cos(a)*r*.3,.025,h*q*.75,.025,false);s.rotation.set(Math.cos(a)*.15,0,-Math.sin(a)*.15)}}}
const potGeo=new T.LatheGeometry([[0,0],[.2,0],[.23,.03],[.3,.44],[.31,.5],[.285,.5],[.27,.46]].map(p=>new T.Vector2(...p)),28);
const spikes=(x,y,z,h)=>{for(let k=0;k<9;k++)putLeaf(x+(rnd()-.5)*.35,y,z+(rnd()-.5)*.2,rnd()*6,(rnd()-.5)*.25,.13,h*(.7+rnd()*.4))};
const hang=(x,y,z)=>{for(let k=0;k<9;k++)putLeaf(x+(rnd()-.5)*.3,y-k*.09*rnd()*1.6,z+.05+rnd()*.18,rnd()*2-1,2.4+rnd()*.5,.16,.24)};
const pot=(x,z,h,n)=>{blob(x,z,.75,.75);add(potGeo,0xffffff,x,.02,z,1,1,1);cyl(0x3a2c22,x,.5,z,.27,.02,false);bush(x,.5,z,h,n)};
pot(-9.2,-2.6,1.7,18);pot(-3.4,-2.9,1.5);pot(-9.3,3.95,1.2,12);pot(4.1,7.1,1.2,14);pot(9.3,7.2,1.4);

/* glass meeting room */
const gm=[-7.1,-5.5];pane(-4.4,.02,-6.4,.06,2.5,2.8);pane(-4.4,.02,-3.77,.06,2.5,.74);box(STEEL,-4.4,.02,-5.02,.07,2.5,.05);box(STEEL,-4.4,.02,-4.12,.07,2.5,.05);const slide=pane(-4.33,.04,-4.57,.03,2.42,.88);pane(-7.1,.02,-3.4,5.4,2.5,.06);
for(const z of[-7.8,-3.4])box(STEEL,-4.4,.02,z,.09,2.55,.09);box(STEEL,-4.4,2.52,-5.6,.09,.07,4.4);box(STEEL,-7.1,2.52,-3.4,5.4,.07,.09);box(STEEL,-9.8,.02,-3.4,.09,2.55,.09);
blob(gm[0],gm[1],2.6,1.2);for(const[dx,dz]of[[-.7,.3],[.7,-.3]]){box(0x9aa3ad,gm[0]+dx,.77,gm[1]+dz,.36,.018,.25,false);const u=box(0x2a2e37,gm[0]+dx,.78,gm[1]+dz-Math.sign(dz)*.16,.36,.24,.015,false);u.rotation.x=-Math.sign(dz)*.3}box(OAK,gm[0],.71,gm[1],2.8,.06,1.2,true,scene,.028);box(STEEL,gm[0],.02,gm[1],1.2,.69,.12);
const guests=[];[[-7.8,-4.55,1],[-6.4,-4.55,1],[-7.8,-6.45,0],[-6.4,-6.45,0]].forEach(([x,z,b],i)=>{chair(x,z,b?Math.PI:0);guests.push(person(x,z,b?Math.PI:0,i+1))});
box(INK,gm[0],1.15,-7.95,2.9,1.45,.07);const tv=glow(0x0a5cff);box(tv,gm[0],1.2,-7.91,2.8,1.35,.02,false);box(INK,gm[0],2.66,-7.88,.4,.1,.12,false);
box(INK,-4.34,1.2,-3.9,.06,.4,.5);const door=glow(0x00a05a);box(door,-4.3,1.24,-3.9,.03,.32,.42,false);

/* live wall display and the small model of the office in front of it */
const dash=document.createElement('canvas');dash.width=640;dash.height=340;const dashT=new T.CanvasTexture(dash);dashT.encoding=T.sRGBEncoding;
box(INK,-7.6,.85,-.7,.1,2,3.8);box(STEEL,-7.6,.02,-.7,.5,.85,1.6);
{const p=new T.Mesh(flat,new T.MeshBasicMaterial({map:dashT,toneMapped:false}));p.position.set(-7.54,1.85,-.7);p.scale.set(3.65,1.88,1);p.rotation.y=Math.PI/2;scene.add(p)}
box(WH,-5.3,.42,-.7,1.1,.06,1.6);box(STEEL,-5.3,.02,-.7,.3,.4,.6);
const twin=[0,1,2,3].map(i=>{const m=glow(COL[i]);m.transparent=true;m.opacity=.85;box(m,-5.3+[-.22,.24,.24,-.22][i],.5,-.7+[-.35,-.4,.32,.36][i],[.36,.36,.36,.36][i],[.14,.22,.12,.18][i],[.6,.5,.7,.6][i],false);return m});

/* light wall: rack, meter, sofa, pantry, plants */
const HUB=new T.Vector3(-3.3,2.3,-7.4);box(INK,-3.3,.02,-7.4,.95,2.2,.85);const rack=[];for(let k=0;k<7;k++){const m=glow(COL[k%4]);box(m,-3.3,.32+k*.26,-6.96,.7,.05,.01,false);rack.push(m)}
box(STEEL,-2.35,1.3,-7.93,.5,.7,.12);const meter=glow(0x35c8ff);box(meter,-2.35,1.62,-7.86,.36,.2,.02,false);
blob(.3,-7.4,4.2,1);blob(-3.3,-7.2,1,1);blob(-7.6,-.7,.6,1.7);blob(-5.3,-.7,.8,1);blob(-8.6,7,1.8,1.5);blob(-9.6,5.4,.8,2);blob(-3.7,4.6,.8,.3);box(WH,.3,.02,-7.55,4.2,.8,.7);box(OAK,.3,.82,-7.55,4.3,.05,.78);
box(INK,.6,1.1,-7.6,1.7,.75,.06);box(new T.MeshStandardMaterial({color:0x000000,emissive:0xffffff,emissiveMap:chart}),.6,1.14,-7.56,1.62,.67,.02,false);box(STEEL,.6,.87,-7.6,.4,.25,.1,false);
bush(-1.5,.85,-7.55,.95,14);spikes(2.1,.87,-7.55,.7);
const SOFA=0x7f93ad,CUSH=0x98aac1;for(const q of[SOFA,CUSH,0xe7b04a,0xeef1f5])SURF[q]={map:TEX.cloth,bumpMap:TEX.cloth,bumpScale:.012,roughness:.97};SURF[0xb9c4d6]={map:TEX.rug,bumpMap:TEX.rug,bumpScale:.03,roughness:1};
box(0xb9c4d6,.3,.02,-5.35,4.6,.025,2.6,false);blob(.3,-6.1,3.9,1.2);
soft(SOFA,.3,.16,-6.1,3.8,.24,1.05,.07);soft(SOFA,.3,.2,-6.58,3.8,.72,.24,.1);for(const x of[-1.6,2.2])soft(SOFA,x,.18,-6.1,.22,.52,1.05,.09);
for(let k=0;k<3;k++){soft(CUSH,-.86+k*1.16,.38,-5.98,1.14,.17,.84,.07);const b=soft(CUSH,-.86+k*1.16,.52,-6.36,1.1,.44,.2,.09);b.rotation.x=-.14}
{const a=soft(0xe7b04a,-1.2,.56,-6.05,.42,.4,.15,.07);a.rotation.set(-.35,.3,.1);const b=soft(0xeef1f5,1.85,.56,-6.05,.4,.38,.15,.07);b.rotation.set(-.35,-.35,-.08)}
for(const x of[-1.5,2.1])for(const z of[-6.5,-5.7])cyl(0x17181c,x,.02,z,.025,.16,false);
cyl(OAK,.3,.36,-4.75,.5,.04);cyl(0x17181c,.3,.04,-4.75,.03,.33,false);cyl(0x17181c,.3,.04,-4.75,.26,.02,false);blob(.3,-4.75,.8,.8);box(0xffffff,.18,.4,-4.7,.24,.02,.3,false).rotation.y=.4;cyl(0xffffff,.52,.4,-4.85,.04,.08,false);
blob(4.95,-7.3,3.1,1);box(OAK,4.95,2.05,-7.8,2.6,.05,.32);for(let k=0;k<7;k++)cyl([0xffffff,0x2f6fde,0xf6bb45][k%3],3.85+k*.36,2.1,-7.8,.05,.11+(k%2)*.06,false);box(OAK,4.95,.02,-7.5,3.1,.86,.75);for(let k=0;k<3;k++)box(0x17181c,4.18+k*.78,.08,-7.122,.012,.76,.01,false);box(WH,4.95,.88,-7.5,3.2,.05,.82);for(let k=0;k<4;k++)box(INK,3.75+k*.78,.45,-7.11,.03,.26,.02,false);box(0x8b6a45,4.95,.06,-7.115,.015,.78,.01,false);
box(0x2a2e37,3.85,.93,-7.5,.55,.85,.55);box(0x35c8ff,3.85,1.52,-7.21,.34,.12,.02,false);cyl(0xffffff,3.85,1,-7.2,.05,.1,false);box(INK,3.85,.94,-7.18,.4,.04,.2,false);
box(0x9aa3ad,5.1,.91,-7.45,.75,.03,.46,false);cyl(0x9aa3ad,5.1,.93,-7.72,.025,.42,false);box(0x9aa3ad,5.1,1.32,-7.6,.04,.04,.28,false);cyl(0x9fd9e8,6.05,.93,-7.5,.17,.55);
const valve=glow(0x00a05a);add(ball,valve,5.35,.3,-7.08,.1,.1,.06,false);
const puddle=cyl(new T.MeshStandardMaterial({color:c(0x2f8dff),roughness:.05,metalness:.2,transparent:true,opacity:.85}),5.1,.04,-6.4,1.05,.015,false);puddle.scale.z=.7;
blob(8.25,-7.3,3.1,1);blob(9.65,-5.6,.7,2);box(OAK,8.25,.02,-7.5,3.1,.9,.8);box(0x3a2c22,8.25,.915,-7.5,2.9,.02,.6,false);for(let k=0;k<4;k++)spikes(7.05+k*.45,.92,-7.45,.95);bush(9.2,.9,-7.35,1.25,16);box(INK,8.2,2.85,-7.8,2.6,.03,.1);for(let k=0;k<9;k++)hang(7.05+k*.29,2.84,-7.82);
[0x00a05a,0x0a5cff,0xffb400].forEach((h,i)=>{cyl(0xeef0f3,9.65,.02,-6.3+i*.68,.26,.72);cyl(h,9.65,.74,-6.3+i*.68,.27,.06)});
box(STEEL,-3.6,.02,-1.2,.4,.03,.4);cyl(STEEL,-3.6,.02,-1.2,.03,1.45);box(0xffffff,-3.6,1.45,-1.2,.3,.34,.14);const air=glow(0x00a05a);box(air,-3.6,1.55,-1.12,.18,.16,.02,false);

/* entrance, lockers, air handler */
box(INK,-.95,.77,3.4,.3,.03,.24,false);box(INK,-.95,.8,3.4,.34,.26,.04,false);const scan=glow(0x2f6be8);box(scan,-.95,.825,3.425,.29,.21,.01,false);
box(0x4b4d52,.6,-.5,9.6,3.6,.5,2.4);box(0xdfe3ea,.6,0,9.6,3.5,.02,2.3,false);
for(const x of[-.6,.6,1.8])box(STEEL,x,.02,7.1,.2,.98,1.1);const gate=glow(0x00a05a);const wings=[-1,1].map(q=>add(cube,gate,q*.24,.7,7.1,.47,.36,.04,false));box(gate,1.2,.52,7.1,.95,.36,.04,false);
for(let i=0;i<3;i++)for(let j=0;j<3;j++){box([WH,OAK][(i+j)%2],-9.65,.04+j*.66,4.75+i*.62,.6,.63,.6);box(INK,-9.34,.35+j*.66,4.95+i*.62,.02,.1,.05,false)}
/* wayfinding: live map on the kiosk, moving arrows and signs on the floor */
blob(-3.7,4.55,1.3,.5);box(WH,-3.7,.02,4.5,1.3,.06,.55);box(INK,-3.7,.06,4.55,1.14,2.14,.12,true,scene,.04);
const mapC=document.createElement('canvas');mapC.width=512;mapC.height=896;const mapT=new T.CanvasTexture(mapC);mapT.encoding=T.sRGBEncoding;mapT.anisotropy=renderer.capabilities.getMaxAnisotropy();
const kiosk=new T.MeshBasicMaterial({map:mapT,toneMapped:false});{const p=add(flat,kiosk,-3.7,1.17,4.615,1.06,1.86,1,false);p.receiveShadow=false}
const WAY=[{h:'#2f6be8',p:[[-3.7,5.6],[-2.2,5.6],[-2.2,-4.57],[-4.2,-4.57]]},{h:'#ef6262',p:[[-2.2,5.75],[4.25,5.75],[4.25,1.1]]},{h:'#f6bb45',p:[[-2.2,5.3],[3.9,5.3],[3.9,-5.4]]}];
WAY.forEach(w=>w.len=w.p.reduce((a,q,k)=>k?a+Math.hypot(q[0]-w.p[k-1][0],q[1]-w.p[k-1][1]):0,0));WAY[1].len+=1.5;WAY[2].len+=1.5; // these two start at the end of the first bend
const F2='px Figtree,"Noto Sans Thai",sans-serif';
const FREE='#35b981',BUSY='#ef6262',SOON='#f6bb45',roomNow=r=>r==='used'?['In use',BUSY]:r==='soon'?['Starting soon',SOON]:['Free now',FREE];
const rr=(g,x,y,w,h,r)=>{g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()};
const ICONS=[(g)=>{g.strokeRect(-13,-10,26,16);g.beginPath();g.moveTo(0,6);g.lineTo(0,13);g.moveTo(-8,13);g.lineTo(8,13);g.stroke()},g=>{g.beginPath();g.moveTo(-14,-3);g.lineTo(14,-3);g.moveTo(-11,-3);g.lineTo(-11,12);g.moveTo(11,-3);g.lineTo(11,12);g.stroke();g.strokeRect(-6,-14,12,8)},g=>{g.strokeRect(-11,-7,16,16);g.beginPath();g.arc(6,1,5,-1.5,1.5);g.moveTo(-6,-12);g.lineTo(-6,-15);g.moveTo(1,-12);g.lineTo(1,-15);g.stroke()}];
const icon=(g,k,x,y,z=1,h='#fff')=>{g.save();g.translate(x,y);g.scale(z,z);g.strokeStyle=h;g.lineWidth=3;g.lineJoin=g.lineCap='round';ICONS[k](g);g.restore()};
function drawMap(){
  const g=mapC.getContext('2d'),t=S.t,i=S.sim,X=x=>24+(x+10)*23.2,Z=z=>190+(z+8)*23.2,[rt,rc]=roomNow(i.room),free=12-i.people;
  g.fillStyle='#0f1c38';g.fillRect(0,0,512,896);g.fillStyle='#fff';g.font='800 44'+F2;g.fillText(t('Where to?'),28,72);g.font='600 24'+F2;g.fillStyle='#a9c0e6';g.fillText(t('Updated {0}',String(i.hour).padStart(2,'0')+':00'),28,116);
  icon(g,0,-99,-99);rr(g,14,150,484,440,26);g.fillStyle='#eaf2ff';g.fill();
  const zone=(x,z,w,d,h,a=1)=>{g.globalAlpha=a;rr(g,X(x),Z(z),w*23.2,d*23.2,8);g.fillStyle=h;g.fill();g.globalAlpha=1};
  zone(-9.8,-7.8,5.4,4.4,rc,.85);zone(3.4,-7.8,6.4,1.5,'#f6bb45',.9);zone(-1.8,-7,4.2,1.6,'#b6c8e6');zone(-1.2,2.8,3.9,1,'#b6c8e6');
  for(let k=0;k<5;k++)for(const q of[0,1])zone(5.5+q*1.25,-3.7+k*2,1.05,1.6,people[k*2+q].userData.here?BUSY:FREE);
  for(const w of WAY){g.beginPath();w.p.forEach(q=>g.lineTo(X(q[0]),Z(q[1])));g.strokeStyle=w.h;g.lineWidth=7;g.lineJoin=g.lineCap='round';g.setLineDash([12,14]);g.lineDashOffset=-clock*40%26;g.stroke();g.setLineDash([])}
  icon(g,0,X(-7.1),Z(-5.6),1.25);icon(g,2,X(6.6),Z(-7),.95,'#5a3d00');
  const px=X(-3.7),pz=Z(4.7),q=(clock*.8)%1;g.beginPath();g.arc(px,pz,10+q*22,0,7);g.fillStyle='rgba(47,107,232,'+(.45*(1-q))+')';g.fill();g.beginPath();g.arc(px,pz,10,0,7);g.fillStyle='#2f6be8';g.fill();g.lineWidth=4;g.strokeStyle='#fff';g.stroke();
  g.font='700 22'+F2;g.fillStyle='#14233f';g.textAlign='center';g.fillText(t('You are here'),px,pz+42);g.textAlign='left';
  [[t('Meeting room'),t(rt),rc],[t('Workstations'),t('{0} free',free),free?FREE:BUSY],[t('Pantry'),t(i.leak?'Closed: water leak':'Open'),i.leak?BUSY:FREE]].forEach((r,k)=>{const y=612+k*92;rr(g,14,y,484,80,18);g.fillStyle='#1c2d52';g.fill();rr(g,26,y+12,56,56,14);g.fillStyle=WAY[k].h;g.fill();icon(g,k,54,y+40,1.15);
    g.fillStyle='#fff';g.font='700 28'+F2;g.fillText(r[0],98,y+36);g.fillStyle=r[2];g.font='600 23'+F2;g.fillText(r[1],98,y+66);g.textAlign='right';g.fillStyle='#fff';g.font='800 30'+F2;g.fillText(t('{0} m',Math.round(WAY[k].len)),480,y+50);g.textAlign='left'});
  mapT.needsUpdate=true}
// floor signs: text is repainted when the language changes
const signs=[['Meeting room',0,-.8,-3.35],['Workstations',1,2.6,4.7],['Pantry',2,5.3,-5.35],['Welcome',-1,.6,9.35]].map(([k,i,x,z])=>{const v=document.createElement('canvas');v.width=512;v.height=160;const tx=new T.CanvasTexture(v);tx.encoding=T.sRGBEncoding;tx.anisotropy=renderer.capabilities.getMaxAnisotropy();
  const p=new T.Mesh(flat,new T.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false,toneMapped:false}));p.rotation.x=-Math.PI/2;p.position.set(x,.05,z);p.scale.set(2.3,.72,1);p.renderOrder=2;return{k,i,v,tx,p}});
function drawSigns(){for(const q of signs){const g=q.v.getContext('2d');g.clearRect(0,0,512,160);rr(g,6,6,500,148,40);g.fillStyle=q.i<0?'#16233f':WAY[q.i].h;g.fill();g.fillStyle='#fff';g.textBaseline='middle';if(q.i<0){g.textAlign='center';g.font='800 72'+F2;g.fillText(S.t(q.k),256,84)}else{g.textAlign='left';icon(g,q.i,76,82,2.5);g.font='800 '+(S.t(q.k).length>9?54:64)+F2;g.fillText(S.t(q.k),140,84)}q.tx.needsUpdate=true}}
const ahu=new T.Group();ahu.position.set(-8.6,.02,7);scene.add(ahu);box(STEEL,0,.08,0,1.7,1.3,1.4,true,ahu);
const fan=new T.Group();fan.position.set(0,.74,.72);ahu.add(fan);add(tube,INK,0,.74,.7,.5,.03,.5,false,ahu).rotation.x=Math.PI/2;
for(let k=0;k<4;k++){const b=box(0xffffff,0,0,0,.13,.42,.03,false,fan);b.position.set(-Math.sin(k*Math.PI/2)*.23,Math.cos(k*Math.PI/2)*.23,.03);b.rotation.z=k*Math.PI/2}
const beacon=glow(0xe6261f);add(ball,beacon,.6,1.48,0,.12,.12,.12,false,ahu);
{const m=[0x2f8a4c,0x3f9d57,0x276f41].map(h=>two(h,.55));m.forEach((q,j)=>{const own=leaves.filter((_,k)=>k%3===j),I=new T.InstancedMesh(leafGeo,q,own.length);own.forEach((x,k)=>I.setMatrixAt(k,x));I.castShadow=I.receiveShadow=true;I.frustumCulled=false;scene.add(I)})}

/* ceiling fittings */
const lamp=glow(0xffffff),lampM=glow(0xffffff);
const pend=(m,x,z,w,d)=>{box(m,x,2.66,z,w,.04,d,false);box(WH,x,2.7,z,w+.03,.05,d+.03,false);for(const a of[-1,1])box(STEEL,x+(w>d?a*w*.4:0),2.75,z+(w>d?0:a*d*.4),.012,.75,.012,false)};
pend(lamp,6.6,-1.4,.14,3.6);pend(lamp,6.6,3.6,.14,3.6);pend(lamp,.8,2.4,2.8,.14);pend(lampM,gm[0],gm[1],2.4,.14);
const vents=[[2.4,-2.6],[-1.4,-2.6]];for(const[x,z]of vents){box(WH,x,3.2,z,1,.14,1,false);box(0x7b8596,x,3.18,z,.75,.03,.75,false)}
const puffM=new T.MeshBasicMaterial({color:0x35c8ff,transparent:true,opacity:.55}),puffs=[...Array(36)].map((_,k)=>{const v=vents[k%2],p=add(ball,puffM,v[0]+Math.sin(k*2.4)*.36,3,v[1]+Math.cos(k*2.4)*.36,.04,.11,.04,false);p.receiveShadow=false;p.userData.o=(k*.618)%1;return p});
box(WH,.1,3.3,5.4,.45,.12,.45,false);

/* light */
{const st=new T.Scene(),B=(v,x,y,z,w,h,d)=>{const q=new T.Mesh(cube,new T.MeshBasicMaterial({color:new T.Color(v,v*1.01,v*1.04)}));q.position.set(x,y,z);q.scale.set(w,h,d);st.add(q)};
const room=new T.Mesh(cube,new T.MeshBasicMaterial({color:new T.Color(.5,.52,.56),side:T.BackSide}));room.scale.set(20,10,20);st.add(room);B(.28,0,-4.9,0,20,.1,20);
B(7,-9.8,1,0,.1,5,13);B(5,0,4.8,-3,9,.1,1.2);B(5,0,4.8,3,9,.1,1.2);B(1.6,9.8,1,0,.1,4,8);
const pm=new T.PMREMGenerator(renderer);scene.environment=pm.fromScene(st,.025).texture;pm.dispose()}
const hemi=new T.HemisphereLight(0xf4f8ff,0xc9ccd4,.8);scene.add(hemi);
const sun=new T.DirectionalLight(0xffffff,3);sun.castShadow=true;sun.shadow.mapSize.setScalar(matchMedia('(pointer:coarse)').matches?2048:4096);sun.shadow.normalBias=.03;sun.shadow.bias=-.0004;
Object.assign(sun.shadow.camera,{left:-17,right:17,top:14,bottom:-14,near:1,far:70});scene.add(sun,sun.target);
const spot=new T.SpotLight(0xffffff,1,24,1.2,.8,1.2);spot.position.set(3.6,3.5,.6);spot.target.position.set(3.6,0,.6);spot.castShadow=true;spot.shadow.mapSize.set(1024,1024);spot.shadow.radius=5;spot.shadow.normalBias=.03;spot.shadow.camera.near=.4;scene.add(spot,spot.target);
const point=(x,y,z,d,h=0xffffff)=>{const p=new T.PointLight(h,1,d,1.6);p.position.set(x,y,z);scene.add(p);return p};
const pA=point(6.6,2.4,-1,8),pB=point(-3,2.6,3,9),pM=point(-7,2.4,-5.4,6),pL=point(.5,2.2,-7,8,0x35c8ff),pG=point(8.3,1.9,-6.9,6,0x3fe06a);

/* Visitors. Each actor has a script: [x,z] walks there, {till,face,say,act} waits until that second. The whole visit repeats. */
const PACE=1.4,LOOP=52,N_=Math.PI;
function actor(n,start,from,steps,o={}){
  const g=person(from[0],from[1],N_,n,false);{const b=new T.Mesh(flat,shade);b.rotation.x=-Math.PI/2;b.position.y=.032;b.scale.set(1.1,1.1,1);g.add(b)}
  if(o.pass){const a=g.userData.j[0].arm;box(0xffffff,0,-.45,.25,.1,.15,.012,false,a);box(0x17181c,0,-.41,.258,.06,.06,.012,false,a);box(0x2f6be8,0,1.22,.122,.08,.11,.012,false,g)}
  g.traverse(q=>{if(q.isMesh)q.castShadow=false}); // they carry a soft shadow with them; redrawing the big shadow map every frame would be slow
  const js=g.userData.j;bake(g,new Set(js.flatMap(q=>[q.arm,q.leg])));for(const q of js){bake(q.arm);bake(q.leg,new Set([q.shin]));bake(q.shin)}
  let t=start,[x,z]=from,h=N_,d=0;const seg=steps.map(s=>{let q;if(Array.isArray(s)){const dx=s[0]-x,dz=s[1]-z,L=Math.hypot(dx,dz);h=Math.atan2(dx,dz);q={t0:t,t1:t+L/PACE,x,z,dx,dz,h,d,L};x=s[0];z=s[1];d+=L;t=q.t1}else{h=s.face===undefined?h:s.face;q={...s,t0:t,t1:Math.max(t,s.till),x,z,dx:0,dz:0,h,d,L:0};t=q.t1}return q});
  return{g,seg,start,end:t,o,on:false}}
const WALK=[[-2.2,3.2],[-2.2,-4.57],[-4.4,-4.57]];
const cast=[
  actor(2,0,[0,10.4],[[0,6.2],[-.95,4.3],{till:7.4,face:N_,say:'Scanning QR pass',act:'scan'},{till:9,face:N_,say:'Pass is valid',act:'scan'},{till:18,face:N_,say:'Host notified'},{till:21.2,face:-1.2},[-1.9,4],...WALK,[-6,-4.55]],{pass:1,seat:1}),
  actor(9,9,[8.65,5.1],[{till:10.6,off:1,say:'Your visitor has arrived'},[8.75,6.4],[3.4,6.35],[0,5.6],[-1.9,5],{till:20.4,face:1.9,say:'Welcome',act:'wave'},[-2.2,3.6],[-2.2,-4.3],[-3.3,-5.45],{till:32,face:.6,say:'This way, please',act:'wave'},[-2.2,-3.4],[4.1,-3.3],[4.1,6.35],[8.75,6.4],[8.65,5.1]],{host:1}),
  actor(4,18.5,[0,10.4],[[0,6.2],[-.95,4.3],{till:25,face:N_,say:'Scanning QR pass',act:'scan'},{till:26.4,face:N_,say:'Pass is valid',act:'scan'},[-2.2,5.5],[-3.7,5.4],{till:33,face:N_,say:'Choosing a route',act:'scan'},[-2.5,5.2],...WALK,[-5.1,-4.8],[-5.2,-6.5],[-6,-6.5]],{pass:1,seat:3}),
  actor(3,27,[0,10.4],[[0,6.2],[-.95,4.3],{till:35,face:N_,say:'Delivering a parcel',act:'carry'},[0,6.2],[0,10.4]],{parcel:35})];
const box1=g=>{const b=new T.Group();box(0xb98a55,0,0,0,.4,.28,.3,false,b);box(0xe7d3b0,0,.281,0,.07,.004,.3,false,b);g.add(b);return b},carried=box1(cast[3].g),left=box1(scene);carried.position.set(0,1.08,.36);left.position.set(-.35,.77,3.3);
const say=cast.map(()=>{const e=document.createElement('div');e.className='say';e.setAttribute('aria-hidden','true');return e});
let seatKey='',inside=0;
function visit(dt){
  const t=!expect?-1:still.matches?6:(clock-t0)%LOOP,near=[];let host=false,n=0;const seated={};
  cast.forEach((a,k)=>{
    const s=t<0?null:a.seg.find(q=>t>=q.t0&&t<q.t1),e=say[k],g=a.g;g.visible=!!s&&!s.off;if(a.o.seat&&(seated[a.o.seat]=t>=a.end&&t<LOOP-1))n++;
    const show=s&&s.say&&(S.line<0||S.line===3);e.hidden=!show;if(!s){a.on=false;return}
    const f=(t-s.t0)/(s.t1-s.t0||1),x=s.x+s.dx*f,z=s.z+s.dz*f,walk=s.L>0,ph=(s.d+s.L*f)/1.35*Math.PI*2;
    if(show){const w=S.t(s.say);if(e.textContent!==w)e.textContent=w;v.set(x,s.off?1.55:1.95,z).project(camera);e.style.transform=`translate(${((v.x+1)*stage.clientWidth/2).toFixed(1)}px,${((1-v.y)*stage.clientHeight/2).toFixed(1)}px) translate(-50%,-100%)`}
    if(s.off)return;if(a.o.host)host=true;else if(z<7.1)n++;near.push([x,z]); // past the gate counts as inside; the host is already in the staff figure
    g.position.set(x,walk?Math.abs(Math.cos(ph))*.025:0,z);const turn=Math.atan2(Math.sin(s.h-g.rotation.y),Math.cos(s.h-g.rotation.y));g.rotation.y+=a.on?turn*(1-Math.exp(-dt*9)):turn;
    const e0=a.o.host?1:Math.min(1,(t-a.start)/.4+.01),e1=a.o.parcel?Math.min(1,(a.end-t)/.4+.01):1;g.scale.setScalar(Math.min(e0,e1));
    const ease=a.on?1-Math.exp(-dt*10):1,to=(j,w)=>j.rotation.x+=(w-j.rotation.x)*ease,carry=a.o.parcel&&t<a.o.parcel-1;
    for(const{q,arm,leg,shin}of g.userData.j){const p=ph+(q>0?Math.PI:0),w=walk?Math.sin(p):0;to(leg,-w*.48);to(shin,walk?.08+Math.max(0,Math.cos(p))*.8:0);
      to(arm,carry?-.55:s.act==='scan'&&q<0?-.85:s.act==='wave'&&q<0?-1.7+Math.sin(clock*7)*.18:w*.42)}
    a.on=true});
  if(n!==inside)count(inside=n);
  carried.visible=t<34;left.visible=t>=34;
  people[order[0]].visible=S.sim.people>0&&!host;for(const k of[1,3])guests[k].visible=S.sim.room==='used'||!!seated[k];
  const key=[host,seated[1],seated[3]].join();if(key!==seatKey){seatKey=key;renderer.shadowMap.needsUpdate=true}
  const by=(x,z,r)=>near.some(q=>Math.hypot(q[0]-x,q[1]-z)<r),glide=(o,p,w)=>o[p]+=(w-o[p])*(1-Math.exp(-dt*7));
  const open=by(0,7.1,1.6);wings.forEach((w,k)=>{const q=k?1:-1;glide(w.scale,'x',open?.05:.47);w.position.x=q*(.475-w.scale.x/2)});
  glide(slide.position,'z',by(-4.4,-4.57,1.45)?-5.5:-4.57);
  const act=cast.map(a=>t<0?null:a.seg.find(q=>t>=q.t0&&t<q.t1)).find(q=>q&&q.x===-.95&&q.say);paint(scan,act&&act.say==='Pass is valid'?0x35b981:0x2f6be8,act&&act.say==='Scanning QR pass'?.7+Math.sin(clock*9)*.5:.8)}

for(const g of[...people,...guests,fan])bake(g);bake(ahu,new Set([fan]));
bake(scene,new Set([...people,...guests,...cast.map(a=>a.g),left,ahu,puddle,slide,...wings,...puffs,...blinds.flatMap(b=>[b.cloth,b.rail])]));
for(const q of signs)scene.add(q.p);
const chev=canvasTex(64,64,g=>{g.strokeStyle='#fff';g.lineWidth=13;g.lineJoin='round';g.lineCap='round';g.beginPath();g.moveTo(20,12);g.lineTo(42,32);g.lineTo(20,52);g.stroke()});chev.wrapS=T.RepeatWrapping;
for(const w of WAY){ // arrows: one flat strip per leg, all sharing a texture that slides forward
  const P=[],U=[],I=[];let u=0;for(let k=1;k<w.p.length;k++){let[a,b]=[w.p[k-1],w.p[k]];const L=Math.hypot(b[0]-a[0],b[1]-a[1]),x=(b[0]-a[0])/L,z=(b[1]-a[1])/L,m=.17,n=P.length/3;for(const[e,q]of[[0,-1],[0,1],[1,-1],[1,1]]){const d=e?L-(k<w.p.length-1?m:0):(k>1?m:0);P.push(a[0]+x*d-z*q*m,.047,a[1]+z*d+x*q*m);U.push(u+d/.42,q<0?0:1)}I.push(n,n+1,n+2,n+1,n+3,n+2);u+=L/.42}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);w.m=new T.MeshBasicMaterial({color:new T.Color(w.h).convertSRGBToLinear(),map:chev,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false});const q=new T.Mesh(g,w.m);q.renderOrder=2;scene.add(q)}
const lit=new Set();scene.traverse(q=>{if(q.isMesh&&q.material.isMeshStandardMaterial&&q.material!==ground.material)lit.add(q.material)});for(const m of lit)m.userData.env=m.envMapIntensity;ground.material.envMapIntensity=0;

/* devices, their routes to the platform, and the data that travels along them */
const DEV=[[6.2,1.35,3.4],[-4.3,1.75,-3.9],[-3.7,2.45,4.55],[-9.4,2.2,5.4],[-7.1,2.85,-7.8],[6.6,2.85,-1.4],[.8,2.85,2.4],[2.4,3.35,-2.6],[-3.6,1.95,-1.2],[-9.9,2.6,.7],[-2.35,2.15,-7.8],[6.6,.45,1.1],[3.85,1.95,-7.4],[9.65,1,-5.6],[5.2,.35,-7],[1.8,1.2,7.1],[-.95,1.3,3.4],[.1,3.2,5.4],[-8.6,1.6,7],[-7.5,3.15,1.05]].map(p=>new T.Vector3(...p));
const SPEED=5,packGeo=new T.SphereGeometry(.13,12,8),white=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false});
const wires=COL.map(h=>new T.MeshBasicMaterial({color:h,transparent:true,opacity:.32,toneMapped:false})),dots=COL.map(h=>new T.MeshBasicMaterial({color:h,toneMapped:false}));
const routes=DEV.map((d,i)=>{
  const l=i/5|0,y=4+l*.13,hx=HUB.x+(l-1.5)*.2,pts=[d,new T.Vector3(d.x,y,d.z),new T.Vector3(hx,y,d.z),new T.Vector3(hx,y,HUB.z),new T.Vector3(hx,HUB.y,HUB.z)],group=new T.Group(),len=[0];
  for(let k=1;k<5;k++){const a=pts[k-1],b=pts[k],L=a.distanceTo(b);len.push(len[k-1]+L);if(L>.01){const m=add(cube,wires[l],(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,Math.abs(a.x-b.x)+.05,Math.abs(a.y-b.y)+.05,Math.abs(a.z-b.z)+.05,false,group);m.receiveShadow=false}}
  scene.add(group);const dot=new T.Mesh(packGeo,dots[l]);scene.add(dot);return{pts,len,total:len[4],group,dot,l,phase:(i*7.3)%19}});
function along(r,s,out){let k=1;while(k<4&&r.len[k]<s)k++;const L=r.len[k]-r.len[k-1];return out.copy(r.pts[k-1]).lerp(r.pts[k],L?(s-r.len[k-1])/L:0)}

/* markers */
marks.innerHTML=DEV.map((_,i)=>`<button class="mk" data-m="${i}" style="--c:${['var(--red)','var(--blue)','var(--amber)','var(--green)'][i/5|0]}"><i></i><span></span></button>`).join('');
const mk=[...marks.children];marks.append(...say);marks.onclick=e=>{const b=e.target.closest('.mk');if(b)select(+b.dataset.m)};

/* camera */
const OVER=new T.Vector3(.72,.72,.72).normalize(),goal={pos:new T.Vector3(),at:new T.Vector3()};let flying=false,free=false;
const far=()=>58*Math.max(1,1.5/camera.aspect);
function fly(i,now){
  const at=i<0?new T.Vector3(0,.9,0):DEV[i].clone();
  const dir=i<0?OVER.clone():new T.Vector3(.75,.62,.72).normalize();
  goal.at.copy(at);goal.pos.copy(at).addScaledVector(dir,i<0?far():21*Math.max(1,1/camera.aspect));free=false;
  if(now||still.matches){camera.position.copy(goal.pos);ctl.target.copy(goal.at);flying=false}else flying=true}
ctl.addEventListener('start',()=>{flying=false;free=true});

/* state */
const cur={light:0,blind:0,sun:0,amb:.5,room:0},want={...cur},tint=new T.Color(1,1,1),DAY=c(0x86a0c6),NIGHT=c(0x20242e);let first=true,S,signLang,expect=false,lastSel=-1,t0=0;
function dashboard(i,o){
  const F='px Figtree,"Noto Sans Thai",sans-serif',t=S.t,g=dash.getContext("2d"),bar=(k,n,v,h)=>{const y=96+k*46;g.fillStyle="#8fa6c4";g.font="600 22"+F;g.fillText(n,28,y+18);g.fillStyle="#1c2940";g.fillRect(190,y,300,22);g.fillStyle=h;g.fillRect(190,y,300*Math.min(1,v),22)};
  g.fillStyle="#0a0f1a";g.fillRect(0,0,640,340);g.fillStyle="#fff";g.font="800 34"+F;g.fillText(t("Smart office IoT"),28,56);g.textAlign="right";g.fillText(String(i.hour).padStart(2,"0")+":00",612,56);
  g.font="600 22"+F;[o.light+"%",o.fan+"%",o.co2+" ppm",i.people+"/12",o.blind+"%"].forEach((s,k)=>{g.fillStyle="#fff";g.fillText(s,612,114+k*46)});g.textAlign="left";
  bar(0,t("Lights"),o.light/100,"#ffb400");bar(1,t("Ventilation"),o.fan/100,"#35c8ff");bar(2,"CO₂",o.co2/1200,"#3fe06a");bar(3,t("Desks"),i.people/12,"#e6261f");bar(4,t("Blinds down"),o.blind/100,"#8fa6c4");dashT.needsUpdate=true}
const paint=(m,h,on=1)=>{m.color.copy(c(h));m.emissive.copy(c(h));m.emissiveIntensity=on};
function update(){
  S=view();const{sim:i,out:o}=S,night=i.hour<7||i.hour>18;
  want.light=o.light/100;want.blind=o.blind/100;want.sun=night?0:i.sun/100;want.amb=night?.2:.5+i.sun/500;want.room=o.room?1:0;
  const alarm=i.leak||i.fault;cyan.line.color.set(alarm?0xff3b2e:0x1fb4ff);cyan.halo.color.copy(cyan.line.color);pL.color.copy(cyan.line.color); // the LED line doubles as the building alarm
  dashboard(i,o);
  tint.copy(c(o.kelvin>=5000?0xf3f7ff:o.kelvin>=4000?0xffe9c9:0xffcf94));
  // The sun crosses from left to right outside the window wall.
  const h=(Math.min(18,Math.max(7,i.hour))-12.5)/6;sun.position.set(-24,17-Math.abs(h)*6,-4+h*12);sun.color.copy(c(Math.abs(h)>.7?0xffc98a:0xfff3dc));
  order.forEach((p,k)=>{people[p].visible=k<i.people;const m=k<i.people;paint(leds[p],m?0xe6261f:0x00a05a);screens[p].emissiveIntensity=m&&o.sockets?1.1:.03});
  guests.forEach(g=>g.visible=i.room==='used');
  paint(tv,o.room?0x0a5cff:0x15171c,o.room?.9:0);paint(door,o.room?0xe6261f:0x00a05a);
  paint(valve,o.valve?0x00a05a:0xe6261f);puddle.visible=i.leak;paint(air,o.co2<800?0x00a05a:0xffb400);paint(gate,night?0xe6261f:0x00a05a,.6);
  kiosk.color.setScalar(o.occ||!night?1:.25);for(const p of people)p.userData.here=p.visible;drawMap();const lang=S.t('Welcome');if(lang!==signLang){signLang=lang;drawSigns()}
  WAY.forEach((w,k)=>w.m.opacity=(o.occ||!night?1:.2)*(S.sel===2?1:S.sel<0&&S.line<0?.75:.4));
  const due=i.room==='soon'&&i.people>0;if(due&&(!expect||S.sel===16&&lastSel!==16))t0=clock;expect=due;lastSel=S.sel; // opening the Visitors device replays the arrival
  paint(beacon,i.fault?0xe6261f:0x4a505b,i.fault?1.4:0);
  twin.forEach((m,k)=>m.emissiveIntensity=k===0?.2+o.light/80:k===1?(o.room?1:.15):k===2&&i.leak?1.6:.5);
  mk.forEach((b,k)=>{const show=S.line<0||S.line===(k/5|0);b.hidden=!show;b.classList.toggle('sel',k===S.sel);b.classList.toggle('lab',S.line>=0);b.setAttribute('aria-pressed',k===S.sel);b.lastChild.textContent=S.label(k)});
  routes.forEach((r,k)=>{r.group.visible=S.sel<0?S.line<0||S.line===r.l:k===S.sel||S.line===r.l;r.on=o.active.includes(k)});
  if(first){Object.assign(cur,want);first=false}
  renderer.shadowMap.needsUpdate=true}

const v=new T.Vector3(),WHITE=new T.Color(1,1,1);let shown=false,level=0,frames=-60,spent=0,raf=0,last=0,mapAt=0;
// Slow device: average 60 frames, and while they stay under about 28 a second give up one thing at a time.
const EASE=[()=>renderer.getPixelRatio()>1&&(renderer.setPixelRatio(1),size(),true),
  ()=>{for(const[l,n]of[[sun,1024],[spot,512]]){l.shadow.mapSize.setScalar(n);if(l.shadow.map){l.shadow.map.dispose();l.shadow.map=null}}renderer.shadowMap.needsUpdate=true;return true},
  ()=>{spot.castShadow=false;renderer.setPixelRatio(.7);size();return true}];
function pace(ms){
  if(ms>1000){frames=spent=0;return} // the tab was in the background
  if(++frames<=0)return; // the first frames include loading, so they do not count
  spent+=ms;if(frames<60&&spent<4000)return;
  const slow=spent/frames>36;frames=spent=0;if(slow)while(level<EASE.length&&!EASE[level++]());stage.dataset.level=level}
function frame(now){
  raf=requestAnimationFrame(frame);const ms=now-last,dt=Math.min(.05,ms/1000);last=now;
  pace(ms);
  const run=!S.paused&&!still.matches;if(run)clock+=dt;
  const k=still.matches?1:1-Math.exp(-dt*5),before=cur.blind;for(const q in cur)cur[q]+=(want[q]-cur[q])*k;
  for(const b of blinds){const h=.12+cur.blind*(DROP-.12);b.cloth.scale.y=h;b.cloth.position.y=TOP-h/2;b.rail.position.y=TOP-h}fabric.emissiveIntensity=cur.sun*.22;if(Math.abs(before-cur.blind)>.001)renderer.shadowMap.needsUpdate=true;
  sun.intensity=cur.sun*2.3;hemi.intensity=cur.amb*.42;for(const m of lit)m.envMapIntensity=m.userData.env*cur.amb*.62;shade.opacity=.3+cur.amb*.3;day.color.setRGB(.1,.14,.24).lerp(WHITE,Math.min(1,cur.sun*1.6));for(const m of[cyan,green])m.halo.opacity=m.o*(1-cur.sun*.15);
  const L=cur.light,dark=1-cur.sun*.45;spot.intensity=L*2.6*dark;pA.intensity=pB.intensity=L*.7*dark;pM.intensity=cur.room*1.5*dark;pL.intensity=2.4*dark;pG.intensity=2*dark;
  for(const l of[spot,pA,pB,pM])l.color.copy(tint);
  lamp.emissive.copy(tint);lamp.emissiveIntensity=.05+L*1.6;lampM.emissive.copy(tint);lampM.emissiveIntensity=.05+cur.room*1.6;
  ground.material.color.copy(NIGHT).lerp(DAY,Math.min(1,Math.max(0,(cur.amb-.2)/.35)));scene.background.copy(ground.material.color);
  visit(dt);chev.offset.x=-clock*1.3%1;if(run&&clock-mapAt>.15){mapAt=clock;drawMap()}
  const f=S.out.fan/100;puffs.forEach((p,j)=>{p.visible=j/36<f;p.position.y=3.05-((p.userData.o+clock*(.25+f*.5))%1)*1.7});
  fan.rotation.z=-clock*(1+f*9);ahu.rotation.z=S.sim.fault&&run?Math.sin(clock*60)*.012:0;
  rack.forEach((m,j)=>m.emissiveIntensity=.4+.8*(Math.sin(clock*4+j*1.7)>0));
  routes.forEach((r,j)=>{ // out along the wire as data, then back as a command if a rule is firing
    r.dot.visible=r.group.visible;if(!r.dot.visible)return;
    const s=(clock*SPEED+r.phase)%(r.total*2+6),back=s>r.total;r.dot.visible=back?r.on&&s<=r.total*2:true;
    r.dot.material=back?white:dots[r.l];r.dot.scale.setScalar(back?1.35:1);along(r,back?Math.max(0,2*r.total-s):s,r.dot.position)});
  if(flying){const q=1-Math.exp(-dt*3.6);camera.position.lerp(goal.pos,q);ctl.target.lerp(goal.at,q);if(camera.position.distanceTo(goal.pos)<.03)flying=false}
  ctl.update();renderer.render(scene,camera);
  const w=stage.clientWidth,hh=stage.clientHeight;
  mk.forEach((b,j)=>{if(b.hidden)return;v.copy(DEV[j]).project(camera);b.style.transform=`translate(${((v.x+1)*w/2).toFixed(1)}px,${((1-v.y)*hh/2).toFixed(1)}px)`;b.style.visibility=v.z<1?'':'hidden'})}
function size(){const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);if(!free&&S)fly(S.sel,!shown);if(raf)renderer.render(scene,camera)} // draw at once: resizing blanks the canvas
const ro=new ResizeObserver(size);
return{
  update,fly,
  show(){update();ro.observe(stage);size();if(!shown&&!still.matches){shown=true;camera.position.multiplyScalar(1.7).applyAxisAngle(new T.Vector3(0,1,0),-.7);flying=true} // opening flight
    if(!raf){frames=-60;spent=0;last=performance.now();raf=requestAnimationFrame(frame)}},
  hide(){cancelAnimationFrame(raf);raf=0;ro.disconnect()},
  // Buttons for people who cannot drag.
  turn(a){flying=false;free=true;const d=camera.position.clone().sub(ctl.target).applyAxisAngle(new T.Vector3(0,1,0),a);goal.pos.copy(ctl.target).add(d);goal.at.copy(ctl.target);flying=!still.matches;if(still.matches)camera.position.copy(goal.pos)},
  zoom(q){free=true;const d=camera.position.clone().sub(ctl.target);d.setLength(Math.min(170,Math.max(12,d.length()*q)));goal.pos.copy(ctl.target).add(d);goal.at.copy(ctl.target);flying=!still.matches;if(still.matches)camera.position.copy(goal.pos)}}};
