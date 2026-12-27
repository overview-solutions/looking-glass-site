// Local Wavefront OBJ only. Keep source XYZ at double precision, and UVs per
// triangle corner so seams don't require copies of the surveyed positions.
const chunkBytes = 512 * 1024;
const maxLine = 256 * 1024;

function resize(array, size, cap) {
  if (size <= array.length) return array;
  const next = new array.constructor(Math.min(cap, Math.max(size, 3072, 2 * array.length)));
  next.set(array);
  return next;
}

export async function readMesh(file, {limit = 1500000} = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1500000)
    throw Error('Expected an OBJ triangle limit between 1 and 1,500,000.');
  const maxVertices = Math.max(65536, limit * 3);
  const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  let positions = new Float64Array(), texcoords = new Float32Array();
  let indices = new Uint32Array(), uvs = new Float32Array(), colors;
  let vertexCount = 0, texCount = 0, normalCount = 0, corners = 0, hasUVs = false;
  let line = 0, material = '', group;
  const libraries = new Set(), groups = [];
  function fail(message) { throw Error('OBJ line ' + line + ' · ' + message); }
  function number(text) {
    const n = Number(text);
    if (!Number.isFinite(n) || Math.abs(n) > 3.4e38 || !/^[+\-.\d]/.test(text))
      fail('Invalid or missing coordinate.');
    return n;
  }
  function index(text, length, kind) {
    const n = Number(text);
    if (!Number.isInteger(n) || !n || n > length || n < -length || !/^[+-]?\d+$/.test(text))
      fail('Invalid ' + kind + ' index.');
    return n < 0 ? length + n : n - 1;
  }
  function corner(token) {
    const fields = token.split('/');
    if (fields.length > 3) fail('Invalid face.');
    const v = index(fields[0], vertexCount, 'vertex');
    const uv = fields[1] ? index(fields[1], texCount, 'texture') : -1;
    if (fields[2]) index(fields[2], normalCount, 'normal');
    return {v, uv};
  }
  function emit({v, uv}) {
    indices[corners] = v;
    if (uv >= 0) {
      hasUVs = true;
      uvs[2 * corners] = texcoords[2 * uv];
      uvs[2 * corners + 1] = texcoords[2 * uv + 1];
    }
    corners++;
  }

  function record(text) {
    const cut = text.indexOf('#');
    const row = (cut < 0 ? text : text.slice(0, cut)).trim();
    if (!row) return;
    const space = row.search(/\s/);
    const key = space < 0 ? row : row.slice(0, space);
    const rest = space < 0 ? '' : row.slice(space).trim();
    if (key === 'usemtl') {
      if (rest.length > 2048) fail('Material name too long.');
      material = rest;
    } else if (key === 'mtllib') {
      // Accept multiple libraries on a line and filenames containing spaces.
      for (const name of rest.match(/"[^"]+"|.+?\.mtl(?=\s|$)|.+$/gi) || []) {
        const path = name.trim().replace(/^"(.*)"$/, '$1');
        if (path.length > 2048 || libraries.size >= 512) fail('Too many or oversized material references.');
        libraries.add(path);
      }
    } else if (key === 'v') {
      if (vertexCount >= maxVertices) fail('Too many vertices. Export a lower-resolution mesh.');
      const values = rest.split(/\s+/);
      const offset = 3 * vertexCount;
      positions = resize(positions, offset + 3, maxVertices * 3);
      for (let i = 0; i < 3; i++) {
        const value = number(values[i]);
        positions[offset + i] = value;
        bounds[i] = Math.min(value, bounds[i]);
        bounds[i + 3] = Math.max(value, bounds[i + 3]);
      }
      if (values.length >= 6 || colors) {
        if (!colors) colors = new Float32Array(offset).fill(1);
        colors = resize(colors, offset + 3, maxVertices * 3);
        const rgb = values.length < 6 ? [1,1,1] : values.slice(3,6).map(number);
        const scale = Math.max(...rgb) > 1 ? 255 : 1;
        for (let i = 0; i < 3; i++) colors[offset + i] = Math.max(0, Math.min(1, rgb[i] / scale));
      }
      vertexCount++;
    } else if (key === 'vt') {
      if (texCount >= maxVertices) fail('Too many texture coordinates. Export a lower-resolution mesh.');
      const values = rest.split(/\s+/);
      texcoords = resize(texcoords, (texCount + 1) * 2, maxVertices * 2);
      texcoords[texCount * 2] = number(values[0]);
      texcoords[texCount * 2 + 1] = number(values[1] ?? '0');
      texCount++;
    } else if (key === 'vn') {
      // The renderer derives normals. Keep the index count for v//vn validation.
      normalCount++;
    } else if (key === 'f') {
      const tokens = rest.split(/\s+/);
      if (tokens.length < 3) fail('A face needs at least three vertices.');
      const count = (tokens.length - 2) * 3;
      if (corners + count > limit * 3)
        fail('More than ' + limit.toLocaleString('en-US') + ' triangles. Export a lower-resolution mesh or load fewer flights.');
      if (!group || group.material !== material) {
        if (groups.length >= 16384) fail('Too many material changes. Merge faces by material before export.');
        group = {start:corners, count:0, material};
        groups.push(group);
      }
      group.count += count;
      indices = resize(indices, corners + count, limit * 3);
      uvs = resize(uvs, (corners + count) * 2, limit * 6);
      // Drone meshes are triangulated. A fan also covers convex polygons.
      const first = corner(tokens[0]);
      let previous = corner(tokens[1]);
      for (let i = 2; i < tokens.length; i++) {
        const next = corner(tokens[i]);
        emit(first);
        emit(previous);
        emit(next);
        previous = next;
      }
    }
  }

  const decoder = new TextDecoder();
  let pending = '', continuation = '';
  function parseLine(text) {
    line++;
    const row = continuation + text;
    if (row.length > maxLine) fail('Line too long. Choose a text OBJ export.');
    if (row.endsWith('\\')) {
      continuation = row.slice(0,-1) + ' ';
    } else {
      continuation = '';
      record(row);
    }
  }
  for (let start = 0; start < file.size; start += chunkBytes) {
    const bytes = await file.slice(start, start + chunkBytes).arrayBuffer();
    const lines = (pending + decoder.decode(bytes, {stream:true})).split('\n');
    pending = lines.pop();
    if (pending.length > maxLine) fail('Line too long. Choose a text OBJ export.');
    for (const text of lines) parseLine(text.endsWith('\r') ? text.slice(0,-1) : text);
  }
  parseLine(pending + decoder.decode());
  if (continuation) fail('Incomplete OBJ line.');
  if (!corners) throw Error('No mesh faces found. Choose an OBJ export with vertices and faces.');
  return {
    positions:positions.slice(0,3 * vertexCount), indices:indices.slice(0,corners),
    uvs:uvs.slice(0,2 * corners), hasUVs, bounds, groups, libraries:[...libraries],
    ...(colors ? {colors:colors.slice(0,3 * vertexCount)} : {})
  };
}
