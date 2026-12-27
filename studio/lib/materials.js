// Resolve Wavefront sidecars exclusively against files in the local selection.
// Folder selection retains paths, so different flights can both use "atlas.jpg".
const image = /\.(?:png|jpe?g|webp)$/i;
const extensions = ['jpg','jpeg','png','webp'];
const unquote = s => s.replace(/^(["'])(.*)\1$/, '$2');
const pathOf = file => (file.webkitRelativePath || file.name).replaceAll('\\', '/');
const key = path => path.normalize('NFC').toLowerCase();

function relativeTo(owner, reference) {
  const path = unquote(reference.trim()).replace(/\\ /g,' ').replaceAll('\\','/');
  if (!path || path.startsWith('/') || /[:\0]/.test(path)) return null;
  const parts = pathOf(owner).split('/').slice(0, -1);
  for (const part of path.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      // Never traverse above the selected folder or into another selection.
      if (parts.length <= 1) return null;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join('/');
}

// A map_Kd entry can begin with texture options. Leave the rest of the
// filename intact, including spaces and Windows directory separators.
function mapFile(text) {
  let rest = text;
  while (rest.startsWith('-')) {
    const option = /^-(\w+)\s+/.exec(rest);
    if (!option) break;
    rest = rest.slice(option[0].length);
    if (/^[ost]$/i.test(option[1])) {
      for (let i = 0; i < 3; i++) {
        const num = /^([-+.0-9eE]+)\s+/.exec(rest);
        if (!num || !Number.isFinite(Number(num[1]))) break;
        rest = rest.slice(num[0].length);
      }
    } else {
      const count = option[1].toLowerCase() === 'mm' ? 2 : 1;
      for (let i = 0; i < count; i++) rest = rest.replace(/^\S+\s+/, '');
    }
  }
  return rest;
}

export async function readMaterials(file, libraries, files) {
  const materials = new Map(), problems = new Set(), paths = new Map();
  for (const candidate of files) {
    const path = key(pathOf(candidate));
    if (!paths.has(path)) paths.set(path, []);
    paths.get(path).push(candidate);
  }

  function lookup(owner, references, type, optional = false) {
    const matches = new Set();
    let valid = false;
    for (const reference of references) {
      const path = relativeTo(owner, reference);
      if (!path || !type.test(path)) {
        problems.add('Unsupported local reference: '+reference);
        continue;
      }
      // The regular file chooser strips subfolder names. A unique loose
      // file is safe only when the owner also has no folder information.
      valid = true;
      const exact = paths.get(key(path));
      const loose = !owner.webkitRelativePath && paths.get(key(path.split('/').pop()));
      for (const match of exact || loose || []) matches.add(match);
    }
    if (matches.size === 1) return matches.values().next().value;
    if (matches.size > 1) problems.add('Ambiguous sidecar: '+references.join(', ')+'. Select the parent folder to preserve flight paths.');
    else if (valid && !optional) problems.add('Missing local file: '+references.join(', '));
    return null;
  }

  const stem = file.name.replace(/\.obj$/i, '');
  const mtls = new Set();
  for (const reference of libraries) {
    const library = lookup(file, [reference], /\.mtl$/i);
    if (library) mtls.add(library);
  }
  if (!mtls.size) {
    const library = lookup(file, [stem+'.mtl'], /\.mtl$/i, true);
    if (library) mtls.add(library);
  }
  if (!mtls.size) {
    const texture = lookup(file, extensions.map(ext => stem+'.'+ext), image, true);
    if (texture) materials.set('', {color:[1,1,1], texture});
  }

  let remaining = 8 * 1024 * 1024;
  for (const library of mtls) {
    if (library.size > remaining) {
      problems.add('Skipped large material library: '+library.name);
      continue;
    }
    remaining -= library.size;
    let content;
    try { content = await library.text(); }
    catch { problems.add('Could not read '+library.name); continue; }
    let material;
    for (const raw of content.split(/\r\n?|\n/)) {
      if (raw.length > 8192) {
        problems.add('Skipped a long material entry in '+library.name);
        continue;
      }
      const comment = raw.indexOf('#');
      const line = (comment < 0 ? raw : raw.slice(0, comment)).trim();
      const entry = /^(newmtl|Kd|map_Kd)\s+(.+)$/i.exec(line);
      if (!entry) continue;
      const field = entry[1].toLowerCase(), value = entry[2];
      if (field === 'newmtl') {
        const name = unquote(value);
        material = {color:[1,1,1], texture:null};
        materials.set(name, material);
      } else if (material && field === 'kd') {
        const rgb = value.split(/\s+/).slice(0,3).map(Number);
        if (rgb.length === 3 && rgb.every(Number.isFinite))
          material.color = rgb.map(channel => Math.min(1, Math.max(channel, 0)));
      } else if (material && field === 'map_kd') {
        material.texture = lookup(library, [mapFile(value)], image);
      }
    }
  }
  const dependencies=new Set(mtls);
  for(const value of materials.values())if(value.texture)dependencies.add(value.texture);
  return {materials, dependencies, warnings:[...problems]};
}
