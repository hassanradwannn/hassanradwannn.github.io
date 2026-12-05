import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const site = 'dist';
const imageVariants = JSON.parse(readFileSync('src/data/image-variants.json', 'utf8'));
test('homepage retains the approved Macintosh workstation and current navigation labels', () => {
  const html = readFileSync(join(site, 'index.html'), 'utf8');
  assert.match(html, /hassan \/ workspace/);
  assert.match(html, /BUILT TO BE OPENED\. NOT JUST LOOKED AT\./);
  assert.match(html, /01 \/ Desktop software/);
  assert.match(html, /03 \/ Driverless simulation/);
  assert.match(html, /08 \/ Agent tooling/);
  assert.match(html, /M60 37h7v7h-7zM91 37h7v7h-7z/);
  assert.match(html, /Simulation &amp; Testing with ASURT/);
  assert.equal((html.match(/>Contact me(?: <span|<\/a>)/g) || []).length, 2, 'desktop and mobile contact labels');
  assert.doesNotMatch(html, /Two projects|\/art\/workbench\.svg/);
});

test('homepage exposes substantive case studies as normal static links', () => {
  const html = readFileSync(join(site, 'index.html'), 'utf8');
  assert.match(html, /href="\/work\/asurt\/"/, 'ASURT case study must be directly linked');
  assert.match(html, /href="\/work\/hotel-reservation\/"/, 'Hotel case study must be directly linked');
  assert.match(html, /<main[\s>]/);
  assert.match(html, /href="#main"/);
});

test('ASURT publishes the exact supplied story and distinguishes preview from runtime screenshots', () => {
  const html = readFileSync(join(site, 'work/asurt/index.html'), 'utf8');
  assert.match(html, /<h1>ASURT CARLA · Formula Student Driverless Simulator<\/h1>/);
  assert.ok(html.includes('I built ASURT CARLA, a Formula Student driverless testbed built on CARLA and ROS 2. It lets our team test perception, SLAM, planning, and control using simulated ZED stereo cameras and Velodyne LiDAR. We can run cone courses on FlatAsphalt and Silverstone Split, vary weather and tyre grip, and record ROS bags to replay and debug runs.'));
  const names = ['01-silverstone-wet-road-preview', '02-silverstone-driving-telemetry', '03-acceleration-course-zed-camera', '04-silverstone-wet-road-runtime'];
  for (const name of names) {
    assert.ok(!html.includes(`href="/images/asurt/${name}.png"`), `no image download link: ${name}`);
    assert.ok(html.includes(`src="${imageVariants[`/images/asurt/${name}.png`].src}"`), `optimised colour image: ${name}`);
  }
  assert.equal((html.match(/<figcaption>/g) || []).length, 4);
  assert.doesNotMatch(html, /RUNTIME CAPTURE/);
  assert.match(html, /Silverstone wet-road development preview/);
  assert.match(html, /Project repository/);
  assert.match(html, /href="https:\/\/github\.com\/asurt-fsai\/Simulation-27"/);
  assert.doesNotMatch(html, /The intended Windows path|Architecture intent|A stronger demonstration would/);
});

test('OneCode is a published, attributed case study with four ordered demo-data captures', () => {
  const homepage = readFileSync(join(site, 'index.html'), 'utf8');
  assert.match(homepage, /href="\/work\/onecode\/"/);
  assert.match(homepage, /Forked from Chat on Steroids\./);
  const html = readFileSync(join(site, 'work/onecode/index.html'), 'utf8');
  assert.match(html, /Forked from Chat on Steroids\./);
  assert.match(html, /href="https:\/\/github\.com\/hassanradwannn\/OneCode"/);
  const names = ['01-onecode-workspace', '02-onecode-model-picker', '03-onecode-permissions', '04-onecode-remote'];
  let previous = -1;
  for (const name of names) {
    const position = html.indexOf(`src="${imageVariants[`/images/onecode/${name}.png`].src}"`);
    assert.ok(position > previous, `correct screenshot order: ${name}`);
    previous = position;
    assert.ok(!html.includes(`href="/images/onecode/${name}.png"`));
  }
  assert.equal((html.match(/— demo data\.<\/figcaption>/g) || []).length, 4);
  assert.doesNotMatch(html, /OneCode interface with demo data/);
  for (const term of ['Windows', 'Linux x64', 'MIT', 'ChatGPT', 'Gemini', 'Claude', 'OpenRouter', 'opt-in', 'MCP', 'skills', 'Parallel', 'steer', 'diffs', 'terminal', 'previews', 'Compact &amp; Resume', 'Tailscale', 'host']) {
    assert.ok(html.includes(term), `substantive workflow coverage: ${term}`);
  }
  assert.doesNotMatch(html, /latest release|873 focused tests|48 tests passed/i, 'do not promote release/demo values as evergreen evidence');
});

