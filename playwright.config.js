// Playwright config: runs against the built single file over file:// with the system Chrome.
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: 'test/e2e',
  outputDir: 'test-results',
  timeout: 30000,
  reporter: [['list']],
  use: { browserName: 'chromium', launchOptions: { executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' }, viewport: { width: 1100, height: 900 }, userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' },
});
