// แปลงคู่มือ markdown ใน docs/06-user-manual/ เป็น PDF → webapp/manual/*.pdf (ปุ่ม "คู่มือการใช้งาน" ในแอปลิงก์มาที่ไฟล์เหล่านี้)
// รัน: cd e2e; npm run manual:pdf   (ถ่ายภาพหน้าจอใหม่ก่อนด้วย npm run screens ถ้าหน้าจอเปลี่ยน)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { marked } = require('marked');
const { chromium } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(ROOT, 'docs', '06-user-manual');
const OUT = path.join(ROOT, 'webapp', 'manual');

const MANUALS = [
  { file: 'user-manual.md', out: 'user-manual.pdf' },
  { file: 'admin-manual.md', out: 'admin-manual.pdf' },
  { file: 'saleng-manual.md', out: 'saleng-manual.pdf' },
];

// wikilink ของ Obsidian ([[path|label]]) ใช้ใน PDF ไม่ได้ → เหลือแค่ข้อความ
const stripWikilinks = (md) => md
  .replace(/(\s·\s)?ดูคู่มืออื่น:.*$/gm, '') // ลิงก์ไปคู่มืออื่นกดใน PDF ไม่ได้
  .replace(/\[\[([^\]|]+)(?:\\?\|([^\]]+))?\]\]/g, (_, target, label) => label || target);

const CSS = `
  @page { size: A4; margin: 16mm 14mm 18mm; }
  body { font-family: 'Noto Sans Thai', 'Leelawadee UI', Tahoma, sans-serif; font-size: 11pt; line-height: 1.65; color: #1F2421; }
  h1 { font-size: 22pt; color: #2F6B3F; border-bottom: 3px solid #2F6B3F; padding-bottom: 6px; margin: 0 0 12px; }
  h2 { font-size: 15pt; color: #2F6B3F; margin: 22px 0 8px; break-after: avoid; }
  h3 { font-size: 12.5pt; margin: 16px 0 6px; break-after: avoid; }
  p, li { orphans: 3; widows: 3; }
  blockquote { margin: 10px 0; padding: 8px 14px; background: #EEF5EF; border-left: 4px solid #2F6B3F; border-radius: 6px; }
  blockquote p { margin: 2px 0; }
  code { font-family: Consolas, monospace; background: #F1F0EC; padding: 1px 4px; border-radius: 4px; font-size: 9.5pt; }
  pre { background: #F1F0EC; padding: 10px 12px; border-radius: 6px; white-space: pre-wrap; break-inside: avoid; }
  pre code { background: none; padding: 0; }
  table { border-collapse: collapse; width: 100%; margin: 10px 0; font-size: 10pt; break-inside: avoid; }
  th, td { border: 1px solid #D5D4CF; padding: 5px 8px; text-align: left; vertical-align: top; }
  th { background: #EEF5EF; }
  hr { border: none; border-top: 1px solid #D5D4CF; margin: 16px 0; }
  img { max-width: 100%; height: auto; border: 1px solid #D5D4CF; border-radius: 8px; margin: 6px 6px 6px 0; break-inside: avoid; vertical-align: top; }
  p:has(> img) { break-inside: avoid; }
`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const keepHtml = process.env.MANUAL_HTML_DIR; // ตั้งค่านี้ถ้าอยากเก็บ HTML ไว้ตรวจหน้าตา
  const tmpDir = keepHtml || fs.mkdtempSync(path.join(os.tmpdir(), 'manual-pdf-'));
  const browser = await chromium.launch();
  const page = await browser.newPage();
  try {
    for (const m of MANUALS) {
      const md = stripWikilinks(fs.readFileSync(path.join(SRC, m.file), 'utf8'));
      const title = (md.match(/^#\s+(.+)$/m) || [, m.file])[1];
      const html = `<!doctype html><html lang="th"><head><meta charset="utf-8">
        <base href="${pathToFileURL(SRC + path.sep).href}">
        <title>${title}</title>
        <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;600;700&display=swap" rel="stylesheet">
        <style>${CSS}</style></head><body>${marked.parse(md)}</body></html>`;
      const tmp = path.join(tmpDir, m.file.replace(/\.md$/, '.html'));
      fs.writeFileSync(tmp, html);
      await page.goto(pathToFileURL(tmp).href, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.pdf({
        path: path.join(OUT, m.out),
        format: 'A4',
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: `<div style="width:100%; font-size:8px; color:#888; padding:0 14mm; display:flex; justify-content:space-between;">
          <span>กรีนซาเล้ง — ${title}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
      });
      console.log(`✓ ${m.out}`);
    }
  } finally {
    await browser.close();
    if (!keepHtml) fs.rmSync(tmpDir, { recursive: true, force: true });
  }
})().catch((err) => { console.error(err); process.exit(1); });
