import * as T from './lib/vendor/three.module.js';
import {OrbitControls} from './lib/vendor/OrbitControls.js';
import {readMesh} from './lib/mesh.js';
import {readMaterials} from './lib/materials.js';
import {buildSurface} from './lib/surface.js';
import {defaultPose} from './lib/survey.js';
import {center,extent,clamp,union,parseGrid,parseGeo,geographicFrame,islandGrid,riverX,waterZ} from './geometry.js';

const V=T.Vector3,C=T.Color;
const diagonal=new V(.47,.92,1.45).normalize();
const plan=new V(0,1,.00001).normalize();
const local=(x,y,z,[a,b,c])=>[x-a,z-c,b-y];
const asAttribute=(values,n=3)=>new T.Float32BufferAttribute(values,n);
const sceneNode=(node,anchor)=>({node,anchor});
const material=(color,options)=>new T.MeshLambertMaterial({color,side:T.DoubleSide,...options});

function disposeObject(node){
  const geometries=new Set(),materials=new Set();
  node.traverse(o=>{
    if(o.geometry)geometries.add(o.geometry);
    if(o.material)for(const mat of [].concat(o.material))materials.add(mat);
    if(o.isInstancedMesh)o.dispose();
  });
  for(const geo of geometries)geo.dispose();
  for(const mat of materials)mat.dispose();
}

function place(item,layer,origin,anchor=item.anchor){
  const {node}=item;
  const [e,h,z]=local(...anchor,origin);
  node.position.set(e+(layer.x||0),h+(layer.z||0),z-(layer.y||0));
  node.rotation.y=T.MathUtils.degToRad(layer.yaw||0);
  node.scale.setScalar(layer.scale||1);
  node.visible=layer.visible!==false&&layer.opacity!==0;
  node.traverse(o=>{
    if(!o.material)return;
    for(const m of [].concat(o.material)){
      m.userData.base??={alpha:m.opacity,write:m.depthWrite,blend:m.transparent};
      const base=m.userData.base;
      m.opacity=base.alpha*(layer.opacity??1);
      const blend=base.blend||m.opacity<1;
      if(m.transparent!==blend){m.transparent=blend;m.needsUpdate=true;}
      m.depthWrite=base.write&&m.opacity>.35;
    }
  });
}

const stops=[
  [-55,0x083047],[-20,0x126475],[-7,0x239b9b],[-1,0x84cfc0],[0,0xe6d29a],
  [5,0xded295],[16,0x9ebf73],[38,0x6daa70],[85,0x397961],
  [130,0x346456],[162,0x728873],[186,0xadad95],[220,0xeadfc7]
].map(([v,c])=>[v,new C(c)]);
function ramp(out,h){
  for(let i=1;i<stops.length;i++)if(h<=stops[i][0]){
    const [low,a]=stops[i-1],[high,b]=stops[i];
    return out.copy(a).lerp(b,clamp((h-low)/(high-low)));
  }
  return out.copy(stops.at(-1)[1]);
}

