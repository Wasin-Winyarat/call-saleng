// ประกอบวิดีโอสาธิตเต็ม 66 วินาทีตาม pitch/video/storyboard.md
//   motion (เรนเดอร์ทีละเฟรมจาก pitch/video/motion/scenes.html) + จอจริง 47 วินาทีจาก demo.mp4 (ผลของ record_demo.js)
//   + ป้ายขั้นตอนบนจอจริง + ซับจาก voice.txt + เพลงประกอบ (make_music.js สังเคราะห์เอง ไม่มีลิขสิทธิ์ของใคร)
// ผลลัพธ์: pitch/video/final.mp4 (มีซับในตัว เปิด/ปิดได้) + pitch/video/subs.srt
//
// รัน: cd e2e; node record_demo.js   (ครั้งแรก หรือเมื่ออยากอัดจอจริงใหม่)
//      cd e2e; node build_video.js

const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const { chromium } = require('@playwright/test');
const { makeMusic } = require('./make_music');

const ROOT = path.resolve(__dirname, '..');
const VID = path.join(ROOT, 'pitch', 'video');
const BUILD = path.join(VID, 'build');
const SCENES = path.join(VID, 'motion', 'scenes.html');
const FPS = 30;

// ---------- ffmpeg ----------
function findTool(name) {
  const candidates = [process.env[name.toUpperCase()], name].filter(Boolean);
  const pkgRoot = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages');
  if (fs.existsSync(pkgRoot)) {
    for (const d of fs.readdirSync(pkgRoot).filter((n) => n.startsWith('Gyan.FFmpeg'))) {
      for (const sub of fs.readdirSync(path.join(pkgRoot, d))) {
        const exe = path.join(pkgRoot, d, sub, 'bin', `${name}.exe`);
        if (fs.existsSync(exe)) candidates.push(exe);
      }
    }
  }
  for (const c of candidates) if (spawnSync(c, ['-version'], { stdio: 'ignore' }).status === 0) return c;
  throw new Error(`ไม่พบ ${name} — ติดตั้งด้วย: winget install --id Gyan.FFmpeg -e`);
}
const FFMPEG = findTool('ffmpeg');

function ffmpeg(args) {
  const r = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`ffmpeg ล้มเหลว:\n${(r.stderr || '').slice(-3000)}`);
}

const X264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS)];

