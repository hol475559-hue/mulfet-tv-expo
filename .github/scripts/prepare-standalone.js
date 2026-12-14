// CI only: lets the app build outside its Replit pnpm workspace.
// It rewrites package.json and app.json inside the build machine; the
// files in the repository stay exactly as they are.
const fs = require('fs');

const CATALOG_VERSIONS = {
  '@tanstack/react-query': '^5.80.0',
  zod: '^3.25.76',
};
// Replit-only tools that are not needed to build the iPhone app.
const DROP = new Set(['create-launch']);

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
pkg.name = 'mulfet-tv';
for (const field of ['dependencies', 'devDependencies']) {
  const deps = pkg[field] || {};
  for (const [name, range] of Object.entries(deps)) {
    const spec = String(range);
    if (spec.startsWith('workspace:') || DROP.has(name)) {
      delete deps[name];
    } else if (spec.startsWith('catalog:')) {
      if (!CATALOG_VERSIONS[name]) {
        throw new Error(`No version set for catalog dependency ${name}`);
      }
      deps[name] = CATALOG_VERSIONS[name];
    }
  }
}
fs.writeFileSync('package.json', `${JSON.stringify(pkg, null, 2)}\n`);

const app = JSON.parse(fs.readFileSync('app.json', 'utf8'));
app.expo.ios = app.expo.ios || {};
if (!app.expo.ios.bundleIdentifier) {
  app.expo.ios.bundleIdentifier = process.env.IOS_BUNDLE_ID || 'com.mulfet.mulfettv';
}
fs.writeFileSync('app.json', `${JSON.stringify(app, null, 2)}\n`);

const tsconfig = JSON.parse(fs.readFileSync('tsconfig.json', 'utf8'));
delete tsconfig.references;
fs.writeFileSync('tsconfig.json', `${JSON.stringify(tsconfig, null, 2)}\n`);

console.log('Standalone package.json:', JSON.stringify(pkg, null, 2));
console.log('iOS bundle id:', app.expo.ios.bundleIdentifier);
