// PDF files with made-up plans in them, the way an architect's program, a scanner and an estate agent make them.
import { deflateSync } from 'node:zlib';

const n = (v) => +v.toFixed(2),
  grey = (v) => n(Math.max(0, Math.min(1, v)));

/** A PDF from a list of pages: { w, h, body, images, turn }. `body` is what is drawn, in points from the bottom left. */
export function pdf(list, { info = '' } = {}) {
  const parts = [],
    add = (body) => parts.push(Buffer.isBuffer(body) ? body : Buffer.from(body, 'latin1')),
    stream = (dict, data) =>
      Buffer.concat([
        Buffer.from(`<< ${dict} /Length ${data.length} >>\nstream\n`, 'latin1'),
        data,
        Buffer.from('\nendstream', 'latin1'),
      ]);
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids = [];
  for (const { w, h, body, images = [], turn = 0 } of list) {
    const names = images.map(({ dict, data }, i) => {
      add(stream('/Type /XObject /Subtype /Image ' + dict, data));
      return `/I${i} ${parts.length} 0 R`;
    });
    add(stream('/Filter /FlateDecode', deflateSync(Buffer.from(body, 'latin1'))));
    const at = parts.length;
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(w)} ${n(h)}] /Rotate ${turn} /Contents ${at} 0 R /Resources << /Font << /F 3 0 R >> /XObject << ${names.join(' ')} >> >> >>`,
    );
    kids.push(`${parts.length} 0 R`);
  }
  parts[1] = Buffer.from(`<< /Type /Pages /Count ${kids.length} /Kids [${kids.join(' ')}] >>`);
  const out = [Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n', 'latin1')],
    where = [];
  let size = out[0].length;
  parts.forEach((p, i) => {
    const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), p, Buffer.from('\nendobj\n')]);
    where.push(size);
    size += b.length;
    out.push(b);
  });
  out.push(
    Buffer.from(
      `xref\n0 ${parts.length + 1}\n0000000000 65535 f \n${where.map((v) => String(v).padStart(10, 0) + ' 00000 n \n').join('')}trailer\n<< /Size ${parts.length + 1} /Root 1 0 R ${info} >>\nstartxref\n${size}\n%%EOF\n`,
    ),
  );
  return Buffer.concat(out);
}
export const write = (x, y, size, text) =>
  `BT /F ${n(size)} Tf 0 g ${n(x)} ${n(y)} Td (${text.replace(/[()\\]/g, '\\$&')}) Tj ET\n`;

/** A drawing made of lines, laid on a page: its left bottom corner at `x`, `y`, `k` points for one of its own. */
export function strokes({ H, marks }, x, y, k) {
  const X = (v) => n(x + v * k),
    Y = (v) => n(y + (H - v) * k);
  let out = '1 J 1 j\n';
  for (const { box, line, w, v } of marks)
    if (box)
      out += `${grey(v)} g ${X(box[0])} ${Y(box[3])} ${n((box[2] - box[0]) * k)} ${n((box[3] - box[1]) * k)} re f\n`;
    else out += `${grey(v)} G ${n(w * k)} w ${X(line[0])} ${Y(line[1])} m ${X(line[2])} ${Y(line[3])} l S\n`;
  return out;
}
/** A picture of points, as a scanner or a chat puts it on a page. */
export function points({ data, width, height }) {
  const raw = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i++) for (let c = 0; c < 3; c++) raw[i * 3 + c] = data[i * 4 + c];
  return {
    dict: `/Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode`,
    data: deflateSync(raw),
  };
}
export const image = (i, x, y, w, h) => `q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(y)} cm /I${i} Do Q\n`;