test('contact includes the public email as a mailto link', () => {
  const html = readFileSync(join(site, 'index.html'), 'utf8');
  assert.match(html, /href="mailto:contact@hassanradwan\.me"/);
});

test('contact includes the LinkedIn URL verified by the public GitHub social-accounts endpoint', () => {
  const html = readFileSync(join(site, 'index.html'), 'utf8');
  assert.match(html, /href="https:\/\/www\.linkedin\.com\/in\/hassanradwannn\/"/);
});

test('Hotel uses genuine guest home as the thumbnail and leads its five-screen gallery', () => {
  const guest = imageVariants['/images/hotel/01-guest-home.png'].src;
  for (const route of ['index.html', 'work/index.html']) {
    const html = readFileSync(join(site, route), 'utf8');
    assert.ok(html.includes(`src="${guest}"`));
  }
  const html = readFileSync(join(site, 'work/hotel-reservation/index.html'), 'utf8');
  const names = ['01-guest-home', '02-room-search-results', '03-reservation-cost-summary', '04-reservation-details', '05-admin-room-inventory'];
  let previous = -1;
  for (const name of names) {
    const source = imageVariants[`/images/hotel/${name}.png`].src;
    const index = html.indexOf(`src="${source}"`);
    assert.ok(index > previous, `hotel image order: ${name}`);
    assert.equal(html.split(`src="${source}"`).length - 1, 1, `no duplicate image: ${name}`);
    previous = index;
  }
  assert.ok(html.indexOf(`src="${guest}"`) < html.indexOf('class="case-facts"'));
  assert.doesNotMatch(html, /class="schematic"|href="[^"]+\.(png|webp)"/);
});

test('ORION leads the portfolio with its own mark and current branding', () => {
  for (const path of ['index.html', 'work/index.html']) {
    const html = readFileSync(join(site, path), 'utf8');
    assert.ok(html.indexOf('href="/work/orion/"') !== -1);
    assert.ok(html.indexOf('href="/work/orion/"') < html.indexOf('href="/work/onecode/"'));
    assert.match(html, /orion-mark-1bit\.png/);
  }
  const detail = readFileSync(join(site, 'work/orion/index.html'), 'utf8');
  assert.match(detail, /Personal AI - Reimagined/);
  assert.match(detail, /ORION Notch/);
  assert.doesNotMatch(detail, /Coucou|library-file:/i);
});

const pages = ['index.html', 'work/index.html', 'work/asurt/index.html', 'work/hotel-reservation/index.html', 'work/onecode/index.html', 'work/orion/index.html', '404.html'];

test('every page ships complete static content, canonical metadata and a local social card', () => {
  for (const page of pages) {
    const html = readFileSync(join(site, page), 'utf8');
    assert.match(html, /rel="canonical" href="https:\/\/hassanradwan\.me\//);
    assert.match(html, /property="og:image" content="https:\/\/hassanradwan\.me\/social.png"/);
    assert.match(html, /<meta name="description" content="[^"]+"/);
    assert.doesNotMatch(html, /<astro-island\b|client:load|client:only/, 'content must not require a hydrated application');
    for (const [script, source] of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)) {
      assert.match(script, /type="module"/, 'progressive enhancements are native modules');
      assert.match(source, /^\/_astro\/[\w.-]+\.js$/, 'enhancements are local static build assets');
      assert.ok(readFileSync(join(site, source.slice(1))).length > 0);
    }
    assert.doesNotMatch(html, /Chartyflow|coming soon|TODO|lorem ipsum/i);
    assert.doesNotMatch(html, /(?:F:|E:)\/|127\.0\.0\.1|100\.\d+\.\d+\.\d+|(?:secret|token|password)\s*[:=]/i);
  }
});

test('custom domain, crawler index and all three project routes survive a static build', () => {
  assert.equal(readFileSync('CNAME', 'utf8').trim(), 'hassanradwan.me');
  assert.equal(readFileSync(join(site, 'CNAME'), 'utf8').trim(), 'hassanradwan.me');
  const sitemap = readFileSync(join(site, 'sitemap.xml'), 'utf8');
  for (const path of ['/', '/work/', '/work/asurt/', '/work/hotel-reservation/', '/work/onecode/']) {
    assert.ok(sitemap.includes(`<loc>https://hassanradwan.me${path}</loc>`));
  }
  assert.ok(!sitemap.includes('/404'));
  const png = readFileSync(join(site, 'social.png'));
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});