export function gridMesh(grid,anchor,mode='terrain'){
  const {w,n,nx,ny,dx,dy,h,bounds}=grid;
  const pos=new Float32Array(nx*ny*3),rgb=new Float32Array(pos.length),uv=new Float32Array(nx*ny*2);
  const color=new C(),triangles=new Uint32Array((nx-1)*(ny-1)*6);
  let count=0;
  function addTriangle(a,b,c){triangles[count++]=a;triangles[count++]=b;triangles[count++]=c;}
  const span=bounds[5]-bounds[2]||1;
  const riverTint=new C(0x2a9ba9);
  const water=mode==='water';
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const k=j*nx+i,x=w+i*dx,y=n-j*dy;
    if(!Number.isFinite(h[k]))continue;
    let z=h[k];
    if(water){
      const d=Math.abs(x-riverX(y));
      const surface=waterZ(y)*clamp((110-d)/35)*clamp((300-y)/30);
      const depth=surface-z;
      const glint=Math.sin(.17*y-.02*x)*Math.sin(.04*x+.32*y)*.08+Math.cos(.5*x+.94*y)*.035;
      z=surface+.2;
      ramp(color,-clamp(depth*.77+1.3,1.5,55)).multiplyScalar(1+glint);
      if(surface>0)color.lerp(riverTint,.72);
    }else{
      ramp(color,mode==='demo'?z:3+197*(z-bounds[2])/span);
      if(mode==='demo')color.multiplyScalar(.96+.08*Math.sin(12*x+1.38*y)*Math.cos(.075*x-.17*y));
    }
    pos[3*k]=x-anchor[0];pos[3*k+1]=z-anchor[2];pos[3*k+2]=anchor[1]-y;
    color.toArray(rgb,k*3);
    uv[2*k]=i/(nx-1);uv[2*k+1]=1-j/(ny-1);
    if(i>0&&j>0){
      if(Number.isFinite(h[k-1])&&Number.isFinite(h[k-nx]))addTriangle(k-nx,k-1,k);
      if(Number.isFinite(h[k-nx-1])&&Number.isFinite(h[k-1])&&Number.isFinite(h[k-nx]))addTriangle(k-nx-1,k-1,k-nx);
    }
  }
  if(!count)throw Error('The terrain grid has no adjoining elevation samples.');
  const geo=new T.BufferGeometry();
  geo.setIndex(new T.BufferAttribute(triangles.subarray(0,count),1));
  geo.setAttribute('position',new T.BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));
  geo.setAttribute('color',new T.BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  return geo;
}

function terrain(grid,demo=false){
  const anchor=center(grid.bounds),node=new T.Group();
  const mat=material(0xffffff,{vertexColors:true});
  const mesh=new T.Mesh(gridMesh(grid,anchor,demo?'demo':'terrain'),mat);
  node.add(mesh);
  if(demo){
    // A section through the seafloor gives the cutaway a visible rim.
    const {e,w,s,n}=grid;
    for(const [lo,hi,color] of [[-90,-70,0x183648],[-70,-64,0x236079],[-64,-39,0x17576b],[-39,-18,0x246875],[-18,-1,0x298493]]){
      const skirt=new T.Mesh(new T.BoxGeometry(e-w,hi-lo,n-s),material(color));
      // Box caps would cover the seabed when water is hidden.
      skirt.geometry.setDrawRange(0,12);
      const side=skirt.clone();
      side.geometry=skirt.geometry.clone();
      side.geometry.setDrawRange(24,12);
      skirt.position.y=side.position.y=(lo+hi)/2-anchor[2];
      node.add(skirt,side);
    }
  }
  return sceneNode(node,anchor);
}

function water(grid){
  const anchor=center(grid.bounds);
  const material=new T.MeshPhongMaterial({vertexColors:true,specular:0x5e929d,shininess:62,side:T.DoubleSide});
  return sceneNode(new T.Mesh(gridMesh(grid,anchor,'water'),material),anchor);
}

function contourLines(grid){
  // A separate mesh lets contour opacity and visibility change independently.
  const anchor=center(grid.bounds);
  const mat=new T.MeshBasicMaterial({color:0xf8ebc5,transparent:true,opacity:.55,depthWrite:false,
    polygonOffset:true,polygonOffsetUnits:-1,polygonOffsetFactor:-1});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying float elevation;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nelevation=position.y+'+anchor[2].toFixed(5)+';');
    shader.fragmentShader='varying float elevation;\n'+shader.fragmentShader.replace('#include <color_fragment>',[
      '#include <color_fragment>',
      'float delta=max(.004,fwidth(elevation));',
      'float distanceToLine=abs(fract(elevation/15.+.5)-.5)*15.;',
      'float weight=(1.-smoothstep(.0,.94,distanceToLine/delta))*(1.-smoothstep(7.,15.,delta));',
      'if(elevation<9.||weight<.02) discard;',
      'diffuseColor.a*=weight;'
    ].join('\n'));
  };
  const mesh=new T.Mesh(gridMesh(grid,anchor,'demo'),mat);
  mesh.renderOrder=2;
  return sceneNode(mesh,anchor);
}

