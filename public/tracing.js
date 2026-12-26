// The picture of a plan on the table. Its lines lie there as chalk, and every room that was found has a sheet of paper on it.
// Touch a bare room and paper falls on it, touch a paper and it is gone; what the reader missed can be framed by hand.
import { helpers } from './read.js';

/** The longer side of a picture as it is shown, as it is read when it is made of points, and as it is read when it is made of lines. */
const LARGE = 2000,
  SMALL = 1000,
  FINE = 900,
  ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 3),
  area = ([l, t, r, b]) => Math.max(0, r - l) * Math.max(0, b - t),
  lap = (a, b) =>
    area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]),
  thin = ([l, t, r, b]) => Math.min(r - l, b - t);

/** What is left of box `a` once `b` lies on it: the largest pieces first, none of them thinner than `least`. */
export function cut(a, b, least) {
  if (thin(a) < least) return [];
  if (lap(a, b) < 1) return [a];
  const [l, t, r, d] = a,
    best = [
      [l, t, Math.min(r, b[0]), d],
      [Math.max(l, b[2]), t, r, d],
      [l, t, r, Math.min(d, b[1])],
      [l, Math.max(t, b[3]), r, d],
    ]
      .filter((q) => thin(q) >= least)
      .sort((p, q) => area(q) - area(p))[0];
  if (!best) return [];
  const rest =
    best[2] < r
      ? [best[2], t, r, d]
      : best[0] > l
        ? [l, t, best[0], d]
        : best[3] < d
          ? [l, best[3], r, d]
          : [l, t, r, best[1]];
  return [best, ...cut(rest, b, least)];
}

/** A photo or a screenshot. `picture` gives it, or the `part` of it that is wanted, in a size the reader likes. */
async function photo(file) {
  const img = new Image(),
    url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
  const w = img.naturalWidth || 1200,
    h = img.naturalHeight || 1200;
  return {
    async picture(long, [l, t, r, b] = [0, 0, 1, 1]) {
      const pw = (r - l) * w,
        ph = (b - t) * h,
        most = Math.max(pw, ph),
        k = Math.min(3, long / most, Math.max(1, SMALL / most)),
        c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(pw * k));
      c.height = Math.max(1, Math.round(ph * k));
      const g = c.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, -l * w * k, -t * h * k, w * k, h * k);
      return c;
    },
  };
}
/** The points of a canvas, as plain data. */
function points(c) {
  const { data, width, height } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  return { data, width, height };
}
/** Has the reader work beside the page, or on the page itself where the browser has no workers of this kind. With `find` it only looks for the place of the plan. */
function reading(task, tell) {
  const here = () =>
    import('./read.js').then(({ drawing, read }) =>
      task.find ? drawing(task.picture, task.find) : read(task.picture),
    );
  let worker;
  const done = new Promise((yes, no) => {
    try {
      worker = new Worker(new URL('./reader.js', import.meta.url), { type: 'module' });
    } catch (e) {
      return no(e);
    }
    worker.onerror = no;
    worker.onmessage = ({ data }) => ('got' in data ? yes(data.got) : tell(data.share));
    worker.postMessage(task);
  })
    .catch(here)
    .finally(() => worker?.terminate());
  return { done, stop: () => worker?.terminate() };
}

