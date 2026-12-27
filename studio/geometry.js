// Site space is [east, north, elevation]. All projected inputs must use
// the same linear units, projection, and vertical datum. No CRS is inferred
// from OBJ meshes or a stand-alone ASCII grid's filename.
const finite = n => Number.isFinite(n) && Math.abs(n) < 1e12;
const fail = msg => { throw new Error(msg); };
export const clamp = (x, low=0, high=1) => Math.max(low,Math.min(x,high));
export const center = b => [0,1,2].map(k=>(b[k]+b[k+3])/2);
export const extent = b => Math.max(...[0,1,2].map(k=>b[k+3]-b[k]));
export function union(boxes) {
  const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  for(const box of boxes) for(let k=0;k<3;k++){
    b[k]=Math.min(b[k],box[k]); b[k+3]=Math.max(b[k+3],box[k+3]);
  }
  return b;
}

function raster(nx,ny,w,s,dx,dy,h) {
  let lo=Infinity,hi=-Infinity;
  for(const z of h)if(finite(z)){lo=Math.min(lo,z);hi=Math.max(hi,z);}
  if(!finite(lo))fail('No usable elevations in this grid.');
  const e=w+(nx-1)*dx,n=s+(ny-1)*dy;
  // Interpolate the same diagonal used by the terrain triangle indices.
  function sample(x,y){
    if(x<w||y<s||x>e||y>n)return NaN;
    const u=clamp((x-w)/dx,0,nx-1), v=clamp((n-y)/dy,0,ny-1);
    const i=Math.min(nx-2,Math.floor(u)),j=Math.min(ny-2,Math.floor(v));
    const a=u-i,b=v-j,k=j*nx+i;
    const weighted=(w,z)=>w<1e-10?0:w*z;
    return a+b<=1 ? weighted(1-a-b,h[k])+weighted(a,h[k+1])+weighted(b,h[k+nx]) :
      weighted(a+b-1,h[k+nx+1])+weighted(1-b,h[k+1])+weighted(1-a,h[k+nx]);
  }
  return {nx,ny,w,s,e,n,dx,dy,h,bounds:[w,s,lo,e,n,hi],sample};
}

export function parseGrid(text) {
  const tokens=text.matchAll(/\S+/g);
  const header={}; let token=tokens.next().value?.[0];
  while(token && /^(ncols|nrows|xllcorner|yllcorner|xllcenter|yllcenter|cellsize|nodata_value)$/i.test(token)){
    const key=token.toLowerCase(),value=Number(tokens.next().value?.[0]);
    if(key in header || !finite(value))fail('Invalid ASCII grid header.');
    header[key]=value;
    token=tokens.next().value?.[0];
  }
  const {ncols:cols,nrows:rows,cellsize:step,nodata_value:nodata=-9999}=header;
  const x=header.xllcenter??(header.xllcorner+step/2);
  const y=header.yllcenter??(header.yllcorner+step/2);
  if(![cols,rows].every(n=>Number.isInteger(n)&&n>=2)||cols*rows>16000000||
    !(step>0)||![x,y,x+cols*step,y+rows*step].every(finite))
    fail('Choose an ESRI ASCII grid with a lower-left origin, positive cell size, at least 2 rows and columns, and at most 16 million cells.');
  // Keep the first and last cell centers when sampling very dense DEMs.
  const nx=Math.min(cols,769),ny=Math.min(rows,769),h=new Float64Array(nx*ny);
  const dx=(cols-1)/(nx-1),dy=(rows-1)/(ny-1);
  let p=0;
  for(let j=0;j<rows;j++){
    const keep=Math.round(p*dy)===j;
    let q=0;
    for(let i=0;i<cols;i++){
      const z=Number(token);
      if(!finite(z))fail('Invalid or incomplete elevation values.');
      if(keep&&Math.round(q*dx)===i)h[p*nx+q++]=z===nodata?NaN:z;
      token=tokens.next().value?.[0];
    }
    if(keep)p++;
  }
  if(token!==undefined)fail('More elevations than declared by ncols and nrows.');
  return raster(nx,ny,x,y,step*dx,step*dy,h);
}

