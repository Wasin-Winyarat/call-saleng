// @ts-check
// ถ่ายภาพหน้าจอประกอบคู่มือ (docs/06-user-manual/images/) จาก Firebase Emulator — ไม่ใช่ชุดเทสต์
// รัน: cd e2e; npm run screens   (ไม่ถูกรันพร้อม npm test เพราะ testDir แยกกัน)
const base = require('./playwright.config');
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  ...base,
  testDir: './manual-screens',
  timeout: 10 * 60_000,
  retries: 0,
  reporter: [['list']],
  use: { ...base.use, trace: 'off', screenshot: 'off' },
});
