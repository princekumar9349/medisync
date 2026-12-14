/**
 * Turns the printable prescription HTML into a PDF file, in the browser.
 *
 * Each page is drawn by the browser itself and stored as an image, so Hindi and other
 * scripts come out exactly as on screen, without shipping fonts or a PDF library.
 */

const PX_PER_MM = 96 / 25.4;
const PT_PER_MM = 72 / 25.4;
const PAGES = { A4: [210, 297], A5: [148, 210] } as const;
const MARGIN_MM = 12; // same as the @page margin in the server's template
const SCALE = 2; // sharp enough to print

interface PageImage {
  jpeg: Uint8Array;
  width: number;
  height: number;
}

/** Loads the HTML in a hidden frame (scripts stay disabled). */
export function loadFrame(html: string, width: number): Promise<HTMLIFrameElement> {
  return new Promise((resolve) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = `position:fixed;left:-10000px;top:0;border:0;width:${width}px;height:100px`;
    frame.onload = () => resolve(frame);
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}

/** Where each page starts and ends, without cutting through a medicine row or the signature. */
function pageSlices(doc: Document, total: number, pageHeight: number): [number, number][] {
  const box = (el: Element) => el.getBoundingClientRect();
  const keepWhole = Array.from(doc.querySelectorAll('header, tr, .sign, .cancelled, p')).map(box);
  const cuts = Array.from(doc.body.querySelectorAll('tr, h3, p, div, footer'))
    .filter((el) => el.previousElementSibling?.tagName !== 'H3') // keep a heading with its text
    .map((el) => Math.floor(box(el).top))
    .filter((y) => !keepWhole.some((r) => y > r.top + 1 && y < r.bottom - 1));

  const slices: [number, number][] = [];
  let start = 0;
  while (total - start > pageHeight) {
    const limit = start + pageHeight;
    const fitting = cuts.filter((y) => y <= limit && y > start + pageHeight * 0.3);
    const end = fitting.length ? Math.max(...fitting) : limit;
    slices.push([start, end]);
    start = end;
  }
  slices.push([start, total]);
  return slices;
}

async function drawPage(markup: string, width: number, total: number, [start, end]: [number, number]): Promise<PageImage> {
  const height = Math.ceil(end - start);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * SCALE}" height="${height * SCALE}" ` +
    `viewBox="0 ${start} ${width} ${height}"><foreignObject width="${width}" height="${total}">${markup}</foreignObject></svg>`;

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = width * SCALE;
  canvas.height = height * SCALE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot create the PDF. Use Print and choose "Save as PDF".');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0);

  const base64 = canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  return {
    jpeg: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)),
    width: canvas.width,
    height: canvas.height,
  };
}

/** A minimal PDF: one image per page, placed inside the margins. */
function buildPdf(images: PageImage[], [widthMm, heightMm]: readonly [number, number]): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;

  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, body: string, stream?: Uint8Array) => {
    offsets[id] = length;
    write(`${id} 0 obj\n${body}\n`);
    if (stream) {
      write('stream\n');
      write(stream);
      write('\nendstream\n');
    }
    write('endobj\n');
  };

  const pageWidth = widthMm * PT_PER_MM;
  const pageHeight = heightMm * PT_PER_MM;
  const margin = MARGIN_MM * PT_PER_MM;
  const contentWidth = pageWidth - 2 * margin;
  const pageIds = images.map((_, i) => 3 + i * 3);

  write('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${images.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`);

  images.forEach((image, i) => {
    const id = pageIds[i];
    const drawnHeight = (image.height / image.width) * contentWidth;
    const content = encoder.encode(
      `q ${contentWidth.toFixed(2)} 0 0 ${drawnHeight.toFixed(2)} ${margin.toFixed(2)} ` +
        `${(pageHeight - margin - drawnHeight).toFixed(2)} cm /Page Do Q`,
    );
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] ` +
        `/Resources << /XObject << /Page ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`,
    );
    object(id + 1, `<< /Length ${content.length} >>`, content);
    object(
      id + 2,
      `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.jpeg.length} >>`,
      image.jpeg,
    );
  });

  const xref = length;
  const count = 3 + images.length * 3;
  write(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id += 1) write(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  write(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

export async function htmlToPdf(html: string): Promise<Blob> {
  const size = /size:\s*A5/.test(html) ? PAGES.A5 : PAGES.A4;
  const width = Math.floor((size[0] - 2 * MARGIN_MM) * PX_PER_MM);
  const pageHeight = Math.floor((size[1] - 2 * MARGIN_MM) * PX_PER_MM);

  const frame = await loadFrame(html, width);
  try {
    const doc = frame.contentDocument;
    if (!doc) throw new Error('Could not prepare the PDF.');
    doc.body.style.padding = '0 1px'; // the PDF margins replace the screen padding (1px keeps table borders)
    await Promise.all(Array.from(doc.images, (img) => img.decode().catch(() => {})));

    const total = Math.ceil(doc.body.getBoundingClientRect().height) + 2;
    const markup = new XMLSerializer().serializeToString(doc.documentElement);
    const images: PageImage[] = [];
    for (const slice of pageSlices(doc, total, pageHeight)) {
      images.push(await drawPage(markup, width, total, slice));
    }
    return buildPdf(images, size);
  } finally {
    frame.remove();
  }
}