export function parseGeo(text) {
  let doc;
  try {doc=JSON.parse(text);} catch {fail('Choose a valid GeoJSON file.');}
  const parts=[];
  let count=0,objects=0;
  const bounds=[Infinity,Infinity,0,-Infinity,-Infinity,0];
  function coord(v){
    if(!Array.isArray(v)||v.length<2||!finite(v[0])||!finite(v[1])||(v.length>2&&!finite(v[2])))
      fail('Invalid GeoJSON coordinates.');
    if(++count>250000)fail('Simplify this layer to 250,000 coordinates or fewer.');
    for(let k=0;k<2;k++){
      bounds[k]=Math.min(bounds[k],v[k]);bounds[k+3]=Math.max(bounds[k+3],v[k]);
    }
    return v.slice(0,3);
  }
  function line(values,minimum=2){
    if(!Array.isArray(values)||values.length<minimum)fail('Invalid GeoJSON line or polygon ring.');
    return values.map(coord);
  }
  function walk(g,depth=0){
    if(g===null)return;
    if(depth>12||++objects>50000)fail('Simplify the GeoJSON collection.');
    const c=g?.coordinates;
    const list=values=>{if(!Array.isArray(values))fail('Invalid GeoJSON collection.');return values;};
    switch(g?.type){
      case 'FeatureCollection':return list(g.features).forEach(f=>walk(f,depth+1));
      case 'Feature':return walk(g.geometry,depth+1);
      case 'GeometryCollection':return list(g.geometries).forEach(f=>walk(f,depth+1));
      case 'Point':parts.push({kind:'point',rings:[[coord(c)]]});break;
      case 'LineString':parts.push({kind:'line',rings:[line(c)]});break;
      case 'Polygon':{
        if(!list(c).length)fail('Empty GeoJSON polygon.');
        const rings=c.map(r=>{
          const path=line(r,4);
          if(path[0][0]!==path.at(-1)[0]||path[0][1]!==path.at(-1)[1])fail('GeoJSON polygon rings must close.');
          return path;
        });
        parts.push({kind:'polygon',rings});break;
      }
      case 'MultiPoint':case 'MultiLineString':case 'MultiPolygon':
        return list(c).forEach(v=>walk({type:g.type.slice(5),coordinates:v},depth+1));
      default:fail('Unsupported GeoJSON geometry.');
    }
  }
  walk(doc);
  if(!parts.length)fail('No geometry in this GeoJSON file.');
  const geographic=bounds[0]>=-180&&bounds[3]<=180&&bounds[1]>=-90&&bounds[4]<=90;
  return {parts,bounds,geographic};
}

// A local equirectangular approximation for geographic features. Never
// interpret a projected easting/northing as WGS84 to place an overlay.
export function geographicFrame(lon,lat) {
  const dy=6378137*Math.PI/180,dx=dy*Math.cos(lat*Math.PI/180);
  return ([x,y,z])=>[(x-lon)*dx,(y-lat)*dy,z];
}

// A fictional estuary, built in metres without remote tiles or imagery.
const sq=x=>x*x;
const hump=(x,y,a,b,c,d)=>Math.exp(-sq((x-a)/c)-sq((y-b)/d));
export const riverX=y=>52*Math.sin(y*.018+1.74)+105*Math.sin(y*.0074-1.12)+44;
export const waterZ=y=>Math.max(0,(y+142)*.037);
export function islandGrid(){
  const nx=385,ny=289,step=4,h=new Float64Array(nx*ny);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=(i-192)*step, y=(144-j)*step;
    // Warp the coast and ridgelines at several wavelengths.
    const u=x+23*Math.sin(.037*y+.023*x)+34*Math.cos(.012*y-.006*x);
    const v=y+28*Math.sin(.015*x+.005*y)+16*Math.cos(.032*x-.013*y);
    const inland=1-sq((u-10)/700)-sq((v-.12*u)/482);
    const rough=Math.sin(.071*x+.026*y)*Math.cos(.082*y-.013*x)*1.8+
      Math.sin(.022*x-.035*y)*3.5+Math.cos(.39*x+.18*y)*Math.sin(.165*y-.09*x)*.72;
    const ridges=172*hump(u,v,-303,127,198,168)+112*hump(u,v,-474,-116,120,145)+
      194*hump(u,v,267,230,211,191)+76*hump(u,v,414,-42,159,179)+
      40*hump(u,v,177,-205,80,87)+87*hump(u,v,-108,240,155,133);
    const tide=waterZ(y), channel=Math.abs(x-riverX(y));
    const z=42*inland+ridges*clamp(inland*2)+rough*(.45+Math.max(0,inland))-
      47*hump(u,v,-3,-398,212,167)-36*hump(u,v,591,13,183,59);
    const floor=tide-3+Math.max(0,channel-(15+clamp(-y*.005)*20))*.41;
    const shore=Math.min(z, floor+Math.max(0,channel-75)*.32+
      Math.max(0,y-250)*.6+Math.max(0,-y-286)*.10);
    h[j*nx+i]=Math.max(-52,shore);
  }
  return raster(nx,ny,-768,-576,step,step,h);
}