// Low-poly conifers and a riverside settlement. Instancing keeps the forest
// inexpensive even with individual crowns, shadows, and roof details.
function settlement(grid){
  const node=new T.Group(),anchor=center(grid.bounds);
  let seed=72363;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const batch=(geometry,rows,shade)=>{
    const mesh=new T.InstancedMesh(geometry,shade,rows.length);
    const m=new T.Object3D();
    rows.forEach(([x,y,z,a,b,c,yaw,tint],i)=>{
      m.position.set(...local(x,y,z,anchor));m.scale.set(a,b,c);m.rotation.y=yaw;m.updateMatrix();
      mesh.setMatrixAt(i,m.matrix);mesh.setColorAt(i,new C(tint));
    });
    node.add(mesh);
  };
  const trees=[],shadows=[],boxes=[],roofs=[];
  for(let i=0;i<5200;i++){
    const x=random()*1370-685,y=random()*900-450,z=grid.sample(x,y);
    if(z<15||z>145||(x>-350&&x<385&&y<-52))continue;
    if(Math.cos(x*.034+y*.017)+Math.sin(y*.062-x*.013)<-.16)continue;
    const a=random()*5+3,size=a*3.8;
    trees.push([x,y,z+size*.25,a,size,a,random()*6,[0x1c5244,0x336c4c,0x275b42,0x397451][i%4]]);
    shadows.push([x+2,y-1,z+.6,a*1.3,1,a,0,0x173c30]);
  }
  const road=[];
  for(const [cx,cy,angle,amount] of [[-233,-196,.18,7],[-229,-247,.18,6],[131,-141,-.31,7],[236,-92,-.31,4]]){
    const c=Math.cos(angle),s=Math.sin(angle);
    for(let i=0;i<amount;i++){
      const x=cx+(i-amount/2)*31*c,y=cy+(i-amount/2)*31*s;
      const z=grid.sample(x,y),height=10+random()*13,width=15+random()*9;
      if(z<4)continue;
      boxes.push([x,y,z+height*.35,width,height*1.3,16,angle,0xf6ead0]);
      roofs.push([x,y,z+height,width*1.05,7,17,angle,[0xe0774f,0xb9543d,0x466469][i%3]]);
      boxes.push([x+4*s,y-4*c,z+height*.57,width*.74,4,8.5,angle,0x344c55]);
    }
    let previous=null;
    for(let t=-amount*16;t<amount*16;t+=2){
      const x=cx+t*c+14*s,y=cy+t*s-14*c,z=grid.sample(x,y);
      if(z<1){previous=null;continue;}
      const point=local(x,y,z+1,anchor);
      if(previous)road.push(...previous,...point);
      previous=point;
    }
  }
  batch(new T.BoxGeometry(),boxes,material(0xffffff));
  const roof=new T.BufferGeometry();
  const vertices=[[-.5,0,-.5],[-.5,0,.5],[-.5,1,0],[.5,0,-.5],[.5,0,.5],[.5,1,0]];
  roof.setAttribute('position',asAttribute([0,1,2,3,5,4,0,2,3,2,5,3,2,1,4,2,4,5].flatMap(i=>vertices[i])));
  roof.computeVertexNormals();
  batch(roof,roofs,material(0xffffff));
  batch(new T.ConeGeometry(1,1,6),trees,material(0xffffff,{flatShading:true}));
  batch(new T.CircleGeometry(1,7).rotateX(-Math.PI/2),shadows,
    new T.MeshBasicMaterial({transparent:true,opacity:.32,depthWrite:false}));
  const geo=new T.BufferGeometry().setAttribute('position',asAttribute(road));
  node.add(new T.LineSegments(geo,new T.LineBasicMaterial({color:0xffdd90})));
  return sceneNode(node,anchor);
}

export function exampleLayer(type,grid){
  switch(type){
    case 'demo-terrain':return terrain(grid,true);
    case 'demo-river':return water(grid);
    case 'demo-contours':return contourLines(grid);
    case 'demo-buildings':return settlement(grid);
    default:throw Error('Unsupported scene layer.');
  }
}

