'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const project = new URL('https://stane-lang.github.io/website/');

test('GitHub Pages can resolve the homepage assets under the project path', () => {
  const assets = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)]
    .map(match => new URL(match[1], project))
    .filter(asset => asset.origin === project.origin);
  assert.ok(assets.length > 0);
  for (const asset of assets) {
    assert.ok(asset.href.startsWith(project.href), asset.href);
    const file = asset.pathname.slice(project.pathname.length);
    assert.ok(fs.statSync(path.join(root, file)).isFile(), file);
  }
});

test('the install command and GitHub button point to the public language repository', () => {
  const lang = 'https://github.com/stane-lang/stane';
  const command = html.match(/<code id="install-cmd">(.+?)<\/code>/)[1].replace(/<[^>]+>/g, '');
  assert.equal(command, 'cargo install --git ' + lang + ' --locked stane');
  assert.ok(html.includes('<a class="git" href="' + lang + '"'));
});
