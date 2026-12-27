// Identical scene packages for local IndexedDB and private Workbench storage.
// No background sync. Only an explicit save writes through the selected backend.
import {readMaterials} from './lib/materials.js';
import {readMesh} from './lib/mesh.js';

const LIMIT=512*1024**2, QUOTA=2*1024**3, HEADER=128*1024;
const MIME='application/octet-stream';
const formats=new Map([
  ['obj',/\.obj$/i],['terrain',/\.asc$/i],['geojson',/\.(?:geo)?json$/i],
  ['image',/\.(?:jpe?g|png|webp)$/i]
]);
const demo=new Set(['demo-terrain','demo-river','demo-buildings','demo-contours']);
const validText=(v,max)=>typeof v==='string' && v.trim() && v.length<=max && !/[\x00-\x1f\x7f]/.test(v);
const validId=id=>typeof id==='string' && /^[0-9a-f]{32}$/.test(id);
const finiteTriple=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
const copyLayer=({id,name,type,file,visible,opacity,x,y,z,scale,yaw,axis})=>
  ({id,name,type,file,visible,opacity,x,y,z,scale,yaw,axis});
const copyCamera=camera=>camera?{position:Array.from(camera.position),target:Array.from(camera.target)}:null;
const prepared=new WeakSet();

function validate(manifest,total) {
  if(!manifest||typeof manifest!=='object')throw Error('Invalid scene manifest.');
  const {name,kind,layers,camera,files}=manifest;
  if(manifest.version!==1||!['object','scene'].includes(kind))throw Error('Unsupported 3D file version or type.');
  if(!validText(name,120))throw Error('Choose a name up to 120 characters.');
  if(!Array.isArray(layers)||!layers.length||!Array.isArray(files))throw Error('Add at least one layer before saving.');
  if(camera!==null&&(!finiteTriple(camera?.position)||!finiteTriple(camera?.target)))throw Error('Invalid camera position.');
  const paths=new Set(), ids=new Set(), used=new Set(), objects=new Set();
  for(const {path,group,size} of files){
    const key=group+':'+path;
    if(!validText(path,512)||/[\\:]/.test(path)||path.split('/').some(p=>!p||p.startsWith('.'))||
      !Number.isSafeInteger(group)||group<0||!Number.isSafeInteger(size)||size<=0||
      paths.has(key))throw Error('Check for empty files, hidden paths or duplicate names in a folder.');
    paths.add(key);
    total-=size;
  }
  if(total!==0)throw Error('Incomplete scene data.');
  for(const layer of layers){
    const {id,name,type,file,visible,opacity,x,y,z,scale,yaw,axis}=layer;
    if(!validText(id,128)||ids.has(id)||!validText(name,512)||typeof visible!=='boolean'||
      ![opacity,x,y,z,scale,yaw].every(Number.isFinite)||opacity<0||opacity>1||scale<=0||
      !['y','z'].includes(axis))throw Error('Check layer names, visibility and placement.');
    ids.add(id);
    if(demo.has(type)&&file===-1)continue;
    if(!Number.isSafeInteger(file)||!files[file]||!formats.get(type)?.test(files[file].path))
      throw Error('A map or object layer has a missing or unsupported file.');
    used.add(file);
    if(type==='obj')objects.add(files[file].group);
  }
  if(files.some(({path,group},i)=>!used.has(i)&&
    !(objects.has(group)&&(/\.mtl$/i.test(path)||formats.get('image').test(path)))))
    throw Error('Unexpected file in this scene.');
}

// Snapshot only the documented layer fields. Render buffers, source metadata,
// unrelated selections and local absolute paths have no place in a saved scene.
export async function prepareScene({name,kind,layers,camera=null,files=[]}) {
  const entries=[],parts=[],indices=new Map(),groups=new Map();
  for(const file of files){
    if(!file)continue;
    const group=file.group??0;
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(file);
  }
  function add(file){
    if(indices.has(file))return indices.get(file);
    if(!(file instanceof Blob)||!file.name)throw Error('Reimport the missing layer file before saving.');
    const index=entries.length;
    indices.set(file,index);
    entries.push({path:file.webkitRelativePath||file.name,group:file.group??0,size:file.size});
    parts.push(file);
    return index;
  }
  const saved=layers.map(copyLayer);
  const view=copyCamera(camera);
  const checked=new Set();
  for(const layer of saved){
    if(demo.has(layer.type)){layer.file=-1;continue;}
    const source=files[layer.file];
    layer.file=add(source);
    if(layer.type!=='obj'||checked.has(source))continue;
    checked.add(source);
    const group=groups.get(source.group??0);
    if(!group.some(f=>/\.(mtl|jpe?g|png|webp)$/i.test(f.name)))continue;
    // The renderer caches only library names on the File, never a second mesh.
    const libraries=source.objLibraries??(await readMesh(source)).libraries;
    const {dependencies}=await readMaterials(source,libraries,group);
    for(const file of dependencies)add(file);
  }
  const manifest={version:1,name:name.trim(),kind,layers:saved,camera:view,files:entries};
  const length=entries.reduce((n,file)=>n+file.size,0);
  validate(manifest,length);
  const header=new TextEncoder().encode(JSON.stringify(manifest));
  if(header.length>HEADER)throw Error('Too many files or layers. Split the scene into smaller groups.');
  if(4+header.length+length>LIMIT)throw Error('This save exceeds 512 MiB. Use smaller files or fewer layers.');
  const prefix=new DataView(new ArrayBuffer(4));
  prefix.setUint32(0,header.length);
  const entry=Object.freeze({manifest,body:new Blob([prefix,header,...parts],{type:MIME})});
  prepared.add(entry);
  return entry;
}

