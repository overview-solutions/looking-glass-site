import { projects,villageProjects,views,overviewRepos,scodeRepos,battelleRepo,floodplains } from './projects.js';

const el=id=>document.getElementById(id);
const modal=el('dialog'), body=el('body'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
const svg='http://www.w3.org/2000/svg';
const contact='mailto:adam@overview.solutions';
function tag(type,cls='',text=''){
  const node=document.createElement(type);
  if(cls)node.className=cls;
  if(text)node.textContent=text;
  return node;
}
function icon(id){
  const box=document.createElementNS(svg,'svg'),use=document.createElementNS(svg,'use');
  box.setAttribute('aria-hidden','true');use.setAttribute('href','#'+id);box.append(use);return box;
}
function link(text,href,cls='textbtn'){
  const a=tag('a',cls,text);
  a.href=href;
  if(cls==='primary'||cls==='textbtn')a.append(icon('diag'));
  return a;
}
function external(label,url,context,cls='textbtn'){
  const a=link(label,url,cls);
  a.target='_blank';
  a.rel='noopener noreferrer';
  a.setAttribute('aria-label',context+' (opens in a new tab)');
  return a;
}
function photo(project){
  const img=tag('img');
  img.loading='lazy';img.decoding='async';
  img.src='/assets/'+project.image;img.alt=project.alt;
  return img;
}
function show(name,label){
  const title=tag('h2','',name);title.id='dialogTitle';
  const panel=tag('div','panel');
  panel.append(tag('div','eyebrow',label),title);
  body.replaceChildren(panel);
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  return panel;
}
modal.querySelector('.dismiss').onclick=()=>modal.close();
modal.onclick=e=>{if(e.target===modal){
  const r=modal.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
}};
modal.onclose=()=>{
  body.replaceChildren();
  if(projects.some(p=>'#'+p.id===location.hash))history.replaceState(null,'','#projects');
};
function repoLinks({name,repo,url,action='Open demo'},extra=[]){
  const links=tag('div','repoLinks');
  const add=(label,href)=>links.append(external(label,href,label+' · '+name));
  if(url)add(action,url);
  for(const [label,href] of extra)add(label,href);
  if(repo)add('GitHub','https://github.com/'+repo);
  return links;
}
const volunteerRepos=new Set(villageProjects.map(p=>p.repository));
const directory=[
  ['Overview Solutions',overviewRepos.filter(repo=>!volunteerRepos.has(repo))],
  ['IEEE Smart Village · Volunteer work',overviewRepos.filter(repo=>volunteerRepos.has(repo))],
  ['Smart Columbus · SCODE meetup',scodeRepos],
  ['Ohio State · Battelle Center',[battelleRepo]]
];
for(const [name,repos] of directory){
  const group=tag('section'), list=tag('ul');
  for(const item of repos){
    const row=tag('li'),title=tag('div','repoTitle',item.name);
    title.append(tag('span','',item.repo));
    row.append(title,repoLinks(item));
    list.append(row);
  }
  group.append(tag('h3','eyebrow',name),list);
  el('repoGroups').append(group);
}
el('repoCount').textContent=directory.reduce((n,[,repos])=>n+repos.length,0);
el('repositories').hidden=false;
function videoGallery(videos){
  const grid=tag('div','demos');
  for(const video of videos){
    const a=external(video.title,video.url,'Watch '+video.title+' on YouTube · '+video.duration,'demo');
    const preview=tag('span','still');
    preview.append(photo(video),tag('span','runtime',video.duration));
    a.prepend(preview);
    grid.append(a);
  }
  return grid;
}
function dataStories(p){
  const grid=tag('div','stories');
  for(const item of p.stories){
    const article=tag('article'),figure=tag('figure');
    const source=external('',item.creditUrl,'View original image · '+item.credit,'storyImage');
    source.append(photo(item));
    figure.append(source);
    article.append(figure,tag('h4','',item.title),tag('p','',item.text),repoLinks({name:item.title},item.links));
    grid.append(article);
  }
  return grid;
}
function story(p){
  const panel=show(p.title,p.category);
  if(p.stories){
    panel.append(tag('p','',p.intro),repoLinks({name:p.title},p.sources),
      tag('h3','eyebrow','Data stories & visualizations'),dataStories(p),
      tag('h3','eyebrow','SCODE meetup'));
  }
  panel.append(tag('p','',p.detail));
  if(p.videos){
    panel.append(tag('h3','eyebrow','Related videos · Thinking in 3D'),videoGallery(p.videos));
  }else{
    body.prepend(photo(p));
    const tags=tag('ul','tags');
    p.tools.forEach(t=>tags.append(tag('li','',t)));
    panel.append(tags);
  }
  panel.append(tag('p','small',p.note),repoLinks(p.repository||{name:p.title},p.links),
    link('Discuss this project',contact+'?subject='+encodeURIComponent(p.title),'primary'));
}
function projectCard(p){
  const b=tag('button','card');
  const figure=tag('span','thumb'),ar=tag('span','circle');
  ar.append(icon('diag'));figure.append(photo(p),ar);
  b.append(figure,tag('span','meta',p.category),tag('strong','',p.title),tag('span','summary',p.line));
  b.onclick=()=>story(p);b.setAttribute('aria-label','Explore '+p.title);
  b.id=p.id;
  return b;
}
const projectNumber=n=>String(n).padStart(2,'0');
el('featuredRange').textContent='01 — '+projectNumber(projects.length);
el('villageRange').textContent=projectNumber(projects.length+1)+' — '+projectNumber(projects.length+villageProjects.length);
el('cards').append(...projects.map(projectCard));
el('villageCards').append(...villageProjects.map(projectCard));
function projectBookmark(){
  if(modal.open||!['/','/index.html'].includes(location.pathname))return;
  const project=projects.find(p=>'#'+p.id===location.hash);
  if(project)story(project);
}
window.addEventListener('hashchange',projectBookmark);
projectBookmark();
const concept=external(floodplains.name,floodplains.url,floodplains.name);
concept.setAttribute('aria-describedby','conceptStatus');
el('conceptStatus').before(concept);
el('concept').hidden=false;
el('credits').onclick=()=>{
  const panel=show('Image credits','Overview Solutions');
  panel.append(tag('p','','The Overview Solutions mark, Earth at night and drone photo come from the Looking Glass site archive. Video previews come from Thinking in 3D.'),
    link('Aurora Australis, as seen from the ISS · ESA/NASA, André Kuipers','https://www.esa.int/ESA_Multimedia/Images/2012/03/Aurora_Australis_as_seen_from_the_ISS'),
    link('Aurora photograph · CC BY-SA 3.0 IGO','https://creativecommons.org/licenses/by-sa/3.0/igo/'),
    link('Sundarbans · NASA Earth Observatory / Landsat','https://science.nasa.gov/earth/earth-observatory/sundarbans-bangladesh-7028/'),
    link('Little Bahama Bank · NASA / ISS049-E-41356','https://science.nasa.gov/earth/earth-observatory/little-bahama-bank-89060/'),
    ...projects.filter(p=>p.creditUrl&&!p.videos).map(p=>link(p.credit,p.creditUrl)),
    ...projects.flatMap(p=>(p.videos||[]).map(v=>link(v.title+' · Thinking in 3D',v.url))),
    ...projects.flatMap(p=>(p.stories||[]).map(s=>link(s.credit,s.creditUrl))),
    ...villageProjects.map(p=>link(p.credit,'https://github.com/'+p.repository.repo+'/blob/'+p.source)),
    link('Manrope · SIL Open Font License','/assets/Manrope-LICENSE.txt'));
};

// The document carries the photography. Only the sticky navigation
// needs a variable background as text approaches the top of the screen.
let scene=0, anim, frame=0;
const hero=document.querySelector('.hero'),orb=el('orb'),ambient=el('ambient'),mast=el('top');
function updateMast(){
  frame=0;
  const t=Math.max(0,Math.min(1,scrollY/(hero.offsetHeight*.45)));
  mast.style.setProperty('--bar',t*t*(3-2*t));
}
function scheduleMast(){
  if(!frame)frame=requestAnimationFrame(updateMast);
}
function shift(dir){
  scene=(scene+dir+views.length)%views.length;
  const [name,file,alt]=views[scene];
  ambient.src=orb.src='/assets/'+file;orb.alt=alt;
  el('viewName').textContent=name;el('viewNo').textContent='0'+(scene+1)+' / 03';
  anim?.cancel();
  if(!reduced.matches)anim=orb.animate([{opacity:.25},{opacity:1}],{duration:500,easing:'ease-out'});
}
el('prev').onclick=()=>shift(-1);
el('nextView').onclick=()=>shift(1);
let startX;
hero.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||e.target.closest('a,button'))return;
  startX=e.clientX;
  hero.setPointerCapture(e.pointerId);
};
hero.onpointercancel=()=>{startX=null};
hero.onpointerup=e=>{
  if(e.isPrimary&&startX!=null&&Math.abs(e.clientX-startX)>40)shift(e.clientX>startX?-1:1);
  startX=null;
};
window.addEventListener('scroll',scheduleMast,{passive:true});
window.addEventListener('resize',scheduleMast);
window.addEventListener('pageshow',scheduleMast);
updateMast();
