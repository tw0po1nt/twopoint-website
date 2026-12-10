import { GlobalRegistrator } from '@happy-dom/global-registrator';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const manifest = JSON.parse(await readFile('dist/manifest.json', 'utf8'));

// The link in the validation email adds the validation ID to the redirect URI of the widget.
GlobalRegistrator.register({
  url: 'http://localhost:4321/posts/a-post/?email=reader%40example.com&name=Reader&comment=Nice%20post&commenterValidationId=validation-2#comments',
});

document.body.innerHTML = `
  <details id="panel"><summary>$ comments --list</summary><div id="good" data-widget="comments" data-api="https://api.test" data-slug="a-post" data-author="Matthew Watt"><p>static</p></div></details>`;

const calls = [];
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), init });
  if (init.method === 'POST') {
    return new Response(JSON.stringify({ success: false, message: 'The commenter is banned', data: null }), {
      status: 400,
    });
  }
  return new Response(JSON.stringify({ success: true, message: null, data: [] }), { status: 200 });
};

await import(pathToFileURL(path.resolve('dist', manifest.entries.comments.file)).href);
await new Promise((resolve) => setTimeout(resolve, 20));

const mount = document.getElementById('good');
const field = (name) => mount.querySelector(`[name="${name}"]`);

test('a refused auto-post keeps the comment text, so the reader can post it manually', () => {
  const post = calls.filter((call) => call.init.method === 'POST');
  assert.equal(post.length, 1, 'One post request');
  assert.equal(field('comment').value, 'Nice post', 'The comment keeps its text');
  assert.equal(field('comment').disabled, false, 'The comment box is not locked');
  assert.equal(
    mount.querySelector('form.comment-form button[type="submit"]').disabled,
    false,
    '[post comment] is enabled',
  );
  assert.equal(mount.querySelector('.comment-status').textContent, 'The commenter is banned');
});