async function imageLayer(file,grid){
  let bitmap;
  try{
    bitmap=await createImageBitmap(file,{imageOrientation:'flipY'});
    if(Math.max(bitmap.width,bitmap.height)>4096){
      const full=bitmap,r=4096/Math.max(full.width,full.height);
      try{bitmap=await createImageBitmap(full,{resizeWidth:Math.max(1,Math.round(full.width*r)),resizeHeight:Math.max(1,Math.round(full.height*r)),resizeQuality:'high'});}
      finally{full.close();}
    }
  }catch{throw Error('Could not decode the image. Choose a PNG, JPEG or WebP.');}
  const map=new T.Texture(bitmap);map.colorSpace=T.SRGBColorSpace;map.flipY=false;map.needsUpdate=true;
  const anchor=grid?center(grid.bounds):[0,0,0];
  const geo=grid?gridMesh(grid,anchor):new T.PlaneGeometry(100*bitmap.width/bitmap.height,100).rotateX(-Math.PI/2);
  geo.addEventListener('dispose',()=>{map.dispose();bitmap.close();});
  const mat=new T.MeshBasicMaterial({map,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,
    polygonOffsetUnits:-2,alphaTest:.02});
  const node=new T.Mesh(geo,mat);node.renderOrder=1;
  return sceneNode(node,anchor);
}

export function vectorLayer(data,project,grid){
  const node=new T.Group(),lines=[],points=[],tiles=[];
  const projected=data.parts.map(p=>({kind:p.kind,rings:p.rings.map(r=>r.map(project))}));
  const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  for(const p of projected)for(const r of p.rings)for(const [x,y,z] of r){
    const pt=[x,y,z??grid?.bounds[2]??0];
    for(let k=0;k<3;k++){
      bounds[k]=Math.min(bounds[k],pt[k]);bounds[k+3]=Math.max(bounds[k+3],pt[k]);
    }
  }
  const anchor=center(bounds),size=Math.max(extent(grid?.bounds||bounds),1),pad=size*.0015;
  function lift([x,y,z]){
    const terrain=grid?.sample(x,y);
    return local(x,y,(z??(Number.isFinite(terrain)?terrain:grid?.bounds[2]??0))+pad,anchor);
  }
  const step=grid?Math.max(grid.dx,grid.dy,size/512):Infinity;
  function middle(a,b,t=.5){return a.map((v,k)=>v+((b[k]??v)-v)*t);}
  function distance(a,b){return Math.hypot(a[0]-b[0],a[1]-b[1]);}
  function triangle(a,b,c,depth){
    if(tiles.length>1000000)return;
    if(depth>0&&Math.max(distance(a,b),distance(b,c),distance(c,a))>step*6){
      const ab=middle(a,b),bc=middle(b,c),ca=middle(c,a);
      triangle(a,ab,ca,depth-1);triangle(ab,b,bc,depth-1);
      triangle(ca,bc,c,depth-1);triangle(ab,bc,ca,depth-1);
    }else tiles.push(...lift(a),...lift(b),...lift(c));
  }
  for(const {kind,rings} of projected){
    if(kind==='point'){points.push(...lift(rings[0][0]));continue;}
    for(const ring of rings)for(let i=1;i<ring.length;i++){
      const a=ring[i-1],b=ring[i];
      let prev=lift(a);
      const steps=Math.min(1024,Math.max(1,Math.ceil(distance(a,b)/step)));
      for(let j=1;j<=steps;j++){
        const next=lift(middle(a,b,j/steps));
        lines.push(...prev,...next);prev=next;
        if(lines.length>6e6)throw Error('Simplify this map layer before draping it.');
      }
    }
    if(kind==='polygon'&&rings.reduce((n,r)=>n+r.length,0)<12000){
      const xy=rings.map(r=>r.slice(0,-1).map(([x,y])=>new T.Vector2(x,y)));
      const base=rings.flatMap(r=>r.slice(0,-1));
      for(const [a,b,c] of T.ShapeUtils.triangulateShape(xy[0],xy.slice(1)))triangle(base[a],base[b],base[c],6);
    }
  }
  const geo=src=>new T.BufferGeometry().setAttribute('position',asAttribute(src));
  if(lines.length)node.add(new T.LineSegments(geo(lines),new T.LineBasicMaterial({color:0xffce6a})));
  if(tiles.length)node.add(new T.Mesh(geo(tiles),
    new T.MeshBasicMaterial({color:0xffab45,transparent:true,opacity:.26,depthWrite:false,side:T.DoubleSide})));
  if(points.length)node.add(new T.Points(geo(points),new T.PointsMaterial({color:0xffbd6e,size:9,sizeAttenuation:false})));
  node.traverse(o=>o.renderOrder=3);
  return sceneNode(node,anchor);
}

