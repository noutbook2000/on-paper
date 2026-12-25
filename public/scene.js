// The table, the sheet and the fire. Knows rooms as rectangles of paper; knows nothing about people.
export const M = 0.5; // paper left around the outer walls
/** The sheet is not quite flat. The same formula stands in SHEET_V. */
export const wave = (x, y) =>
  0.1 * Math.sin(x * 0.42 + 0.6) * Math.cos(y * 0.5) + 0.05 * Math.sin(x * 1.1 + y * 0.8);
const MAX = 20,
  N = 40;

const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform vec4 rooms[${MAX}]; uniform vec2 tag[${MAX}]; uniform int total, me; uniform vec2 origin, mid; uniform float front, time;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float fb(vec2 p){ return n(p)*.5 + n(p*2.1+7.)*.27 + n(p*4.3+3.)*.15 + n(p*9.1)*.08; }
float sd(vec2 p, vec4 r){ vec2 q = abs(p-(r.xy+r.zw)*.5) - (r.zw-r.xy)*.5; return length(max(q,0.)) + min(max(q.x,q.y),0.); }
float toFire(vec2 p){ float e = 1e3; for (int i=0;i<total;i++) if (tag[i].y > .5) e = min(e, sd(p, rooms[i])); return e; }
/* Below zero: burnt away. Grows from the match; the burning room goes completely, its neighbors lose a ragged edge. */
float burn(vec2 p){ if (front <= 0.) return 9.; float e = tag[me].y > .5 ? -9. : toFire(p) - .26, a = (fb(p*1.5)-.5)*2.6 + (fb(p*6.)-.5)*.5;
  return max(distance(p, origin) + a - front, e + (fb(p*2.6+9.)-.42)*.6 + (n(p*17.)-.5)*.07); }
float calm(vec2 p){ return front <= 0. ? 9. : max(distance(p, origin) - front, toFire(p) - .2); }
`;
const SHEET_V =
  HEAD +
  `in vec2 a; uniform mat4 cam; uniform vec3 off, spin, pivot; uniform vec4 hinge; uniform float fold; uniform bool shade; out vec2 p; out vec3 w;
void main(){ vec4 r = rooms[me]; p = mix(r.xy - ${M}, r.zw + ${M}, a); vec3 v = vec3(p.x-mid.x, mid.y-p.y, 0.); float b = calm(p);
  v.z += .10*sin(p.x*.42+.6)*cos(p.y*.5) + .05*sin(p.x*1.1+p.y*.8);
  if (front > 0.) v.z += .42*pow(smoothstep(1.9, -.1, b), 2.)*smoothstep(0., 2.5, front)*(.75+.5*n(p*.9));
  if (fold != 0.) { float d = max(dot(p - hinge.xy, hinge.zw), 0.), k = fold*(1. + .1*d); v.xy += vec2(hinge.z, -hinge.w)*d*(cos(k) - 1.); v.z += d*sin(k); }
  vec3 q = v - pivot; float s=sin(spin.z), c=cos(spin.z); q.xy = mat2(c,s,-s,c)*q.xy; s=sin(spin.x); c=cos(spin.x); q.yz = mat2(c,s,-s,c)*q.yz; s=sin(spin.y); c=cos(spin.y); q.xz = mat2(c,s,-s,c)*q.xz; v = q + pivot + off;
  if (shade) { float lift = max(v.z + 3.4, 0.); v = vec3(v.x + lift*.16, v.y - lift*.2, -3.4); } w = v; gl_Position = cam*vec4(v,1.); }`;
const SHEET_F =
  HEAD +
  `in vec2 p; in vec3 w; uniform sampler2D plan; uniform vec2 org, size; uniform float dim, edge, seam, heat, scorch, light; uniform bool shade; out vec4 o;
