import { MercatorCoordinate } from 'maplibre-gl';

function hexToRgb(hex) {
  const clean = (hex || '#4ade80').replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

const VERT_SRC = `
  uniform mat4 u_matrix;
  attribute vec3 a_pos;
  attribute vec4 a_color;
  varying vec4 v_color;
  void main() {
    gl_Position = u_matrix * vec4(a_pos, 1.0);
    v_color = a_color;
  }
`;

const FRAG_SRC = `
  precision mediump float;
  varying vec4 v_color;
  void main() {
    gl_FragColor = v_color;
  }
`;

function compileShader(gl, type, src) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('LinkBeam3D shader error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * Custom MapLibre 3D WebGL layer that renders:
 *  1. An airborne 3D Line-of-Sight radio beam (crossed ribbon for visibility from all angles)
 *  2. A semi-transparent vertical clearance curtain down to the 3D terrain surface
 *  3. The suspended 3D 1st Fresnel lower boundary curve
 */
export function createLinkBeam3DLayer(id = 'meshrf-link-beam-3d') {
  let glRef = null;
  let mapRef = null;
  let program = null;
  let aPos = -1;
  let aColor = -1;
  let uMatrix = null;

  let triBuffer = null;
  let triVertexCount = 0;
  let lineBuffer = null;
  let lineVertexCount = 0;

  let state = {
    profileWithStats: null,
    positions: null,
    color: '#4ade80',
    exaggeration: 1.5,
  };

  function rebuildGeometry() {
    if (!glRef || !mapRef) return;
    const gl = glRef;
    const { profileWithStats, positions, color, exaggeration } = state;

    const [r, g, b] = hexToRgb(color);
    const tris = []; // interleaved [x, y, z, r, g, b, a]
    const lines = [];

    const pushVert = (arr, x, y, z, cr, cg, cb, ca) => {
      arr.push(x, y, z, cr, cg, cb, ca);
    };

    let pts = [];
    if (profileWithStats && profileWithStats.length >= 2) {
      pts = profileWithStats
        .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
        .map((p) => ({
          lat: p.lat,
          lng: p.lng,
          terrain: (p.elevation ?? 0) * exaggeration,
          los: (p.losHeight ?? p.elevation ?? 0) * exaggeration,
          f1Bottom: ((p.losHeight ?? 0) - (p.f1Radius ?? 0)) * exaggeration,
          obstructed: (p.losHeight ?? 0) <= (p.effectiveTerrain ?? p.elevation ?? 0),
        }));
    } else if (positions && positions.length >= 2) {
      const [p1, p2] = positions;
      const e1 = (mapRef.queryTerrainElevation([p1.lng, p1.lat]) || 0);
      const e2 = (mapRef.queryTerrainElevation([p2.lng, p2.lat]) || 0);
      pts = [
        { lat: p1.lat, lng: p1.lng, terrain: e1, los: e1 + 15 * exaggeration, f1Bottom: e1, obstructed: false },
        { lat: p2.lat, lng: p2.lng, terrain: e2, los: e2 + 15 * exaggeration, f1Bottom: e2, obstructed: false },
      ];
    }

    if (pts.length < 2) {
      triVertexCount = 0;
      lineVertexCount = 0;
      return;
    }

    // Project points to Mercator world space
    const proj = pts.map((p) => {
      const top = MercatorCoordinate.fromLngLat([p.lng, p.lat], p.los);
      const bot = MercatorCoordinate.fromLngLat([p.lng, p.lat], p.terrain);
      const f1 = MercatorCoordinate.fromLngLat([p.lng, p.lat], p.f1Bottom);
      return {
        top,
        bot,
        f1,
        mScale: top.meterInMercatorCoordinateUnits(),
        obstructed: p.obstructed,
      };
    });

    // Compute horizontal perpendicular vector for the 3D beam ribbon width
    const dx = proj[proj.length - 1].top.x - proj[0].top.x;
    const dy = proj[proj.length - 1].top.y - proj[0].top.y;
    const len = Math.hypot(dx, dy) || 1e-9;
    const perpX = -dy / len;
    const perpY = dx / len;

    // Adaptive beam half-thickness in meters (scaled smoothly with link length)
    const linkMeters = len / (proj[0].mScale || 1e-7);
    const halfWidthM = Math.max(8, Math.min(90, linkMeters * 0.0022));

    // 1. Vertical Clearance Curtain (ground -> LOS beam)
    for (let i = 0; i < proj.length - 1; i++) {
      const a = proj[i];
      const c = proj[i + 1];
      const isHit = a.obstructed || c.obstructed;
      const cr = isHit ? 0.97 : r;
      const cg = isHit ? 0.44 : g;
      const cb = isHit ? 0.44 : b;

      // Two triangles per quad
      pushVert(tris, a.top.x, a.top.y, a.top.z, cr, cg, cb, 0.24);
      pushVert(tris, a.bot.x, a.bot.y, a.bot.z, cr, cg, cb, 0.04);
      pushVert(tris, c.top.x, c.top.y, c.top.z, cr, cg, cb, 0.24);

      pushVert(tris, c.top.x, c.top.y, c.top.z, cr, cg, cb, 0.24);
      pushVert(tris, a.bot.x, a.bot.y, a.bot.z, cr, cg, cb, 0.04);
      pushVert(tris, c.bot.x, c.bot.y, c.bot.z, cr, cg, cb, 0.04);
    }

    // 2. Airborne 3D Radio Beam (crossed horizontal + vertical ribbon so it looks bold from every angle)
    for (let i = 0; i < proj.length - 1; i++) {
      const a = proj[i];
      const c = proj[i + 1];
      const hwA = halfWidthM * a.mScale;
      const hwC = halfWidthM * c.mScale;

      // Horizontal ribbon
      pushVert(tris, a.top.x - perpX * hwA, a.top.y - perpY * hwA, a.top.z, r, g, b, 0.95);
      pushVert(tris, a.top.x + perpX * hwA, a.top.y + perpY * hwA, a.top.z, r, g, b, 0.95);
      pushVert(tris, c.top.x - perpX * hwC, c.top.y - perpY * hwC, c.top.z, r, g, b, 0.95);

      pushVert(tris, c.top.x - perpX * hwC, c.top.y - perpY * hwC, c.top.z, r, g, b, 0.95);
      pushVert(tris, a.top.x + perpX * hwA, a.top.y + perpY * hwA, a.top.z, r, g, b, 0.95);
      pushVert(tris, c.top.x + perpX * hwC, c.top.y + perpY * hwC, c.top.z, r, g, b, 0.95);

      // Vertical ribbon
      pushVert(tris, a.top.x, a.top.y, a.top.z - hwA, r, g, b, 0.95);
      pushVert(tris, a.top.x, a.top.y, a.top.z + hwA, r, g, b, 0.95);
      pushVert(tris, c.top.x, c.top.y, c.top.z - hwC, r, g, b, 0.95);

      pushVert(tris, c.top.x, c.top.y, c.top.z - hwC, r, g, b, 0.95);
      pushVert(tris, a.top.x, a.top.y, a.top.z + hwA, r, g, b, 0.95);
      pushVert(tris, c.top.x, c.top.y, c.top.z + hwC, r, g, b, 0.95);
    }

    // 3. 1st Fresnel Zone Bottom Boundary Curve in 3D space
    for (let i = 0; i < proj.length; i++) {
      const p = proj[i];
      pushVert(lines, p.f1.x, p.f1.y, p.f1.z, 0.376, 0.647, 0.98, 0.8);
    }

    if (!triBuffer) triBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, triBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(tris), gl.DYNAMIC_DRAW);
    triVertexCount = tris.length / 7;

    if (!lineBuffer) lineBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lines), gl.DYNAMIC_DRAW);
    lineVertexCount = lines.length / 7;

    mapRef.triggerRepaint();
  }

  return {
    id,
    type: 'custom',
    renderingMode: '3d',

    updateData(nextState) {
      state = { ...state, ...nextState };
      rebuildGeometry();
    },

    onAdd(map, gl) {
      mapRef = map;
      glRef = gl;

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) return;

      program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      aPos = gl.getAttribLocation(program, 'a_pos');
      aColor = gl.getAttribLocation(program, 'a_color');
      uMatrix = gl.getUniformLocation(program, 'u_matrix');

      rebuildGeometry();
    },

    render(gl, options) {
      if (!program || (triVertexCount === 0 && lineVertexCount === 0)) return;
      const matrix = options?.defaultProjectionData?.mainMatrix;
      if (!matrix) return;

      gl.useProgram(program);
      gl.uniformMatrix4fv(uMatrix, false, matrix);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(false);

      const stride = 7 * 4;

      if (triVertexCount > 0 && triBuffer) {
        gl.bindBuffer(gl.ARRAY_BUFFER, triBuffer);
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0);
        gl.enableVertexAttribArray(aColor);
        gl.vertexAttribPointer(aColor, 4, gl.FLOAT, false, stride, 3 * 4);
        gl.drawArrays(gl.TRIANGLES, 0, triVertexCount);
      }

      if (lineVertexCount > 0 && lineBuffer) {
        gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0);
        gl.enableVertexAttribArray(aColor);
        gl.vertexAttribPointer(aColor, 4, gl.FLOAT, false, stride, 3 * 4);
        gl.drawArrays(gl.LINE_STRIP, 0, lineVertexCount);
      }

      gl.disableVertexAttribArray(aPos);
      gl.disableVertexAttribArray(aColor);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.depthMask(true);
    },

    onRemove(map, gl) {
      if (triBuffer) gl.deleteBuffer(triBuffer);
      if (lineBuffer) gl.deleteBuffer(lineBuffer);
      if (program) gl.deleteProgram(program);
      triBuffer = null;
      lineBuffer = null;
      program = null;
      glRef = null;
      mapRef = null;
    },
  };
}