function frameGrid(raw,geo){
  if(!raw||!geo)return raw;
  const [a,b,,c,d]=raw.bounds;
  const project=geographicFrame((a+c)/2,(b+d)/2);
  const [w,s]=project([a,b]),[e,n]=project([c,d]);
  return {...raw,w,s,e,n,dx:(e-w)/(raw.nx-1),dy:(n-s)/(raw.ny-1),project,
    bounds:[w,s,raw.bounds[2],e,n,raw.bounds[5]],
    sample:(x,y)=>raw.sample(a+(x-w)*(c-a)/(e-w),b+(y-s)*(d-b)/(n-s))};
}

function sceneFloor(){
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`
      varying vec2 p;
      void main(){
        vec2 coord=p*16.;
        vec2 d=abs(fract(coord+.5)-.5)/max(fwidth(coord),vec2(.00001));
        float line=1.-smoothstep(.0,1.,min(d.x,d.y));
        float alpha=(1.-smoothstep(.42,1.55,length(p)))*.18;
        gl_FragColor=vec4(.21,.50,.60,alpha*line);
      }
    `
  });
  const floor=new T.Mesh(new T.PlaneGeometry(4,4),mat);floor.rotation.x=-Math.PI/2;
  return floor;
}

function schemaSnapshot(layer,files,reference){
  const file=files[layer.file];
  return [layer.type,file,layer.type==='obj'?layer.axis:null,
    ['terrain','geojson','image'].includes(layer.type)?reference:null];
}

