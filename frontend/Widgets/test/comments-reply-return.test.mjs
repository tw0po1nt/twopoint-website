import { GlobalRegistrator } from '@happy-dom/global-registrator';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const manifest = JSON.parse(await readFile('dist/manifest.json', 'utf8'));

// The link in the validation email of a reply: the widget added the thread, and the backend added the validation ID.
GlobalRegistrator.register({
  url: 'http://localhost:4321/posts/a-post/?email=reader%40example.com&name=Reader&comment=Me%20too&replyTo=a&commenterValidationId=validation-2#comments',
});

document.body.innerHTML = `
  <details id="comments"><summary>$ comments --list</summary><div id="good" data-widget="comments" data-api="https://api.test" data-slug="a-post" data-author="Matthew Watt"><p>static</p></div></details>`;

const scrolled = [];
Element.prototype.scrollIntoView = function () {
  scrolled.push(this.id);
};

const comments = [
  { id: 'a', createdDate: '2026-10-01T09:30:00Z', commenter: 'Ada', content: '<p>a</p>\n', replyTo: null, writer: 'commenter' },
  { id: 'b', createdDate: '2026-10-02T09:30:00Z', commenter: 'Linus', content: '<p>b</p>\n', replyTo: null, writer: 'commenter' },
];

const calls = [];
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), init });
  return new Response(JSON.stringify({ success: true, message: null, data: comments }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

await import(pathToFileURL(path.resolve('dist', manifest.entries.comments.file)).href);
await new Promise((resolve) => setTimeout(resolve, 50));

const mount = document.getElementById('good');

test('the return of a reply posts it, and the reply form is closed', () => {
  assert.equal(document.getElementById('comments').open, true, 'The panel is open');
  const post = calls.filter((call) => call.init.method === 'POST');
  assert.equal(post.length, 1, 'One post request');
  assert.deepEqual(JSON.parse(post[0].init.body), { ValidationId: 'validation-2', Comment: 'Me too', ReplyTo: 'a' });
  assert.equal(mount.querySelector('form.comment-reply-form'), null, 'The reply form is closed');
});

test('the thread of the reply says it waits for approval', () => {
  const thread = mount.querySelector('#comment-a').closest('li');
  assert.match(thread.textContent, /will appear here once it's approved/);
});

test('the page form stays empty, and the URL loses its query', () => {
  assert.equal(mount.querySelector('textarea[name="comment"]').value, '');
  assert.equal(mount.querySelector('form.comment-form:not(.comment-reply-form) .comment-status').textContent, '');
  assert.equal(location.href, 'http://localhost:4321/posts/a-post/#comments');
});
