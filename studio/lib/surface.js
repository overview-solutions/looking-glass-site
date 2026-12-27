import * as THREE from './vendor/three.module.js';
import {sitePosition} from './survey.js';

// Expand UV seams only for the two visible dates. Subtract a common origin
// before narrowing to Float32, even when easting/northing are large.
export function buildSurface({obj,pose,origin},draw,report){
  const {positions,indices,uvs,hasUVs,groups,colors}=obj.mesh;
  const {materials}=obj;
  const geometry=new THREE.BufferGeometry();
  const xyz=new Float32Array(indices.length*3);
  const rgb=colors ? new Float32Array(xyz.length) : null;
  const zUp=pose.axis==='z',rad=pose.yaw*Math.PI/180;
  const c=Math.cos(rad)*pose.scale,s=Math.sin(rad)*pose.scale;
  const offset=sitePosition(0,0,0,pose).map((v,k)=>v-origin[k]);
  for(let i=0;i<indices.length;i++){
    const k=indices[i]*3,j=i*3;
    const x=positions[k],y=zUp?positions[k+1]:-positions[k+2],z=zUp?positions[k+2]:positions[k+1];
    xyz[j]=offset[0]+c*x-s*y;
    xyz[j+1]=offset[2]+pose.scale*z;
    xyz[j+2]=-offset[1]-s*x-c*y;
    if(rgb){
      rgb[j]=colors[k];rgb[j+1]=colors[k+1];rgb[j+2]=colors[k+2];
    }
  }
  geometry.setAttribute('position',new THREE.BufferAttribute(xyz,3));
  if(rgb)geometry.setAttribute('color',new THREE.BufferAttribute(rgb,3));
  if(hasUVs)geometry.setAttribute('uv',new THREE.BufferAttribute(uvs,2));
  geometry.computeVertexNormals();
  const keys=new Map(),surfaces=[],pending=new Map();
  for(const {material,start,count} of groups){
    if(!keys.has(material)){
      const entry=materials.get(material)||materials.get('')||
        (!material && materials.size===1?materials.values().next().value:null);
      const color=entry?new THREE.Color(...entry.color):new THREE.Color(rgb?0xffffff:0xaabdc6);
      const mat=new THREE.MeshLambertMaterial({color,vertexColors:!!rgb,side:THREE.DoubleSide});
      if(material&&!entry)report('No local material found for '+material+'.');
      if(entry?.texture){
        if(hasUVs){
          if(!pending.has(entry.texture))pending.set(entry.texture,[]);
          pending.get(entry.texture).push(mat);
        }else report('The OBJ has no texture coordinates.');
      }
      keys.set(material,surfaces.length);
      surfaces.push(mat);
    }
    geometry.addGroup(start,count,keys.get(material));
  }
  const mesh=new THREE.Mesh(geometry,surfaces);
  let released=false;
  const textures=[];
  geometry.addEventListener('dispose',()=>{
    released=true;
    for(const texture of textures){
      texture.dispose();
      texture.image.close();
    }
  });
  // Decode one local texture at a time. Limit the combined GPU footprint
  // of texture atlases while keeping the original files untouched.
  async function decode(){
    const edge=Math.min(4096,Math.floor(Math.sqrt(16777216/Math.max(1,pending.size))));
    for(const [file,targets] of pending){
      if(released)return;
      try{
        let image=await createImageBitmap(file,{imageOrientation:'flipY'});
        if(released){image.close();return;}
        const ratio=edge/Math.max(image.width,image.height);
        if(ratio<1){
          const original=image;
          try{
            image=await createImageBitmap(original,{
              resizeWidth:Math.max(1,Math.round(original.width*ratio)),
              resizeHeight:Math.max(1,Math.round(original.height*ratio)),resizeQuality:'high'
            });
          }finally{original.close();}
        }
        if(released){image.close();return;}
        const texture=new THREE.Texture(image);
        textures.push(texture);
        texture.colorSpace=THREE.SRGBColorSpace;
        texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
        texture.flipY=false;
        texture.needsUpdate=true;
        for(const target of targets){target.map=texture;target.needsUpdate=true;}
        draw();
      }catch{
        if(!released)report('Could not decode '+file.name+'. Showing the base material.');
      }
    }
  }
  decode();
  return mesh;
}
