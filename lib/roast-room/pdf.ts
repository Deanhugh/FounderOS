/**
 * A plain verdict PDF. Helvetica is a standard font, so this needs no
 * bundled typeface. The upstream room used jsPDF plus Montserrat and the
 * AIS brand; this copy keeps the export and drops the brand assets.
 */

function pdfSafe(s: string): string {
  return s
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E\n]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  for (const raw of text.split('\n')) {
    const words = raw.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (next.length > width && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    if (line) out.push(line);
  }
  return out;
}

export function verdictPdf(markdown: string): Buffer {
  const lines = wrap(markdown, 88);
  const pageSize = 46;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += pageSize) pages.push(lines.slice(i, i + pageSize));
  if (!pages.length) pages.push(['Roast Room verdict']);

  const objects: string[] = [];
  const pageIds: number[] = [];
  // 1 catalog, 2 pages, 3 font, then each page + content
  let next = 4;
  const contentIds: number[] = [];
  for (let p = 0; p < pages.length; p++) {
    pageIds.push(next++);
    contentIds.push(next++);
  }

  const kids = pageIds.map((id) => `${id} 0 R`).join(' ');
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';

  pages.forEach((page, i) => {
    const commands = ['BT', '/F1 10 Tf', '54 740 Td', '14 TL'];
    page.forEach((line, li) => {
      if (li === 0) commands.push(`(${pdfSafe(line)}) Tj`);
      else commands.push(`T* (${pdfSafe(line)}) Tj`);
    });
    commands.push('ET');
    const stream = commands.join('\n');
    objects[contentIds[i]] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    objects[pageIds[i]] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentIds[i]} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`;
  });

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let id = 1; id < objects.length; id++) {
    if (!objects[id]) continue;
    offsets[id] = body.length;
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = body.length;
  const count = objects.length;
  let xrefBody = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let id = 1; id < count; id++) {
    xrefBody += `${String(offsets[id] ?? 0).padStart(10, '0')} 00000 n \n`;
  }
  body += xrefBody;
  body += `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, 'utf8');
}
