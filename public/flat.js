// The same table without WebGL: the plan lies flat, the burning room is orange, cut-off rooms darken. Same calls as scene.js.
import { M } from './scene.js';
export function flat(cv) {
  const c = cv.getContext('2d');
  let W = 1,
    H = 1,
    dpr = 1,
    eye = null,
    art = null,
    light = false,
    org = [0, 0],
    size = [1, 1];
  const unit = () => H / 2 / eye[2],
    X = (x) => (W / 2) * (1 + eye[3]) + (x - eye[0]) * unit(),
    Y = (y) => (H / 2) * (1 - eye[4]) + (y - eye[1]) * unit();
  const api = {
    flat: true,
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
      cv.width = W * dpr;
      cv.height = H * dpr;
      eye = null;
    },
    tone(work) {
      light = !!work;
    },
    print(a, from, span) {
      art = a;
      org = from;
      size = span;
    },
    look(to, ease = 1) {
      eye = eye && ease < 1 ? eye.map((v, i) => v + (to[i] - v) * ease) : [...to];
    },
    screen: (x, y) => [X(x), Y(y)],
    project: (x, y) => [(X(x) / W) * 2 - 1, 1 - (Y(y) / H) * 2],
    pick: (x, y) => [
      (x - (W / 2) * (1 + eye[3])) / unit() + eye[0],
      (y - (H / 2) * (1 - eye[4])) / unit() + eye[1],
    ],
    spark() {},
    render(sheets, { front = 0 } = {}) {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = light ? '#e6ecff' : '#1420a8';
      c.fillRect(0, 0, W, H);
      if (!art) return;
      const k = art.width / size[0],
        u = unit(),
        rest = sheets.filter((s) => !(s.fire && front > 1));
      for (const pass of ['rim', 'room'])
        for (const s of rest) {
          const m = pass === 'rim' ? M : 0,
            [a, b, x, y] = s.rect,
            dim = s.dim;
          c.save();
          c.drawImage(
            art,
            (a - m - org[0]) * k,
            (b - m - org[1]) * k,
            (x - a + 2 * m) * k,
            (y - b + 2 * m) * k,
            X(a - m),
            Y(b - m),
            (x - a + 2 * m) * u,
            (y - b + 2 * m) * u,
          );
          if (s.scorch && pass === 'room') {
            c.fillStyle = `rgba(150, 82, 30, ${s.scorch * 0.5})`;
            c.fillRect(X(a), Y(b), (x - a) * u, (y - b) * u);
          }
          if (dim && pass === 'room') {
            c.fillStyle = light ? `rgba(214, 224, 255, ${dim * 0.74})` : `rgba(20, 32, 168, ${dim * 0.6})`;
            c.fillRect(X(a), Y(b), (x - a) * u, (y - b) * u);
          }
          c.restore();
        }
      if (front > 1)
        for (const s of sheets)
          if (s.fire) {
            const [a, b, x, y] = s.rect;
            c.fillStyle = '#ff7a1a';
            c.globalAlpha = 0.9;
            c.fillRect(X(a), Y(b), (x - a) * u, (y - b) * u);
            c.globalAlpha = 1;
          }
    },
  };
  return api;
}