export async function unpack(body){
  if(!(body instanceof Blob)||body.size<=4||body.size>LIMIT)throw Error('Invalid scene package.');
  const size=new DataView(await body.slice(0,4).arrayBuffer()).getUint32(0);
  let offset=4+size;
  if(!size||size>HEADER||offset>body.size)throw Error('Invalid scene manifest size.');
  let manifest;
  try {
    const bytes=await body.slice(4,offset).arrayBuffer();
    manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  } catch {
    throw Error('Could not read the scene manifest.');
  }
  validate(manifest,body.size-offset);
  // Treat downloaded .ovscene files as untrusted. File MIME types come from
  // validated extensions only, and no extra properties reach the renderer.
  const files=manifest.files.map(({path,group,size})=>{
    const name=path.split('/').pop();
    const type=({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',
      json:'application/json',geojson:'application/geo+json'})[name.split('.').pop().toLowerCase()]||'text/plain';
    const file=new File([body.slice(offset,offset+size)],name,{type});
    offset+=size;
    // Loose-file selections need an empty path for material basename fallback.
    Object.defineProperty(file,'webkitRelativePath',{value:name===path?'':path,configurable:true});
    file.group=group;
    return file;
  });
  const {name,kind,layers,camera}=manifest;
  return {name,kind,layers:layers.map(copyLayer),camera:copyCamera(camera),files};
}

// Separate stores keep the library list lightweight. Both records are updated
// in a single transaction, including the quota check across concurrent tabs.
function local(method,id,entry) {
  if(!globalThis.indexedDB)throw Error('This browser does not support local storage for 3D scenes.');
  return new Promise((resolve,reject)=>{
    const dbRequest=indexedDB.open('overview-3d-studio',1);
    dbRequest.onupgradeneeded=()=>{
      dbRequest.result.createObjectStore('library',{keyPath:'id'});
      dbRequest.result.createObjectStore('models');
    };
    dbRequest.onerror=()=>reject(Error('Enable site storage to use the local library.'));
    dbRequest.onsuccess=()=>{
      const db=dbRequest.result;
      let tx;
      try{ tx=db.transaction(['library','models'],method==='GET'?'readonly':'readwrite'); }
      catch(error){db.close();reject(error);return;}
      db.close();
      const library=tx.objectStore('library'), models=tx.objectStore('models');
      let result;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(tx.error?.name==='QuotaExceededError'?
        Error('Browser storage is full. Remove old scenes or free device space.'):
        tx.error||Error('Local save failed.'));
      if(method==='DELETE'){
        library.delete(id);
        models.delete(id);
      }else if(method==='GET'&&id){
        models.get(id).onsuccess=e=>{result=e.target.result;};
      }else{
        library.getAll().onsuccess=e=>{
          const scenes=e.target.result.sort((a,b)=>b.created.localeCompare(a.created));
          const used=scenes.reduce((n,s)=>n+s.size,0);
          if(method==='GET'){result={scenes,used,quota:QUOTA,limit:LIMIT};return;}
          if(used+entry.body.size>QUOTA){reject(Error('The device library is full. Remove older scenes to free space.'));tx.abort();return;}
          const {name,kind,layers}=entry.manifest;
          const key=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
          library.add({id:key,name,kind,count:layers.length,size:entry.body.size,created:new Date().toISOString()});
          models.add(entry.body,key);
          result={id:key};
        };
      }
    };
  });
}

export function createLibrary(hosted){
  const request=(method,id,entry)=>local(method,id,entry);
  return {
    async list(){return request('GET');},
    async save(scene,onProgress){
      onProgress?.(0);
      const entry=prepared.has(scene)?scene:await prepareScene(scene);
      const result=await request('POST',undefined,entry);
      if(!validId(result?.id))throw Error('Invalid save response. Check your library before retrying.');
      onProgress?.(100);
      return {id:result.id};
    },
    async open(id){
      if(!validId(id))throw Error('Invalid library item.');
      const body=await request('GET',id);
      if(!body)throw Error('The saved item is no longer on this device.');
      return unpack(body);
    },
    async remove(id){
      if(!validId(id))throw Error('Invalid library item.');
      return request('DELETE',id);
    }
  };
}
