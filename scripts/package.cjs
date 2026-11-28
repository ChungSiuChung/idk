const path = require('node:path');
const fs = require('node:fs/promises');
const { execFileSync } = require('node:child_process');

(async () => {
  const { packager } = await import('@electron/packager');
  const paths = await packager({
    dir: path.resolve(__dirname, '..'), out: path.resolve(__dirname, '../dist'),
    name: '美債股市研究室', executableName: 'TreasuryEquityLab',
    platform: 'darwin', arch: 'arm64', overwrite: true, asar: true,
    appBundleId: 'local.research.treasury-equity-lab', appCategoryType: 'public.app-category.finance',
    extendInfo: { CFBundleDisplayName: '美債股市研究室' },
    icon: path.resolve(__dirname, '../assets/icon.icns'),
    appVersion: '1.0.0', buildVersion: '1.0.0',
    ignore: [/^\/artifacts($|\/)/, /^\/tests($|\/)/, /^\/scripts($|\/)/, /^\/dist($|\/)/, /^\/README\.md$/, /^\/.*\.command$/]
  });
  const bundle = path.join(paths[0], '美債股市研究室.app');
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', bundle], { stdio: 'inherit' });
  console.log(`Built: ${bundle}`);
  const launcher = path.resolve(__dirname, '../開啟美債股市研究室.command');
  await fs.writeFile(launcher, '#!/bin/zsh\nset -e\nunset ELECTRON_RUN_AS_NODE\nTASK_DIR="${0:A:h}"\nopen "$TASK_DIR/dist/美債股市研究室-darwin-arm64/美債股市研究室.app"\n', 'utf8');
  await fs.chmod(launcher, 0o755);
})().catch(error => { console.error(error); process.exitCode = 1; });