// ---------- เรนเดอร์ฉาก HTML ทีละเฟรม → mp4 ----------
async function renderScene(browser, scene, seconds, out) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const url = `${pathToFileURL(SCENES).href}?scene=${scene}&render=1&dur=${seconds}`;
  await page.goto(url);
  await page.evaluate(() => window.ready);
  const frames = Math.round(seconds * FPS);
  const proc = spawn(FFMPEG, ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', ...X264, out],
    { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  proc.stderr.on('data', (d) => { err += d; });
  const done = new Promise((res, rej) => proc.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg (${scene}): ${err}`)))));
  for (let i = 0; i < frames; i += 1) {
    await page.evaluate((t) => window.seek(t), i / FPS);
    const jpg = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!proc.stdin.write(jpg)) await new Promise((r) => proc.stdin.once('drain', r));
  }
  proc.stdin.end();
  await done;
  await page.close();
  console.log(`  ✓ ${scene} (${seconds} วินาที, ${frames} เฟรม)`);
}

// ---------- ป้ายขั้นตอน (PNG โปร่งใส 1920×1080) ----------
async function renderCaption(browser, no, text, out) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.setContent(`<!DOCTYPE html><html><head><meta charset="utf-8">
    <link href="https://fonts.googleapis.com/css2?family=Mitr:wght@500&display=swap" rel="stylesheet">
    <style>html,body{margin:0;background:transparent}
    .pill{position:absolute;left:72px;bottom:72px;display:flex;align-items:center;gap:22px;padding:18px 40px 18px 18px;border-radius:999px;
      background:rgba(255,255,255,.96);box-shadow:0 14px 40px rgba(0,0,0,.18);font:500 46px Mitr,'Leelawadee UI',sans-serif;color:#1F5C3D}
    .no{width:76px;height:76px;border-radius:50%;background:#2F7A4D;color:#fff;display:grid;place-items:center;font-size:42px}</style></head>
    <body><div class="pill"><span class="no">${no}</span>${text}</div></body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out, omitBackground: true });
  await page.close();
}

// ---------- ซับจาก voice.txt ----------
function buildSrt() {
  const src = fs.readFileSync(path.join(VID, 'voice.txt'), 'utf8');
  const blocks = [...src.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\s*-\s*(\d+):(\d+(?:\.\d+)?)\]\s*\n([\s\S]*?)(?=\n\s*\[|$)/g)];
  const ts = (m, s) => {
    const total = Number(m) * 60 + Number(s);
    const hh = String(Math.floor(total / 3600)).padStart(2, '0');
    const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const ss = (total % 60).toFixed(3).padStart(6, '0').replace('.', ',');
    return `${hh}:${mm}:${ss}`;
  };
  const srt = blocks.map((b, i) => `${i + 1}\n${ts(b[1], b[2])} --> ${ts(b[3], b[4])}\n${b[5].trim()}\n`).join('\n');
  const out = path.join(VID, 'subs.srt');
  fs.writeFileSync(out, srt, 'utf8');
  return out;
}

async function main() {
  const timeline = JSON.parse(fs.readFileSync(path.join(VID, 'timeline.json'), 'utf8'));
  const demo = path.join(VID, 'demo.mp4');
  if (!fs.existsSync(demo)) throw new Error('ไม่พบ pitch/video/demo.mp4 — รัน node record_demo.js ก่อน');
  fs.rmSync(BUILD, { recursive: true, force: true });
  fs.mkdirSync(BUILD, { recursive: true });

  // ---------- เวลาในจอจริง (จาก timeline.json ของ record_demo.js) ----------
  // จอจริง 47 วินาที (0:09–0:56) — เร่ง/ชะลอเท่ากันทุกช่วงด้วยอัตราเดียว ให้ใกล้ความเร็วจริงที่สุด
  // ยกเว้นช่วง 5 ได้เวลาเพิ่ม (extra) 3 วินาทีที่ตัดฉากตัวเลข 64.48% ออก — ให้เห็นขั้น "กำลังไปรับ" ชัดขึ้น
  const REAL_START = 9;
  const REAL_LEN = 47;
  const [u1, ad, sa, rp] = timeline.parts;
  const m = timeline.admin;
  const pieces = [
    { from: u1.clipStart, to: u1.clipEnd, no: 1, text: 'User สร้างรายการ' },
    { from: ad.clipStart, to: m.assign, no: 2, text: 'Admin จัดการรายการ' },
    { from: m.assign, to: m.change, no: 3, text: 'Admin เลือกซาเล้ง' },
    { from: m.change, to: ad.clipEnd, no: 4, text: 'เปลี่ยนซาเล้งได้' },
    { from: sa.clipStart, to: sa.clipEnd, no: 5, text: 'ซาเล้งรับและปิดงาน', extra: 3 },
    { from: rp.clipStart, to: rp.clipEnd, no: 6, text: 'Admin ดู Report ได้' },
  ];
  const rawTotal = pieces.reduce((a, p) => a + (p.to - p.from), 0);
  const extraTotal = pieces.reduce((a, p) => a + (p.extra || 0), 0);
  const speed = rawTotal / (REAL_LEN - extraTotal); // 1 = ความเร็วจริง
  let acc = 0;
  pieces.forEach((p, i) => {
    p.len = i === pieces.length - 1 ? REAL_LEN - acc : (p.to - p.from) / speed + (p.extra || 0);
    p.rate = (p.to - p.from) / p.len; // อัตราเร่งของช่วงนี้ (ช่วงที่มี extra ช้ากว่าช่วงอื่น)
    p.start = REAL_START + acc; // วินาทีในคลิปเต็ม
    acc += p.len;
  });

  const browser = await chromium.launch();
  try {
    console.log('▶ เรนเดอร์ motion');
    await renderScene(browser, 'pains', 6, path.join(BUILD, 'pains.mp4'));
    await renderScene(browser, 'brand', 3, path.join(BUILD, 'brand.mp4'));
    await renderScene(browser, 'beforeafter', 4, path.join(BUILD, 'beforeafter.mp4'));
    await renderScene(browser, 'end', 6, path.join(BUILD, 'end.mp4'));

    console.log('▶ ป้ายขั้นตอน');
    for (const p of pieces) await renderCaption(browser, p.no, p.text, path.join(BUILD, `cap${p.no}.png`));

    // ---------- จอจริง 47 วินาที + ป้ายทีละช่วง ----------
    console.log(`▶ ตัดต่อจอจริง (${rawTotal.toFixed(1)} → ${REAL_LEN} วินาที, ความเร็ว ${speed.toFixed(2)}x)`);
    const inputs = [demo, ...pieces.map((p) => path.join(BUILD, `cap${p.no}.png`))];
    const f = [];
    pieces.forEach((p, k) => {
      const fit = `tpad=stop_mode=clone:stop_duration=2,trim=duration=${p.len.toFixed(3)},setpts=PTS-STARTPTS`;
      f.push(`[0:v]trim=start=${p.from.toFixed(3)}:end=${p.to.toFixed(3)},setpts=(PTS-STARTPTS)/${p.rate.toFixed(4)},fps=${FPS},${fit}[s${k}]`);
      f.push(`[s${k}][${k + 1}:v]overlay=0:0:eof_action=repeat[o${k}]`);
    });
    f.push(`${pieces.map((_, k) => `[o${k}]`).join('')}concat=n=${pieces.length}:v=1:a=0[real]`);
    const real = path.join(BUILD, 'real.mp4');
    ffmpeg([...inputs.flatMap((i) => ['-i', i]), '-filter_complex', f.join(';'), '-map', '[real]', ...X264, real]);

    // ---------- รวมทั้งหมด + ซับ ----------
    console.log('▶ รวมเป็น final.mp4');
    const order = ['pains', 'brand', 'real', 'beforeafter', 'end'].map((n) => path.join(BUILD, `${n}.mp4`));
    const srt = buildSrt();
    const music = makeMusic(66, path.join(VID, 'music.wav'));
    const out = path.join(VID, 'final.mp4');
    ffmpeg([
      ...order.flatMap((i) => ['-i', i]), '-i', srt, '-i', music,
      '-filter_complex', `${order.map((_, k) => `[${k}:v]`).join('')}concat=n=${order.length}:v=1:a=0[v];`
        + `[${order.length + 1}:a]loudnorm=I=-18:TP=-1.5:LRA=7,aresample=48000[a]`, // ระดับเพลงพื้นหลังสำหรับ present
      '-map', '[v]', '-map', '[a]', '-map', `${order.length}:s`, ...X264, '-c:a', 'aac', '-b:a', '192k',
      '-c:s', 'mov_text', '-metadata:s:s:0', 'language=tha', '-shortest', '-movflags', '+faststart', out,
    ]);

    const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
    console.log(`\n🎬 ${path.relative(ROOT, out)} · ซับ ${path.relative(ROOT, srt)}`);
    for (const p of pieces) console.log(`  ${fmt(p.start)}–${fmt(p.start + p.len)}  ${p.no} · ${p.text}`);
    fs.writeFileSync(path.join(VID, 'final-timeline.json'), JSON.stringify(pieces.map(({ no, text, start, len }) => ({ no, text, start, end: start + len })), null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(`\n✖ ${err.message}`);
  process.exit(1);
});
