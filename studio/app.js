import {createScene} from './scene.js';
import {createLibrary,prepareScene,unpack} from './storage.js';

const $=id=>document.getElementById(id), hosted=document.documentElement.dataset.mode==='private';
const vault=createLibrary(hosted), dialog=$('modal'), main=$('content');
const compact=matchMedia('(max-width:760px)');
const create=(tag,text='',cls='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n};
function icon(id){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const use=document.createElementNS(svg.namespaceURI,'use');
  svg.setAttribute('aria-hidden','true');use.setAttribute('href','#'+id);svg.append(use);return svg;
}
function button(text,click,cls=''){
  const b=create('button',text,cls);
  b.type='button';b.onclick=click;return b;
}
const uid=()=>crypto.randomUUID(), measure=n=>n<1024?n+' B':n<2**20?Math.ceil(n/1024)+' KiB':(n/2**20).toLocaleString(undefined,{maximumFractionDigits:1})+' MiB';
const types={obj:['cube','#ffca87'],terrain:['terrain','#a9d895'],geojson:['map','#77dbe1'],image:['map','#ddbbf7'],
  'demo-terrain':['terrain','#abd9a0'],'demo-river':['river','#68c8fc'],'demo-buildings':['cube','#ffcb97'],'demo-contours':['contour','#e5deb7']};
function layer(type,name,file=-1){
  return {id:uid(),name,type,file,visible:true,opacity:1,x:0,y:0,z:0,scale:1,yaw:0,axis:'z'};
}
const example=()=>({name:'Estuary Island',files:[],layers:[layer('demo-terrain','Terrain'),layer('demo-river','Waterways'),layer('demo-contours','Elevation contours'),layer('demo-buildings','Buildings')]});
const itemKind=ls=>ls.length===1&&ls[0].type==='obj'?'object':'scene';
let view, state={name:'New scene',files:[],layers:[]},dirty=false,selected=null,serial=0,toastTimer,warning='';
function notice(text,delay=5200){
  clearTimeout(toastTimer);
  $('notice').textContent=text;$('notice').hidden=!text;
  if(text&&delay)toastTimer=setTimeout(()=>notice(''),delay);
}
function openModal(title){
  serial++;
  $('title').textContent=title;
  $('info').textContent='';
  main.replaceChildren();
  if(!dialog.open)dialog.showModal();
}
function error(e){
  if(dialog.open)$('info').textContent=e.message;
  else notice(e.message,8500);
}
function close(){dialog.close()}
$('close-modal').onclick=close;
dialog.onclose=()=>{serial++;main.replaceChildren()};
function fold(expanded){
  $('fold').setAttribute('aria-expanded',String(expanded));$('layers').hidden=!expanded;
}
$('fold').onclick=()=>fold($('layers').hidden);
fold(!compact.matches);
compact.addEventListener('change',()=>fold(!compact.matches));
$('where').textContent=hosted?'Private Workbench':'Browser storage';
function safeToReplace(){return !dirty||confirm('Replace this view? Unsaved changes will be lost.')}
function preset(name){
  for(const el of document.querySelectorAll('.switch button'))el.setAttribute('aria-pressed',String(el.dataset.view===name));
}
async function replace(next,{change=false}={}){
  if(!view)throw Error('WebGL 2 is required to render a scene.');
  const warnings=await view.setLayers(next.layers,next.files);
  if(next.camera)view.setCamera(next.camera);
  state={name:next.name,layers:next.layers,files:next.files};
  dirty=change;selected=null;
  preset(next.camera?(Math.hypot(next.camera.position[0]-next.camera.target[0],next.camera.position[2]-next.camera.target[2])<Math.abs(next.camera.position[1]-next.camera.target[1])*.001?'top':'orbit'):'orbit');
  if(compact.matches)fold(false);
  render();
  if(dialog.open)close();
  warning=warnings.join(' ');notice(warning,warning?12000:0);
}
async function update(fit=false){
  const warnings=await view.setLayers(state.layers,state.files,{fit});
  warning=warnings.join(' ');
  if(warning)notice(warning,11000);
  dirty=true;heading();
}
function heading(){
  const n=state.layers.length;
  $('name').textContent=state.name;$('name').title=state.name;
  $('eyebrow').textContent=(n&&state.layers.every(l=>l.type.startsWith('demo-'))?'Example scene':itemKind(state.layers)==='object'?'3D object':'Scene')+(dirty?' · Edited':'');
  $('count').textContent='Layers · '+n;
  $('meta').textContent=n?state.layers.filter(l=>l.visible).length+' of '+n+' layers visible':'Empty scene';
  $('empty').hidden=!!n;$('save').disabled=!n;
}
function settings(l){
  const editor=$('editing');editor.replaceChildren();editor.hidden=!l;
  if(!l)return;
  const label=create('label','Opacity','row'),range=create('input');
  range.type='range';range.min='0';range.max='100';range.value=Math.round(l.opacity*100);
  range.oninput=()=>{l.opacity=Number(range.value)/100;update().catch(error)};
  label.append(range);editor.append(label);
  if(!l.type.startsWith('demo-')){
    const details=create('details'),fields=create('div','','fields');
    details.append(create('summary','Position & scale'),fields);
    const params=[['x','East'],['y','North'],['z','Height'],['yaw','Rotation °'],['scale','Scale']];
    if(l.type==='obj')params.push(['axis','Up axis']);
    for(const [k,text] of params){
      const line=create('label',text),control=create(k==='axis'?'select':'input');
      if(k==='axis')control.append(new Option('Z up','z'),new Option('Y up','y'));
      else{control.type='number';control.step='any';if(k==='scale')control.min='.000001';}
      control.value=l[k];
      control.onchange=async()=>{
        const value=k==='axis'?control.value:control.valueAsNumber;
        if(k!=='axis'&&(!Number.isFinite(value)||Math.abs(value)>1e12||k==='scale'&&value<=0)){
          control.value=l[k];notice('Enter a valid value. Scale must be positive.');return;
        }
        const prev=l[k];l[k]=value;
        try{await update(k==='axis')}catch(e){l[k]=control.value=prev;error(e)}
      };
      line.append(control);fields.append(line);
    }
    details.append(button('Reset placement',()=>{
      Object.assign(l,{x:0,y:0,z:0,yaw:0,axis:'z',scale:1});settings(l);update(true).catch(error);
    }));
    editor.append(details);
  }
  const actions=create('div','','row');
  if(l.type==='obj')actions.append(button('Save object',()=>save(l)));
  actions.append(button('Remove layer',async()=>{
    const before=state.layers;
    state.layers=before.filter(r=>r!==l);
    try{await update();selected=null;render();if(!state.layers.length){state.files=[];state.name='New scene';heading()}}
    catch(e){state.layers=before;error(e)}
  },'danger'));
  editor.append(actions);
}
function render(){
  heading();const items=$('items');items.replaceChildren();
  for(const l of state.layers){
    const [glyph,tone]=types[l.type];
    const row=create('div','','layer'+(selected===l?' selected':'')+(l.visible?'':' muted'));
    const edit=button('',()=>{selected=selected===l?null:l;render()},'edit');
    edit.append(icon(glyph),create('span',l.name));edit.title=l.name+' · Edit layer';
    edit.setAttribute('aria-expanded',String(selected===l));edit.style.setProperty('--tone',tone);
    const toggle=button('',async()=>{
      l.visible=!l.visible;
      try{await update()}catch(e){l.visible=!l.visible;error(e)}
      render();
    },'toggle');
    toggle.title=(l.visible?'Hide ':'Show ')+l.name;
    toggle.setAttribute('aria-label',toggle.title);toggle.append(icon(l.visible?'eye':'off'));
    row.append(edit,toggle);items.append(row);
  }
  settings(selected);
}
function combine(input){
  const files=state.files.slice();
  let group=files.reduce((v,f)=>Math.max(v,f.group+1),0);
  const map=new Map();
  for(const file of input.files){
    if(!map.has(file.group))map.set(file.group,group++);
    file.group=map.get(file.group);files.push(file);
  }
  const layers=state.layers.concat(input.layers.map(l=>({...l,id:uid(),file:l.file<0?-1:l.file+state.files.length})));
  return {name:state.name,layers,files};
}
function inputs(fileList){
  const files=fileList.filter(f=>!f.name.startsWith('.')&&/\.(obj|mtl|jpe?g|png|webp|asc|(?:geo)?json)$/i.test(f.name));
  const obj=files.some(f=>/\.obj$/i.test(f.name)),layers=[];
  for(const [i,f] of files.entries()){
    f.group=0;
    const ext=f.name.split('.').pop().toLowerCase();
    const type=({asc:'terrain',obj:'obj',json:'geojson',geojson:'geojson'})[ext];
    // Images selected alongside an OBJ resolve only through its materials.
    if(!type&&(ext==='mtl'||obj))continue;
    layers.push(layer(type||'image',f.name,i));
  }
  if(!layers.length)throw Error('Choose an OBJ, .asc elevation grid, GeoJSON, image or .ovscene file.');
  return {name:layers[0].name.replace(/\.[^.]+$/,''),files,layers};
}
function importer(dropped){
  openModal('Import files');
  main.append($('choose').content.cloneNode(true));
  const choose=$('replace'),merge=$('merge'),summary=$('queue');
  let data;
  choose.disabled=merge.disabled=true;
  merge.hidden=!state.layers.length;
  summary.textContent='Preview files locally before you save.';
  async function picked(fileList){
    const task=++serial;data=null;
    choose.disabled=merge.disabled=true;$('info').textContent='';summary.textContent='Checking files…';
    try{
      const packages=fileList.filter(f=>/\.ovscene$/i.test(f.name));
      if(packages.length&&fileList.length!==1)throw Error('Choose one .ovscene file at a time.');
      const result=packages.length?await unpack(packages[0]):inputs(fileList);
      if(task!==serial)return;
      data=result;
      summary.textContent=data.layers.map(l=>l.name).join(' · ')+(data.layers.some(l=>l.type==='obj')?' · Matching textures load with each OBJ.':'');
      choose.disabled=merge.disabled=false;
    }catch(e){if(task===serial){summary.textContent='';error(e)}}
  }
  for(const id of ['files','folder'])$(id).onchange=e=>{picked(Array.from(e.target.files));e.target.value=''};
  async function proceed(add){
    if(!data||(!add&&!safeToReplace()))return;
    choose.disabled=merge.disabled=true;
    $('info').textContent='Building the scene…';
    try{await replace(add?combine(data):data,{change:true})}
    catch(e){error(e);choose.disabled=merge.disabled=false}
  }
  merge.onclick=()=>proceed(true);choose.onclick=()=>proceed(false);
  if(dropped)picked(dropped);
}
$('import').onclick=$('add').onclick=()=>importer();
$('new').onclick=()=>{if(safeToReplace())replace({name:'New scene',layers:[],files:[]}).catch(error)};
$('demo').onclick=()=>{if(safeToReplace())replace(example()).catch(error)};
for(const b of document.querySelectorAll('[data-click]'))b.onclick=()=>$(b.dataset.click).click();
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>{
  view?.setView(b.dataset.view);
  if(b.dataset.view!=='fit')preset(b.dataset.view==='top'?'top':'orbit');
};
$('in').onclick=()=>view?.zoom(1.25);$('out').onclick=()=>view?.zoom(.8);
window.addEventListener('dragover',e=>{e.preventDefault();$('drop').hidden=dialog.open});
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true});
window.addEventListener('drop',e=>{
  e.preventDefault();$('drop').hidden=true;
  if(e.dataTransfer.files.length&&(!dialog.open||$('queue')))importer(Array.from(e.dataTransfer.files));
});
async function save(single){
  openModal(single?'Save object':'Save '+itemKind(state.layers));
  const task=serial;
  const label=create('label','Name'),name=create('input');
  name.type='text';name.maxLength=120;name.value=single?single.name.replace(/\.obj$/i,''):state.name;
  label.append(name);
  const details=create('details'),summary=create('summary','Preparing files…'),files=create('ul');
  details.append(summary,files);
  const text=create('p',hosted?'Upload a private copy to your Workbench account. Only the listed files and their relative paths are included.':'Browser saves stay on this device. To keep a private copy online, download the .ovscene file, sign in to Workbench, then import and save it there.');
  const buttons=create('div','','actions');
  const commit=button(hosted?'Upload privately':'Save in browser',()=>write(false),'primary');
  const download=button('Download .ovscene',()=>write(true));
  buttons.append(download,commit);
  main.append(label,details,text,buttons);
  if(warning)main.insertBefore(create('p',warning),buttons);
  name.select();
  const build=()=>prepareScene({name:name.value.trim(),kind:single?'object':itemKind(state.layers),
    layers:single?[{...single,visible:true}]:state.layers,files:state.files,camera:single?null:view.getCamera()});
  let data;
  async function write(exportFile){
    if(!name.value.trim()){error(Error('Enter a name.'));return}
    commit.disabled=download.disabled=true;
    try{
      if(!data||data.manifest.name!==name.value.trim())data=await build();
      if(task!==serial)return;
      if(exportFile){
        const a=create('a');a.href=URL.createObjectURL(data.body);
        a.download=data.manifest.name.replace(/[^a-z0-9_.-]+/gi,'-')+'.ovscene';
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        $('info').textContent='Scene file prepared.';return;
      }
      $('info').textContent=hosted?'Uploading privately…':'Saving…';
      await vault.save(data);
      if(task!==serial)return;
      if(!single){state.name=data.manifest.name;dirty=false;heading()}
      close();notice('Saved “'+data.manifest.name+'” in your '+(hosted?'private':'browser')+' library.');
    }catch(e){error(e)}
    finally{commit.disabled=download.disabled=false}
  }
  commit.disabled=download.disabled=true;
  try{
    data=await build();
    if(task!==serial)return;
    const m=data.manifest;
    summary.textContent=m.layers.length+' layer'+(m.layers.length===1?'':'s')+' · '+m.files.length+' files · '+measure(data.body.size);
    for(const file of m.files)files.append(create('li',file.path));
    if(!m.files.length)files.append(create('li','Example layers and view settings'));
    commit.disabled=download.disabled=false;
  }catch(e){if(task===serial){summary.textContent='Cannot package this scene';error(e)}}
}
$('save').onclick=()=>save();
async function library(){
  openModal('My library');const task=serial;
  $('info').textContent='Loading…';
  try{
    const {scenes,used,quota}=await vault.list();
    if(task!==serial)return;
    $('info').textContent='';
    main.append(create('p',(hosted?'Private account':'This browser')+' · '+measure(used)+' of '+measure(quota)+' used'));
    if(!scenes.length)main.append(create('p','Your library is empty. Import an object or save the example scene to get started.'));
    for(const s of scenes){
      const row=create('div','','entry row'),meta=create('div');
      meta.append(create('strong',s.name),create('span',[s.kind==='object'?'Object':'Scene',new Date(s.created).toLocaleDateString(),measure(s.size)].join(' · ')));
      async function restore(add){
        if(!add&&!safeToReplace())return;
        try{
          $('info').textContent='Opening…';
          const target=await vault.open(s.id);
          if(task===serial)await replace(add?combine(target):target,{change:add});
        }catch(e){error(e)}
      }
      const open=button('Open',()=>restore(false));
      const add=button('Add',()=>restore(true));
      add.hidden=!state.layers.length;add.title='Add layers to this scene';
      const remove=button('Delete',async()=>{
        if(!confirm('Delete “'+s.name+'” from your '+(hosted?'private':'browser')+' library?'))return;
        try{await vault.remove(s.id);if(task===serial)library()}catch(e){error(e)}
      },'danger');
      row.append(meta,open,add,remove);main.append(row);
    }
    const actions=create('div','','actions');
    actions.append(button('Import files',()=>importer()));main.append(actions);
  }catch(e){error(e)}
}
$('library').onclick=library;
window.addEventListener('beforeunload',e=>{if(dirty&&!hosted){e.preventDefault();e.returnValue=''}});
window.addEventListener('pageshow',e=>{if(hosted&&e.persisted)location.reload()});
async function start(){
  try{
    view=createScene($('scene'));
    await replace(example());
    if(location.hash==='#import')importer();
    if(location.hash==='#library')library();
  }catch(e){notice(e.message,0);$('save').disabled=true}
}
start();