void main(){ vec4 r = rooms[me]; vec2 q = abs(p-(r.xy+r.zw)*.5) - (r.zw-r.xy)*.5; if (max(q.x,q.y) > ${M}) discard;
  float mine = sd(p, r), rim = 9.; if (mine > -.08) for (int i=0;i<total;i++) if (i != me) { float d = sd(p, rooms[i]); if (d < mine - .006) discard; if (tag[i].x != tag[me].x) rim = min(rim, d); }
  float b = burn(p); if (b < 0.) discard; if (shade) { o = vec4(1.); return; }
  vec3 nn = normalize(cross(dFdx(w), dFdy(w))); if (nn.z < 0.) nn = -nn; float l = clamp(dot(nn, normalize(vec3(-.45,.5,.95))),0.,1.);
  vec3 ink = texture(plan, (p - org)/size).rgb, c = ink; if (!gl_FrontFacing) c = mix(vec3(.86,.9,1.), c, .13);
  c *= .97 + .05*(n(p*46.)-.5) + .035*(fb(p*3.)-.5); c *= (.52 + .54*l)*mix(vec3(.62,.72,1.08), vec3(1.), smoothstep(.5,.88,l)); c = mix(c, vec3(1.), seam*.75*smoothstep(.055,.02,rim));
  if (scorch > 0.) { float x = 1. - clamp(-mine/(.5*min(r.z-r.x, r.w-r.y)), 0., 1.), k = scorch*1.62 - .3 - 1.05*x*x - (fb(p*1.05+4.)-.45)*1.1 - (fb(p*4.2)-.45)*.4; c = mix(c, c*vec3(.95,.8,.55), smoothstep(.0,.35,k)); c = mix(c, c*vec3(.74,.5,.32), smoothstep(.3,.75,k)); c = mix(c, c*vec3(.5,.42,.42), smoothstep(.8,1.25,k)); }
  float t = b + (n(p*11.)-.5)*.1; c = mix(c, c*vec3(.86,.62,.36), smoothstep(1.05,.2,t)*.85); c = mix(c, vec3(.17,.075,.03), smoothstep(.36,.1,t)); c = mix(c, vec3(.035,.02,.03), smoothstep(.15,.03,t));
  float g = .55 + .45*n(p*7. + vec2(time*1.3, -time*.9)); c += heat*g*(vec3(1.9,.62,.07)*smoothstep(.085,.0,b) + vec3(1.,.32,.03)*.55*smoothstep(.42,.0,b));
  float person = smoothstep(.25,.6,ink.r - ink.b); c = mix(c, light > .5 ? mix(c, vec3(.80,.85,.99), .74) : c*vec3(.30,.36,.72), mix(dim, edge, smoothstep(-.02,.02,mine))*(1.-person)); o = vec4(mix(c, vec3(1.,.48,.1), person*.9),1.); }`;
const FLAT_V = `#version 300 es
in vec2 a; out vec2 u; void main(){ u = a*2.-1.; gl_Position = vec4(u,.9999,1.); }`;
const TABLE_F = `#version 300 es
precision highp float; in vec2 u; uniform vec2 at; uniform float heat, asp, light; out vec4 o; void main(){ vec2 q = (u-at)*vec2(asp,1.);
  vec3 c = light > .5 ? mix(vec3(.93,.95,1.), vec3(.79,.84,.985), smoothstep(.1,1.9,length(q))) : mix(vec3(.095,.14,.72), vec3(.05,.07,.46), smoothstep(.1,1.9,length(q))); o = vec4(mix(c, vec3(.93,.29,.02), min(.92, heat*1.15*exp(-dot(q,q)*4.5))),1.); }`;
const BLUR_F = `#version 300 es
precision highp float; in vec2 u; uniform sampler2D src; uniform vec2 dir; uniform vec4 ink; out vec4 o; void main(){ vec2 t = u*.5+.5; float s = 0., k = 0.; for (int i=-7;i<=7;i++) { float g = exp(-float(i*i)/22.); s += g*texture(src, t + dir*float(i)).r; k += g; } s /= k; o = ink.a > 0. ? vec4(ink.rgb, ink.a*s) : vec4(s); }`;
const SPARK_V = `#version 300 es
in vec4 s; uniform mat4 cam; uniform float px; out float k; void main(){ k = s.w; gl_Position = cam*vec4(s.xyz,1.); gl_PointSize = px*(.35+.65*k)*12./gl_Position.w; }`;
const SPARK_F = `#version 300 es
precision highp float; in float k; out vec4 o; void main(){ float d = length(gl_PointCoord-.5); o = vec4(vec3(1.,.55,.14)*1.3, smoothstep(.5,.1,d)*k); }`;

const mul = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};

/** `lost` is called when the browser takes the graphics card away, `back` when it returns it and all is made anew. */
export function scene(cv, { lost, back } = {}) {
  const gl = cv.getContext('webgl2', { alpha: false, antialias: true });
  if (!gl) throw Error('no webgl2');
  const program = (v, f) => {
    const p = gl.createProgram(),
      u = {};
    for (const [t, s] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ]) {
      const x = gl.createShader(t);
      gl.shaderSource(x, s);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x));
      gl.attachShader(p, x);
    }
    gl.bindAttribLocation(p, 0, 'a');
    gl.bindAttribLocation(p, 1, 's');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const x = gl.getActiveUniform(p, i);
      u[x.name.replace('[0]', '')] = gl.getUniformLocation(p, x.name);
    }
    return { p, u };
  };
  const array = (data, slot, size) => {
    const v = gl.createVertexArray(),
      b = gl.createBuffer();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 0, 0);
    return [v, b];
  };
  const pts = [],
    idx = [];
  for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) pts.push(x / N, y / N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * (N + 1) + x;
      idx.push(i, i + N + 1, i + 1, i + 1, i + N + 1, i + N + 2);
    }
  let sheet, table, blur, spark, mesh, quad, dots, dotBuf, plan, soft;
  const make = () => {
    sheet = program(SHEET_V, SHEET_F);
    table = program(FLAT_V, TABLE_F);
    blur = program(FLAT_V, BLUR_F);
    spark = program(SPARK_V, SPARK_F);
    [mesh] = array(pts, 0, 2);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    [quad] = array([0, 0, 1, 0, 0, 1, 1, 1], 0, 2);
    [dots, dotBuf] = array(null, 1, 4);
    plan = gl.createTexture();
    soft = [0, 1].map(() => ({ t: gl.createTexture(), f: gl.createFramebuffer() }));
  };
  make();
  cv.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // without this it never comes back
    lost?.();
  });
  cv.addEventListener('webglcontextrestored', () => {
    make();
    back?.();
  });
  let W = 1,
    H = 1,
    dpr = 1,
    sw = 1,
    sh = 1,
    org = [0, 0],
    size = [1, 1],
    cam = new Float32Array(16),
    eye = null,
    light = 0,
    sparks = [];

  const api = {
    get W() {
      return W;
    },
    get H() {
      return H;
    },
    get wide() {
      return W > 820 && W > H;
    },
    get dpr() {
      return dpr;
    },
    resize() {
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = innerWidth;
      H = innerHeight;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      sw = Math.max(1, cv.width >> 2);
      sh = Math.max(1, cv.height >> 2);
      for (const s of soft) {
        gl.bindTexture(gl.TEXTURE_2D, s.t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sw, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const [k, v] of [
          [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
          [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
          [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
          [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        ])
          gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.bindFramebuffer(gl.FRAMEBUFFER, s.f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.t, 0);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      eye = null;
    },
    /** A dark table for a white sheet, a light one for a blueprint. */
    tone(work) {
      light = work ? 1 : 0;
    },
    /** The drawn plan, and which part of the home it shows. */
    print(art, from, span) {
      org = from;
      size = span;
      gl.bindTexture(gl.TEXTURE_2D, plan);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
      gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      const an = gl.getExtension('EXT_texture_filter_anisotropic');
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    },
    /** Glides the camera toward a view: center x, y, distance, and the shift of the picture on the screen. */
    look(to, ease = 1) {
      eye = eye && ease < 1 ? eye.map((v, i) => v + (to[i] - v) * ease) : [...to];
      const [, , dist, sx, oy] = eye,
        wide = api.wide,
        f = 3.2,
        asp = W / H,
        tilt = wide ? -0.5 : -0.36,
        yaw = wide ? -0.13 : -0.05,
        s = Math.sin(tilt),
        c = Math.cos(tilt),
        sy = Math.sin(yaw),
        cy = Math.cos(yaw),
        // a wide home is seen from far away: the picture has to reach that far
        near = Math.max(1, dist * f * 0.2),
        far = dist * f * 2 + 40;
      const P = new Float32Array([
          f / asp,
          0,
          0,
          0,
          0,
          f,
          0,
          0,
          -sx,
          -oy,
          -(far + near) / (far - near),
          -1,
          0,
          0,
          (-2 * far * near) / (far - near),
          0,
        ]),
        Rx = new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]),
        Rz = new Float32Array([cy, sy, 0, 0, -sy, cy, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
        T = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -dist * f, 1]);
      cam = mul(P, mul(T, mul(Rx, Rz)));
    },
    project(x, y, z = 0) {
      const v = [x - eye[0], eye[1] - y, z, 1],
        o = [0, 0, 0, 0];
      for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[r] += cam[k * 4 + r] * v[k];
      return [o[0] / o[3], o[1] / o[3]];
    },
    screen(x, y, z) {
      const q = api.project(x, y, z);
      return [((q[0] + 1) / 2) * W, ((1 - q[1]) / 2) * H];
    },
    /** Which point of the plan is under the pointer. */
    pick(px, py) {
      const X = (px / W) * 2 - 1,
        Y = 1 - (py / H) * 2,
        m = cam,
        a = m[0] - X * m[3],
        b = m[4] - X * m[7],
        e = X * m[15] - m[12],
        c = m[1] - Y * m[3],
        d = m[5] - Y * m[7],
        f = Y * m[15] - m[13],
        D = a * d - b * c;
      return [(e * d - b * f) / D + eye[0], eye[1] - (a * f - e * c) / D];
    },
    spark(x, y) {
      sparks.push({
        x: x - eye[0],
        y: eye[1] - y,
        z: 0.2,
        vx: (Math.random() - 0.5) * 0.02,
        vy: Math.random() * 0.014,
        vz: 0.02 + Math.random() * 0.04,
        l: 1,
      });
    },
    /** sheets: { rect, piece, fire, away, off, spin, pivot, dim (the room), edge (the paper around it), scorch, fold, hinge } */
    render(sheets, { front = 0, heat = 0, origin = [0, 0], time = 0 } = {}) {
      const u = sheet.u,
        R = new Float32Array(MAX * 4),
        G = new Float32Array(MAX * 2);
      sheets.forEach((s, i) => {
        R.set(s.rect, i * 4);
        G.set([s.piece ?? 0, s.fire ? 1 : 0], i * 2);
      });
      const papers = (shade) => {
        gl.useProgram(sheet.p);
        gl.uniform1i(u.shade, shade ? 1 : 0);
        gl.uniformMatrix4fv(u.cam, false, cam);
        gl.uniform4fv(u.rooms, R);
        gl.uniform2fv(u.tag, G);
        gl.uniform1i(u.total, sheets.length);
        gl.uniform2f(u.mid, eye[0], eye[1]);
        gl.uniform2f(u.org, ...org);
        gl.uniform2f(u.size, ...size);
        gl.uniform1f(u.front, front);
        gl.uniform1f(u.heat, heat);
        gl.uniform1f(u.light, light);
        gl.uniform1f(u.time, time);
        gl.uniform2f(u.origin, ...origin);
        gl.bindTexture(gl.TEXTURE_2D, plan);
        gl.bindVertexArray(mesh);
        sheets.forEach((s, i) => {
          gl.uniform1i(u.me, i);
          const p = s.pivot ?? [eye[0], eye[1]];
          gl.uniform3f(u.pivot, p[0] - eye[0], eye[1] - p[1], 0);
          gl.uniform3f(u.off, ...(s.off ?? [0, 0, 0]));
          gl.uniform3f(u.spin, ...(s.spin ?? [0, 0, 0]));
          gl.uniform1f(u.dim, s.dim ?? 0);
          gl.uniform1f(u.edge, s.edge ?? s.dim ?? 0);
          gl.uniform1f(u.seam, s.away ?? 0);
          gl.uniform1f(u.scorch, s.scorch ?? 0);
          gl.uniform1f(u.fold, s.fold ?? 0);
          gl.uniform4f(u.hinge, ...(s.hinge ?? [0, 0, 0, 0]));
          gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
        });
      };
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, soft[0].f);
      gl.viewport(0, 0, sw, sh);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      papers(true);
      const wash = (src, to, x, y, ink) => {
          gl.bindFramebuffer(gl.FRAMEBUFFER, to);
          gl.useProgram(blur.p);
          gl.bindVertexArray(quad);
          gl.bindTexture(gl.TEXTURE_2D, src);
          gl.uniform2f(blur.u.dir, x, y);
          gl.uniform4f(blur.u.ink, ...ink);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        },
        k = 1.25 * Math.max(1, H / 900);
      wash(soft[0].t, soft[1].f, (k * dpr) / 2 / sw, 0, [0, 0, 0, 0]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.useProgram(table.p);
      gl.bindVertexArray(quad);
      gl.uniform2f(table.u.at, ...api.project(...(front ? origin : [eye[0], eye[1]])));
      gl.uniform1f(table.u.heat, heat);
      gl.uniform1f(table.u.light, light);
      gl.uniform1f(table.u.asp, W / H);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      wash(soft[1].t, null, 0, (k * dpr) / 2 / sh, [0.015, 0.02, 0.17, light ? 0.34 : 0.56]);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      papers(false);
      sparks = sparks.filter(
        (s) => (
          (s.x += s.vx),
          (s.y += s.vy),
          (s.z += s.vz),
          (s.vx += (Math.random() - 0.5) * 0.006),
          (s.l -= 0.012) > 0
        ),
      );
      if (sparks.length) {
        gl.useProgram(spark.p);
        gl.uniformMatrix4fv(spark.u.cam, false, cam);
        gl.uniform1f(spark.u.px, 5 * dpr);
        gl.bindVertexArray(dots);
        gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array(sparks.flatMap((s) => [s.x, s.y, s.z, s.l])),
          gl.DYNAMIC_DRAW,
        );
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, light ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
        gl.drawArrays(gl.POINTS, 0, sparks.length);
      }
    },
  };
  return api;
}