/** `room` tells where on the screen the picture may lie: { x, y, w, h }. `changed` hears of everything that happens to it. */
export function tracing({ canvas, room, changed }) {
  const g = canvas.getContext('2d');
  let raw = null,
    // where the picture came from, and which part of it is read
    source = null,
    part = null,
    // the whole picture is there, and a frame is to be drawn around the plan
    framing = false,
    found = null,
    help = null,
    job = 0,
    work = null,
    share = 0,
    shown = 0,
    t1 = 0,
    papers = [],
    gone = [],
    next = 1,
    held = null,
    ask = null,
    faint = () => false,
    lens = null,
    goal = null,
    chalks = null,
    dirty = true;
  const color = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();

  /** The drawing in two colors: light on the table and dark on the paper. */
  function chalked() {
    const tones = [color('--paper'), color('--ink')];
    if (chalks?.tones.join() === tones.join()) return chalks;
    const { width, height, px } = found.chalk;
    chalks = {
      tones,
      list: tones.map((tone) => {
        const c = document.createElement('canvas'),
          q = c.getContext('2d'),
          n = parseInt(tone.slice(1), 16),
          image = new ImageData(width, height);
        for (let i = 0; i < px.length; i++) {
          image.data[i * 4] = n >> 16;
          image.data[i * 4 + 1] = (n >> 8) & 255;
          image.data[i * 4 + 2] = n & 255;
          image.data[i * 4 + 3] = px[i];
        }
        c.width = width;
        c.height = height;
        q.putImageData(image, 0, 0);
        return c;
      }),
    };
    return chalks;
  }
  /** How the drawing lies on the screen: `k` pixels for a point of it, its corner at `x`, `y`. It stays where it is as long as there is room for it, so that nothing slips away under the finger when the words beside it change. */
  function lay() {
    const { x, y, w, h } = room(),
      [l, t, r, b] = found?.frame ?? [0, 0, raw.width, raw.height],
      size = `${innerWidth} ${innerHeight}`,
      fits = (q) =>
        q.of === found &&
        q.size === size &&
        l * q.k + q.x > x - 2 &&
        t * q.k + q.y > y - 2 &&
        r * q.k + q.x < x + w + 2 &&
        b * q.k + q.y < y + h + 2;
    if (!goal || !fits(goal)) {
      const k = Math.min(w / (r - l), h / (b - t));
      goal = { k, x: x + (w - (r - l) * k) / 2 - l * k, y: y + (h - (b - t) * k) / 2 - t * k, of: found, size };
    }
    const to = goal;
    if (!lens || lens.of !== found) return (lens = { k: to.k, x: to.x, y: to.y, of: found });
    const near = Math.abs(to.x - lens.x) + Math.abs(to.y - lens.y) + Math.abs(to.k - lens.k) * 500;
    if (near < 0.5) Object.assign(lens, { k: to.k, x: to.x, y: to.y });
    else {
      for (const v of ['k', 'x', 'y']) lens[v] += (to[v] - lens[v]) * 0.22;
      dirty = true;
    }
    return lens;
  }
  const seen = ([l, t, r, b]) => [l * lens.k + lens.x, t * lens.k + lens.y, r * lens.k + lens.x, b * lens.k + lens.y],
    at = (e) => [(e.clientX - lens.x) / lens.k, (e.clientY - lens.y) / lens.k],
    /** The same, but never beyond the place that is meant for the picture. */
    within = (e) => {
      const { x, y, w, h } = room();
      return at({
        clientX: Math.min(x + w, Math.max(x, e.clientX)),
        clientY: Math.min(y + h, Math.max(y, e.clientY)),
      });
    };
  /** The outline of a room, all its pieces in one. */
  function outline(list) {
    const p = new Path2D(),
      IN = 2,
      put = (l, t, r, b) => r > l && b > t && p.rect(l, t, r - l, b - t);
    const all = list.map((q) => seen(q.box));
    all.forEach(([l, t, r, b]) => put(l + IN, t + IN, r - IN, b - IN));
    // over the seam between two pieces
    all.forEach((a, i) =>
      all.slice(i + 1).forEach((c) => {
        const l = Math.max(a[0], c[0]),
          r = Math.min(a[2], c[2]),
          t = Math.max(a[1], c[1]),
          b = Math.min(a[3], c[3]);
        if (Math.abs(r - l) < 3 && b - t > 8) put(l - IN * 2, t + IN, r + IN * 2, b - IN);
        else if (Math.abs(b - t) < 3 && r - l > 8) put(l + IN, t - IN * 2, r - IN, b + IN * 2);
      }),
    );
    return { p, all };
  }
  /** Where the whole picture lies while it is read, or while a frame is drawn on it. */
  function sheet() {
    const { x, y, w, h } = room(),
      k = Math.min(w / raw.width, h / raw.height);
    return { x: x + (w - raw.width * k) / 2, y: y + (h - raw.height * k) / 2, w: raw.width * k, h: raw.height * k };
  }
  function dashed([l, t, r, b], tone, wide = 3) {
    g.strokeStyle = tone;
    g.lineWidth = wide;
    g.setLineDash([9, 7]);
    g.strokeRect(l, t, r - l, b - t);
    g.setLineDash([]);
  }
  function draw(now, still) {
    if (!raw) return;
    const dpr = Math.min(2, devicePixelRatio || 1),
      W = Math.round(innerWidth * dpr),
      H = Math.round(innerHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
      dirty = true;
    }
    if (shown < share) {
      shown = Math.min(share, shown + 0.03);
      dirty = true;
    }
    const was = lens && { ...lens };
    const go = dirty;
    dirty = false;
    lay();
    if (!go && !dirty && was && was.k === lens.k && was.x === lens.x && was.y === lens.y) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, innerWidth, innerHeight);
    const k = found && !framing ? (still ? 1 : ease((now - t1) / 800)) : 0;
    if (k < 1) {
      // the picture sinks into the table while it is being read
      const { x, y, w, h } = sheet(),
        up = still ? 1 : ease((now - raw.t0) / 500),
        flat = framing ? 0 : 1;
      g.save();
      g.globalAlpha = up * (1 - 0.55 * shown * flat) * (1 - k);
      g.translate(x + w / 2, y + h / 2 - (1 - up) * 40);
      g.rotate(-0.012 * flat - (1 - up) * 0.06);
      g.shadowColor = '#0007';
      g.shadowBlur = 40;
      g.shadowOffsetY = 22;
      g.drawImage(raw, -w / 2, -h / 2, w, h);
      g.shadowColor = 'transparent';
      const mark = held?.frame ?? (framing ? null : part);
      if (mark) {
        const [l, t, r, b] = mark.map((v, i) => (v - 0.5) * (i % 2 ? h : w));
        g.globalAlpha = 1 - k;
        // blue on white, so that it shows on any picture
        g.lineWidth = 8;
        g.strokeStyle = '#fff';
        g.strokeRect(l, t, r - l, b - t);
        dashed([l, t, r, b], '#1a2ad0', 4);
      }
      g.restore();
      if (up < 1 || (found && !framing)) dirty = true;
    }
    if (!found || framing) return;
    const { list, tones } = chalked(),
      [l, t, r, b] = seen(found.frame),
      lines = (c) => g.drawImage(c, l, t, r - l, b - t);
    g.globalAlpha = 0.8 * k;
    lines(list[0]);
    const by = new Map();
    for (const p of papers) by.set(p.of, [...(by.get(p.of) ?? []), p]);
    for (const group of [...gone, ...by.values()]) {
      const { t0, away } = group[0],
        age = still ? 1 : ease((now - t0) / (away ? 260 : 420));
      if (age < 1) dirty = true;
      if (now < t0 && !still) continue;
      const { p, all } = outline(group),
        c = [0, 1].map((i) => all.reduce((s, q) => s + q[i] + q[i + 2], 0) / all.length / 2),
        lift = away ? age : 1 - age;
      g.save();
      g.globalAlpha = (1 - lift) * (faint(group[0]) ? 0.3 : 1);
      g.translate(c[0], c[1] - lift * 26);
      g.scale(1 + lift * 0.12, 1 + lift * 0.12);
      g.rotate(lift * 0.05);
      g.translate(-c[0], -c[1]);
      g.shadowColor = '#0006';
      g.shadowBlur = 9 + 26 * lift;
      g.shadowOffsetY = 4 + 26 * lift;
      g.fillStyle = tones[0];
      g.fill(p);
      g.shadowColor = 'transparent';
      g.clip(p);
      g.globalAlpha *= 0.9;
      lines(list[1]);
      g.restore();
    }
    gone = gone.filter(([q]) => now - q.t0 < 260 && !still);
    if (held?.box) {
      const [x0, y0, x1, y1] = seen(held.box);
      g.save();
      g.globalAlpha = 0.35;
      g.fillStyle = tones[0];
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      g.globalAlpha = 1;
      dashed([x0, y0, x1, y1], tones[0]);
      g.restore();
    }
  }

  // ——— laying paper
  const least = () => found.door * 0.9,
    fresh = (box, of, t0 = performance.now()) => ({ of: of ?? next++, box, t0 }),
    /** Edges that nearly meet the edge of another paper do meet it. */
    meet = (box, but) =>
      box.map((v, i) => {
        const near = papers
          .filter((p) => p !== but && p.of !== but?.of)
          .flatMap((p) => [p.box[i % 2], p.box[(i % 2) + 2]])
          .sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0];
        return Math.abs(near - v) < found.door * 0.5 ? near : v;
      });
  function told() {
    dirty = true;
    changed('papers');
  }
  function lift(of) {
    const list = papers.filter((p) => p.of === of);
    if (!list.length) return;
    papers = papers.filter((p) => p.of !== of);
    gone.push(list.map((p) => ({ ...p, t0: performance.now(), away: true })));
  }
  /** A paper that was drawn by hand wins over what lies there. */
  function over(box, of, but) {
    for (const p of papers.filter((q) => q !== but && q.of !== of && lap(q.box, box) > 1)) {
      const rest = lap(p.box, box) > area(p.box) * 0.7 ? [] : cut(p.box, box, least());
      papers = papers.flatMap((q) => (q === p ? rest.map((b) => ({ ...p, box: b })) : [q]));
    }
  }
  /** Lays paper on the room around a point. */
  function cover([x, y]) {
    // a paper that was here before comes back as it was
    const was = found.rooms.find(({ box: [l, t, r, b] }) => x > l && x < r && y > t && y < b),
      same = found.rooms.filter((r) => r.of === was?.of);
    if (was && !same.some((r) => papers.some((p) => lap(p.box, r.box) > area(r.box) * 0.05))) {
      const of = next++;
      for (const r of same) papers.push(fresh([...r.box], of));
      return told();
    }
    let box = help.around(x, y);
    if (box) box = meet(box);
    for (const p of papers) if (box) box = cut(box, p.box, least())[0];
    if (!box) return changed('bare');
    papers.push(fresh(box));
    told();
  }
  const top = ([x, y]) => papers.find(({ box: [l, t, r, b] }) => x > l && x < r && y > t && y < b);

  /** A point of the screen in shares of the whole picture. */
  const share0 = (e) => {
    const { x, y, w, h } = sheet();
    return [(e.clientX - x) / w, (e.clientY - y) / h].map((v) => Math.max(0, Math.min(1, v)));
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (framing && raw && !held && !e.button) {
      canvas.setPointerCapture(e.pointerId);
      held = { id: e.pointerId, p: share0(e) };
      return;
    }
    if (!found || held || e.button) return;
    const p = at(e),
      on = top(p);
    if (ask) return on && ask(on);
    canvas.setPointerCapture(e.pointerId);
    held = { id: e.pointerId, p, on, from: [e.clientX, e.clientY], edges: [] };
    if (!on) return;
    // close to its edge a paper can be pulled wider or narrower
    const near = Math.min((e.pointerType === 'mouse' ? 14 : 22) / lens.k, thin(on.box) * 0.28);
    held.edges = [p[0] - on.box[0], p[1] - on.box[1], on.box[2] - p[0], on.box[3] - p[1]].map((d) => d < near);
    held.old = [...on.box];
  });
  canvas.addEventListener('pointermove', (e) => {
    if (framing) {
      canvas.style.cursor = 'crosshair';
      if (held?.id !== e.pointerId) return;
      const p = share0(e);
      held.frame = [0, 1].map((i) => Math.min(p[i], held.p[i])).concat([0, 1].map((i) => Math.max(p[i], held.p[i])));
      dirty = true;
      return;
    }
    if (!found || (held && held.id !== e.pointerId)) return;
    const p = held ? within(e) : at(e);
    if (!held) {
      canvas.style.cursor = top(p) ? 'pointer' : 'crosshair';
      return;
    }
    if (Math.hypot(e.clientX - held.from[0], e.clientY - held.from[1]) > 8) held.moved = true;
    if (!held.moved) return;
    dirty = true;
    if (held.edges.some(Boolean)) {
      const b = held.old.map((v, i) => (held.edges[i] ? v + p[i % 2] - held.p[i % 2] : v));
      if (held.edges[0]) b[0] = Math.min(b[0], b[2] - least());
      if (held.edges[1]) b[1] = Math.min(b[1], b[3] - least());
      if (held.edges[2]) b[2] = Math.max(b[2], b[0] + least());
      if (held.edges[3]) b[3] = Math.max(b[3], b[1] + least());
      held.on.box = b;
    } else
      held.box = [
        Math.min(p[0], held.p[0]),
        Math.min(p[1], held.p[1]),
        Math.max(p[0], held.p[0]),
        Math.max(p[1], held.p[1]),
      ];
  });
  function drop(e, keep) {
    if (!held || held.id !== e.pointerId) return;
    const h = held;
    held = null;
    dirty = true;
    if (framing) {
      const f = h.frame;
      if (keep && f && Math.min(f[2] - f[0], f[3] - f[1]) > 0.05) start(source, f).catch(() => changed('fail'));
      return;
    }
    if (!keep) {
      if (h.on) h.on.box = h.old;
      return;
    }
    if (!h.moved) {
      if (!h.on) return cover(h.p);
      lift(h.on.of);
      return told();
    }
    if (!h.box) {
      const b = meet(help.cling(h.on.box, 0.3), h.on);
      h.on.box = h.on.box.map((v, i) => (h.edges[i] ? b[i] : v));
      over(h.on.box, h.on.of, h.on);
      return told();
    }
    if (thin(h.box) < least() * 0.8) return changed('small');
    const box = meet(help.cling(h.box));
    over(box);
    papers.push(fresh(box));
    told();
  }
  canvas.addEventListener('pointerup', (e) => drop(e, true));
  canvas.addEventListener('pointercancel', (e) => drop(e, false));

  /** Reads a picture, or the `piece` of it that somebody has framed. */
  async function start(from, piece, me = ++job) {
    work?.stop();
    const whole = await from.picture(LARGE * 0.7);
    if (me !== job) return;
    raw = whole;
    raw.t0 = piece ? -1e4 : performance.now();
    source = from;
    part = piece ?? null;
    framing = false;
    found = help = lens = goal = chalks = ask = held = null;
    papers = [];
    gone = [];
    share = shown = 0;
    dirty = true;
    changed('open');
    if (!piece) {
      work = reading({ find: whole.images ?? [], picture: points(whole) });
      const at = await work.done;
      if (me !== job) return;
      // points do not get any finer when they are cut out, so a photo is cut only when most of it is something else
      if (at && (from.lines || (at[2] - at[0]) * (at[3] - at[1]) < 0.6)) part = at;
      dirty = true;
    }
    const [large, small] = await Promise.all([
      from.picture(LARGE, part ?? undefined),
      from.lines && from.picture(FINE, part ?? undefined),
    ]);
    if (me !== job) return;
    work = reading(
      { picture: { ...points(large), ...(small && { small: points(small) }) } },
      (v) => me === job && (share = v),
    );
    const got = await work.done;
    if (me !== job) return;
    found = got;
    help = helpers(found);
    share = 1;
    t1 = performance.now();
    const order = [...new Set(found.rooms.map((r) => r.of))];
    papers = found.rooms.map(({ of, box }) => fresh([...box], of, t1 + 450 + order.indexOf(of) * 70));
    next = Math.max(0, ...order) + 1;
    dirty = true;
    changed('read');
  }

  return {
    /** Takes a file, or a page of a document, and reads it. Resolves to false when it is no picture. */
    async open(from) {
      const me = ++job;
      work?.stop();
      try {
        const sheet = from.picture ? from : await photo(from);
        if (me === job) await start(sheet, null, me);
      } catch {
        return me !== job; // by now something else may be on the table
      }
      return true;
    },
    /** The whole picture, to draw a frame around the plan on it; and back to the papers. */
    frame(on) {
      if (!raw) return;
      framing = on;
      held = null;
      dirty = true;
    },
    close() {
      job++;
      work?.stop();
      raw = found = help = chalks = ask = source = part = held = null;
      framing = false;
      papers = [];
      // nothing draws over it any more, and the pages of a document lie on top
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
    },
    /** Everything on the table, to put it aside for another floor, and to lay it there again. */
    keep: () => ({ raw, source, part, found, papers, next }),
    lay(kept) {
      job++;
      work?.stop();
      ({ raw, source, part, found, papers, next } = kept);
      help = helpers(found);
      lens = goal = chalks = ask = held = null;
      gone = [];
      framing = false;
      share = shown = 1;
      dirty = true;
    },
    draw,
    /** The rooms as they lie there now, in the shape the next step reads. */
    get seen() {
      return found && { door: found.door, ways: found.ways, rooms: papers.map(({ of, box }) => ({ of, box })) };
    },
    get ready() {
      return !!found;
    },
    count: () => new Set(papers.map((p) => p.of)).size,
    /** Lets the next touch choose a paper instead of changing it. `pale` tells which ones fade. */
    pick(run, pale = () => false) {
      ask = run;
      faint = pale;
      dirty = true;
    },
    /** For the keyboard and the checks: every paper, and where it lies on the screen. */
    papers: () =>
      [...new Set(papers.map((p) => p.of))].map((of) => {
        const box = papers.find((p) => p.of === of).box,
          [l, t, r, b] = lens ? seen(box) : box,
          [fl, ft, fr, fb] = found.frame,
          x = ((box[0] + box[2]) / 2 - fl) / (fr - fl),
          y = ((box[1] + box[3]) / 2 - ft) / (fb - ft);
        return {
          of,
          at: [(l + r) / 2, (t + b) / 2],
          box: [l, t, r, b],
          where:
            `${y < 0.36 ? 'top' : y > 0.64 ? 'bottom' : ''} ${x < 0.36 ? 'left' : x > 0.64 ? 'right' : ''}`.trim() ||
            'middle',
          choose: () => (ask ? ask({ of }) : (lift(of), told())),
        };
      }),
    again: () => (dirty = true),
  };
}