export function createScene(canvas) {
  const context=canvas.getContext('webgl2',{antialias:true,alpha:true});
  if(!context)throw Error('The 3D studio requires WebGL 2. Enable hardware acceleration or use a WebGL 2 browser.');
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.setClearColor(0,0);
  const scene=new T.Scene(),floor=sceneFloor();
  const sky=new T.HemisphereLight(0xdaf1ff,0xe0cfac,1.92);
  const sun=new T.DirectionalLight(0xfff0cd,2.16);sun.position.set(-8,11,3);
  const rim=new T.DirectionalLight(0x9dd6ff,.5);rim.position.set(6,4,-5);
  scene.add(sky,sun,rim,floor);
  const camera=new T.PerspectiveCamera(32,1,.01,50000);
  camera.position.copy(diagonal).multiplyScalar(2000);
  const controls=new OrbitControls(camera,canvas);
  controls.maxPolarAngle=Math.PI*.498;controls.rotateSpeed=.78;
  let frame=0,closed=false,revision=0,items=new Map(),demo,autoFit=diagonal;
  const cache=new WeakMap();
  function draw(){
    if(!closed&&!frame)frame=requestAnimationFrame(()=>{
      frame=0;if(!closed)renderer.render(scene,camera);
    });
  }
  const box=new T.Box3(),centerPoint=new V();
  let span=10;
  function bounds(){
    box.makeEmpty();
    for(const {node} of items.values())if(node.visible)box.expandByObject(node);
    if(box.isEmpty())for(const {node} of items.values())box.expandByObject(node);
    if(box.isEmpty())box.setFromCenterAndSize(new V(),new V(10,10,10));
    box.getCenter(centerPoint);
    span=Math.max(...box.getSize(new V()).toArray());
    if(!(span>1e-8))span=100;
    floor.position.copy(centerPoint);floor.position.y=box.min.y-.02*span;
    floor.scale.setScalar(span);
    controls.minDistance=span*.0007;
    controls.maxDistance=span*32;
    camera.near=span*.00005;camera.far=span*80;camera.updateProjectionMatrix();
  }
  function fit(direction){
    autoFit=direction;
    const right=new V().crossVectors(camera.up,direction).normalize();
    const up=new V().crossVectors(direction,right);
    const tan=Math.tan(T.MathUtils.degToRad(camera.fov/2));
    let d=span*.55;
    for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
      const p=new V(x,y,z).sub(centerPoint);
      d=Math.max(d,p.dot(direction)+Math.max(Math.abs(p.dot(right))/camera.aspect,Math.abs(p.dot(up)))*1.045/tan);
    }
    controls.target.copy(centerPoint);
    camera.position.copy(direction).multiplyScalar(d).add(centerPoint);
    controls.update();draw();
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||closed)return;
    renderer.setDrawingBufferSize(w,h,Math.min(2,window.devicePixelRatio||1));
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(autoFit)fit(autoFit);else draw();
  }
  function manual(){autoFit=null;}
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener('change',draw);
  controls.addEventListener('start',manual);
  canvas.addEventListener('webglcontextrestored',draw);
  resize();
  async function source(layer,files){
    if(layer.type.startsWith('demo-'))return demo??=islandGrid();
    const file=files[layer.file];
    if(!file)throw Error('Missing source for '+layer.name+'.');
    if(cache.has(file))return cache.get(file);
    let value;
    if(layer.type==='terrain'){
      if(file.size>150*1024*1024)throw Error('Use an ASCII grid under 150 MiB.');
      value=parseGrid(await file.text());
    }else if(layer.type==='geojson'){
      if(file.size>40*1024*1024)throw Error('Use a GeoJSON file under 40 MiB.');
      value=parseGeo(await file.text());
    }else if(layer.type==='obj'){
      const mesh=await readMesh(file);
      if(Object.isExtensible(file))Object.defineProperty(file,'objLibraries',{value:mesh.libraries,configurable:true});
      const info=await readMaterials(file,mesh.libraries,files.filter(f=>f.group===file.group));
      value={mesh,...info};
    }else value=file;
    cache.set(file,value);
    return value;
  }
  function construct(layer,src,grid,project,warnings){
    switch(layer.type){
      case 'obj':{
        const pose=defaultPose(layer.axis);
        const [x,y,z]=center(src.mesh.bounds);
        const anchor=layer.axis==='y'?[x,-z,y]:[x,y,z];
        warnings.push(...src.warnings);
        return sceneNode(buildSurface({obj:src,pose,origin:anchor},draw,s=>warnings.push(s)),anchor);
      }
      case 'terrain':return terrain(grid===src||grid?.raw===src?grid:src);
      case 'geojson':return vectorLayer(src,src.geographic?project:p=>p,grid);
      case 'image':return imageLayer(src,grid);
      default:return exampleLayer(layer.type,src);
    }
  }
  async function setLayers(layers,files,{fit:refit=true}={}){
    const request=++revision,inputs=[],next=new Map(),newItems=[],warnings=[];
    let committed=false;
    try{
      for(const layer of layers){
        inputs.push(await source(layer,files));
        if(closed||revision!==request)return [];
      }
      const gridIndex=layers.findIndex(l=>l.type==='terrain');
      const raw=gridIndex>=0?inputs[gridIndex]:inputs[layers.findIndex(l=>l.type==='demo-terrain')];
      const geographic=inputs.filter(src=>src?.geographic);
      const geoBounds=union(geographic.map(src=>src.bounds));
      // Use angular units for an ASCII grid only when geographic vectors
      // overlap the grid's declared coordinates. All other grids stay linear.
      const angular=raw&&geographic.length&&raw.dx<.1&&raw.dy<.1&&raw.w>=-180&&raw.e<=180&&raw.s>=-90&&raw.n<=90&&
        geoBounds[3]>=raw.w&&geoBounds[0]<=raw.e&&geoBounds[4]>=raw.s&&geoBounds[1]<=raw.n;
      const grid=frameGrid(raw,angular);
      if(angular)grid.raw=raw;
      let project=p=>p;
      if(geoBounds[0]!==Infinity){
        if(angular)project=grid.project;
        else if(!grid||grid.w>180||grid.e< -180||grid.s>90||grid.n< -90||raw===demo){
          const fn=geographicFrame(...center(geoBounds));
          const [e,n]=grid?center(grid.bounds):[0,0];
          project=p=>{const [x,y,z]=fn(p);return [x+e,y+n,z];};
          if(grid)warnings.push('Geographic features centered approximately. Reproject to the terrain grid before measuring.');
        }
      }
      const reference=[raw,!!angular,...geographic];
      for(const [i,layer] of layers.entries()){
        const key=schemaSnapshot(layer,files,reference);
        const previous=items.get(layer.id);
        const reused=previous&&previous.key.every((v,j)=>Array.isArray(v)?
          v.length===reference.length&&v.every((part,k)=>part===reference[k]):v===key[j]);
        if(reused){next.set(layer.id,previous);continue;}
        const item=await construct(layer,inputs[i],grid,project,warnings);
        item.key=key;newItems.push(item);next.set(layer.id,item);
        if(closed||request!==revision)return [];
      }
      const origin=grid?center(grid.bounds):next.size?next.values().next().value.anchor:[0,0,0];
      for(const [i,layer] of layers.entries()){
        const item=next.get(layer.id);
        let anchor=item.anchor;
        if(grid&&layer.type==='obj'){
          const b=inputs[i].mesh.bounds;
          const radius=Math.max(1,extent(b));
          // Only assume local coordinates when the mesh is near its own
          // origin and orders of magnitude away from the projected map.
          const here=Math.hypot(anchor[0],anchor[1]);
          const distance=Math.hypot(anchor[0]-origin[0],anchor[1]-origin[1]);
          if(here<Math.max(50,2*radius)&&distance>Math.max(10000,20*extent(grid.bounds),20*radius)){
            const ground=grid.sample(origin[0],origin[1]);
            const low=layer.axis==='y'?b[1]:b[2];
            anchor=[origin[0],origin[1],anchor[2]-low+(Number.isFinite(ground)?ground:origin[2])];
            warnings.push('Local OBJ centered on the map for preview. Verify placement using East, North and Height.');
          }
        }
        place(item,layer,origin,anchor);
      }
      controls.maxPolarAngle=layers.every(l=>l.type==='obj')?Math.PI-.0001:Math.PI*.498;
      for(const [id,item] of items)if(next.get(id)!==item){
        scene.remove(item.node);disposeObject(item.node);
      }
      for(const item of newItems)scene.add(item.node);
      items=next;committed=true;
      bounds();
      if(refit)fit(diagonal);
      else {manual();draw();}
      return [...new Set(warnings)];
    }finally{
      if(!committed)for(const item of newItems)disposeObject(item.node);
    }
  }
  return {
    setLayers,
    setView(preset){
      if(preset==='north')fit(new V(0,.85,1).normalize());
      else if(preset==='top')fit(plan);
      else if(preset==='fit')fit(camera.position.clone().sub(controls.target).normalize());
      else fit(diagonal);
    },
    getCamera(){return {position:camera.position.toArray(),target:controls.target.toArray()};},
    setCamera(view){
      if(!view||![view.position,view.target].every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite)))return;
      manual();camera.position.fromArray(view.position);controls.target.fromArray(view.target);controls.update();draw();
    },
    zoom(factor){
      if(!(factor>0))return;
      manual();camera.position.sub(controls.target).multiplyScalar(1/factor).add(controls.target);
      controls.update();draw();
    },
    dispose(){
      closed=true;revision++;observer.disconnect();cancelAnimationFrame(frame);
      canvas.removeEventListener('webglcontextrestored',draw);
      controls.removeEventListener('change',draw);controls.removeEventListener('start',manual);
      controls.dispose();disposeObject(scene);renderer.dispose();items.clear();
    }
  };
}
