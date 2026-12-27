// Keep the same local frame for every capture, including when the footprint
// changes. Coordinates are never normalized on a per-file basis.
export function captureDate(name){
  const match=/(?:^|\D)((?:19|20)\d\d)[-_.]?(\d\d)[-_.]?(\d\d)(?!\d)/.exec(name);
  if(!match)return '';
  const iso=match.slice(1).join('-');
  const day=new Date(iso+'T00:00:00Z');
  return Number.isFinite(+day) && day.toISOString().startsWith(iso) ? iso : '';
}

export function alignSurveys(rows){
  if(!rows.length)throw Error('Choose at least one scan.');
  const crs=new Set(rows.map(row=>row.cloud.crs).filter(Boolean));
  if(crs.size>1)throw Error('The coordinate systems differ. Export all scans with the same projection and vertical reference.');
  if([...crs].some(id=>/^(?:EPSG:(?:4326|4269|4258|4979|4978|4267)\b|GEOG(?:CS|CRS|RAPHICCRS)\b)/i.test(id))){
    throw Error('Export in a local projected coordinate system, such as the site’s UTM zone.');
  }
  const sorted=[...rows].sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name));
  const first=sorted[0].cloud.bounds;
  const bounds=first.slice();
  for(const {cloud:{bounds:b}} of sorted){
    const span=Math.max(b[3]-b[0],b[4]-b[1],first[3]-first[0],first[4]-first[1]);
    if(!(span>0) || !b.every(Number.isFinite))throw Error('Invalid survey extent.');
    for(let i=0;i<3;i++){
      if(Math.max(first[i]-b[i+3],b[i]-first[i+3])>span){
        throw Error('These scans are too far apart. Check the site, coordinate system, units and elevation datum.');
      }
      bounds[i]=Math.min(bounds[i],b[i]);
      bounds[i+3]=Math.max(bounds[i+3],b[i+3]);
    }
  }
  const widths=[0,1,2].map(i=>bounds[i+3]-bounds[i]);
  const extent=Math.max(...widths);
  const origin=widths.map((width,i)=>bounds[i]+width/2);
  if(!Number.isFinite(extent)||extent<=0||!origin.every(Number.isFinite))throw Error('Invalid survey extent.');
  return sorted.map(row=>({...row,bounds,extent,origin}));
}

// The common site frame uses east, north, elevation. For Y-up files the
// original negative Z axis points north. Rotation is about the model origin.
export function defaultPose(axis='z'){
  return {axis,east:0,north:0,height:0,yaw:0,scale:1,verified:false};
}
export function sitePosition(x,y,z,pose){
  const {axis,east,north,height,yaw,scale}=pose;
  if(axis==='y')[y,z]=[-z,y];
  const rad=yaw*Math.PI/180, c=Math.cos(rad)*scale, s=Math.sin(rad)*scale;
  return [east+c*x-s*y,north+s*x+c*y,height+z*scale];
}
export function placeModels(rows){
  const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  for(const {obj,pose} of rows){
    if(!['y','z'].includes(pose.axis)||!(pose.scale>0))throw Error('Check orientation and scale.');
    const b=obj.bounds;
    for(const x of [b[0],b[3]])for(const y of [b[1],b[4]])for(const z of [b[2],b[5]]){
      sitePosition(x,y,z,pose).forEach((v,i)=>{
        bounds[i]=Math.min(bounds[i],v);
        bounds[i+3]=Math.max(bounds[i+3],v);
      });
    }
  }
  const size=[0,1,2].map(i=>bounds[i+3]-bounds[i]);
  const extent=Math.max(...size);
  if(!Number.isFinite(extent)||extent<1e-7||extent>1e10)
    throw Error('The model extent is invalid. Check site coordinates and scale.');
  const origin=size.map((v,i)=>bounds[i]+v/2);
  return rows.map(row=>({...row,bounds,extent,origin}))
    .sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name));
}
