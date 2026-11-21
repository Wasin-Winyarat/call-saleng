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

const MM = 96 / 25.4; // px ต่อ mm

const CSS = `
  @page { size: A4; margin: 16mm 14mm 18mm; }
  body { font-family: 'Noto Sans Thai', 'Leelawadee UI', Tahoma, sans-serif; font-size: 10.5pt; line-height: 1.55; color: #1F2421; }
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
  img { height: auto; border: 1px solid #D5D4CF; border-radius: 8px; display: block; }
  /* แถวภาพกึ่งกลางหน้า — ภาพมือถือหลายภาพเรียงแถวเดียวกัน / ภาพจอคอม (Admin) จำกัดความสูง */
  .fig { display: flex; justify-content: center; gap: 12px; margin: 10px 0 14px; break-inside: avoid; }
  .fig.phone img { width: 46mm; }
  .fig.wide img { max-width: 100%; }
  /* หัวข้อที่มีภาพมือถือ 1–2 ภาพ: ข้อความซ้าย ภาพขวา */
  .cols { display: grid; grid-template-columns: 1fr auto; gap: 18px; align-items: start; }
  .cols > .txt > :first-child { margin-top: 0; }
  .side { display: flex; flex-direction: column; gap: 10px; break-inside: avoid; }
  .side .fig { margin: 0; gap: 8px; }
  .side .fig img { width: 46mm; }
  .side .fig img:nth-child(2), .side .fig:has(img:nth-child(2)) img { width: 40mm; }
  /* ทั้งหัวข้อยาวไม่เกิน 1 หน้า → ย้ายไปหน้าใหม่ทั้งก้อน แทนการตัดกลางหัวข้อ */
  .keep { break-inside: avoid; }
`;

// จัดหน้าใน browser ก่อนพิมพ์:
// 1) รวมภาพที่อยู่ติดกันเป็นแถว (.fig) แยกภาพมือถือ (แนวตั้ง) / จอคอม (แนวนอน)
// 2) แบ่งเป็นหัวข้อ (h2/h3) — หัวข้อที่มีภาพมือถือ 1–2 ภาพ จัดเป็น 2 คอลัมน์ ข้อความซ้าย ภาพขวา
// 3) หัวข้อที่สูงไม่เกิน 1 หน้า ห้ามตัดข้ามหน้า; หัวข้อใหญ่ที่สั้นๆ ผูกกับหัวข้อย่อยแรก
function layoutForPrint(pageHeight) {
  const isImageOnly = (el) => el.tagName === 'IMG'
    || (el.tagName === 'P' && el.children.length > 0 && [...el.children].every((c) => c.tagName === 'IMG') && !el.textContent.trim());
  const blocks = [...document.body.children];
  for (let i = 0; i < blocks.length; i++) {
    if (!isImageOnly(blocks[i])) continue;
    const imgs = [];
    let j = i;
    while (j < blocks.length && isImageOnly(blocks[j])) {
      imgs.push(...(blocks[j].tagName === 'IMG' ? [blocks[j]] : blocks[j].querySelectorAll('img')));
      j++;
    }
    // ภาพจากจอมือถือกว้าง 390px @2x = 780px; ภาพจอคอม/การ์ด Admin กว้างกว่านั้น
    const phone = imgs.every((img) => img.naturalWidth <= 800);
    // ภาพมือถือรวมเป็นแถวเดียว / ภาพจอคอมแยกบรรทัดละภาพ (เรียงกันแล้วล้นความกว้างหน้า)
    const groups = phone ? [imgs] : imgs.map((img) => [img]);
    groups.forEach((group) => {
      const fig = document.createElement('div');
      fig.className = `fig ${phone ? 'phone' : 'wide'}`;
      blocks[i].before(fig);
      group.forEach((img) => {
        img.removeAttribute('width');
        // ภาพจอคอม: ย่อตามสัดส่วนความกว้างจริง (จอเต็ม 1280px ≈ 135mm, การ์ดแคบกว่าก็เล็กตาม) และสูงไม่เกิน 95mm
        if (!phone) img.style.width = `${Math.min(135 * img.naturalWidth / 1280, 95 * img.naturalWidth / img.naturalHeight, 182)}mm`;
        fig.appendChild(img);
      });
    });
    for (let k = i; k < j; k++) if (blocks[k].tagName !== 'IMG') blocks[k].remove();
    i = j - 1;
  }

  // ภาพมือถือ 1–2 ภาพ → วางคอลัมน์ขวาของหัวข้อ (ข้อความซ้าย); 3 ภาพขึ้นไป/จอคอม → แถวกึ่งกลาง
  const isSide = (el) => el.classList.contains('phone') && el.children.length <= 2;
  const hasRowOrTable = (els) => els.some((el) => el.tagName === 'TABLE' || (el.classList.contains('fig') && !isSide(el)));
  const chunks = [];
  for (const el of [...document.body.children]) {
    if (!chunks.length || /^H[23]$/.test(el.tagName)) chunks.push([]);
    chunks[chunks.length - 1].push(el);
  }
  // h2 ที่มีภาพข้างในบทนำ → ดึงหัวข้อย่อย h3 ที่ตามมา (ที่ไม่มีตาราง/ภาพของตัวเอง) มาไว้คอลัมน์ข้อความด้วย
  for (let i = 0; i < chunks.length; i++) {
    if (chunks[i][0].tagName !== 'H2' || !chunks[i].some(isSide)) continue;
    while (chunks[i + 1] && chunks[i + 1][0].tagName === 'H3'
      && !hasRowOrTable(chunks[i + 1]) && !chunks[i + 1].some(isSide)) chunks[i].push(...chunks.splice(i + 1, 1)[0]);
  }

  const sections = chunks.map((els) => {
    const sec = document.createElement('section');
    els[0].before(sec);
    const sideFigs = els.filter(isSide);
    if (sideFigs.length && /^H[23]$/.test(els[0].tagName)) {
      sec.append(els[0]);
      const cols = document.createElement('div'); cols.className = 'cols';
      const txt = document.createElement('div'); txt.className = 'txt';
      const side = document.createElement('div'); side.className = 'side';
      els.slice(1).forEach((el) => (isSide(el) ? side.append(el) : txt.append(el)));
      cols.append(txt, side);
      sec.append(cols);
    } else {
      sec.append(...els);
    }
    return sec;
  });

  // เผื่อ 7% เพราะความสูงตอนวัดกับตอนแบ่งหน้าจริงต่างกันเล็กน้อย (margin ที่ไม่ยุบรวมข้าม wrapper)
  const fits = (h) => h <= pageHeight * 0.93;
  // ไม่ตัดข้ามหน้าทั้งหัวข้อ: เฉพาะหัวข้อแบบ 2 คอลัมน์ (ข้อความผูกกับภาพข้าง) หรือหัวข้อสั้นมาก (≤ 1/4 หน้า)
  sections.forEach((sec) => {
    const h = sec.getBoundingClientRect().height;
    if (fits(h) && (sec.querySelector('.cols') || h <= pageHeight * 0.25)) sec.classList.add('keep');
  });
  // หัวข้อ h2 ที่มีแค่บทนำสั้นๆ → ผูกกับหัวข้อย่อยแรก ไม่ให้หัวข้อค้างท้ายหน้า (ถ้ารวมกันไม่เกิน 1 หน้า)
  sections.forEach((sec, i) => {
    const next = sections[i + 1];
    if (!next || !next.classList.contains('keep') || sec.firstElementChild?.tagName !== 'H2' || next.firstElementChild?.tagName !== 'H3') return;
    if (sec.getBoundingClientRect().height > pageHeight * 0.2) return;
    if (!fits(sec.getBoundingClientRect().height + next.getBoundingClientRect().height)) return;
    const pair = document.createElement('div'); pair.className = 'keep';
    sec.before(pair); pair.append(sec, next);
  });
  // หัวข้ออื่น: ผูกหัวข้อกับเนื้อหาจนถึงภาพแรก (ภายใน 3 บล็อก) — ส่วนที่เหลือไหลข้ามหน้าได้
  sections.filter((sec) => !sec.classList.contains('keep')).forEach((sec) => {
    const h = sec.firstElementChild;
    if (!/^H[23]$/.test(h?.tagName) || !h.nextElementSibling) return;
    const following = [];
    for (let el = h.nextElementSibling; el && following.length < 3; el = el.nextElementSibling) {
      following.push(el);
      if (el.classList.contains('fig')) break;
    }
    const upToFig = following.some((el) => el.classList.contains('fig')) ? following : following.slice(0, 1);
    const keep = document.createElement('div'); keep.className = 'keep';
    h.before(keep); keep.append(h, ...upToFig);
    if (!fits(keep.getBoundingClientRect().height)) { keep.before(...keep.children); keep.remove(); }
  });
  // h2 ที่มีแค่บทนำสั้นและยังไม่ได้ผูก → ผูกกับส่วนหัวของหัวข้อย่อยถัดไป (h3 + เนื้อหาแรก)
  sections.forEach((sec, i) => {
    const next = sections[i + 1];
    if (!next || sec.parentElement !== document.body || sec.firstElementChild?.tagName !== 'H2') return;
    if (sec.getBoundingClientRect().height > pageHeight * 0.2) return;
    const head = next.classList.contains('keep') ? next : next.firstElementChild;
    if (!head?.classList.contains('keep')) return;
    if (!fits(sec.getBoundingClientRect().height + head.getBoundingClientRect().height)) return;
    sec.classList.remove('keep');
    const pair = document.createElement('div'); pair.className = 'keep';
    sec.before(pair); pair.append(sec, head);
  });
}

async function main() {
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
      // วัดความสูงด้วย layout เดียวกับตอนพิมพ์: กว้าง = A4 − ขอบซ้ายขวา (182mm), สูงหน้า = 297 − 16 − 18 = 263mm
      await page.emulateMedia({ media: 'print' });
      await page.setViewportSize({ width: Math.round(182 * MM), height: 1000 });
      await page.evaluate(layoutForPrint, Math.floor(263 * MM) - 8);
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
}

module.exports = { layoutForPrint };
if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });
