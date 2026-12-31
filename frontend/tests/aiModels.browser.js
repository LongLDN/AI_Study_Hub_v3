import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

let server, browser;
before(async () => {
  server = await createServer({
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  await server.listen();
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
});
after(async () => { await browser?.close(); await server?.close(); });

async function open(t, role, path, api) {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(12000);
  const base = server.resolvedUrls.local[0];
  const user = { userId: 20, role, fullName: 'Local Tester', majorId: 1 };
  await page.addInitScript(profile => {
    localStorage.setItem('user', JSON.stringify(profile));
    localStorage.setItem('token', 'test-only');
  }, user);
  await page.route('**/*', route => {
    const req = route.request();
    if (!req.url().startsWith(base)) return route.abort();
    const url = new URL(req.url());
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (url.pathname === '/api/users/20') return route.fulfill({ json: user });
    const streaming = url.pathname.startsWith('/api/chat/stream/');
    if (streaming && req.method() === 'DELETE') return route.fulfill({ status: 204 });
    const data = api(streaming ? '/api/chat/stream' : url.pathname, req.method(), req.postDataJSON());
    if (streaming) {
      const events = [{ sessionId: data.sessionId }, { delta: data.answer },
        { suggestions: ['Show an example'] }, { result: data }];
      return route.fulfill({ contentType: 'application/x-ndjson',
        body: events.map(event => JSON.stringify(event) + '\n').join('') });
    }
    return route.fulfill({ json: data ?? [] });
  });
  await page.goto(base + path);
  return page;
}

test('Chat formats math and tables, regenerates, follows up and stops', async t => {
  const calls = [];
  const page = await open(t, 'STUDENT', 'student/ai-tutor', (url, method, body) => {
    if (url === '/api/chat/stream') {
      calls.push(body);
      return {sessionId: 41, answer: '| Test |\n| --- |\n| $x^2$ |\n\nReply ' + calls.length};
    }
  });
  const input = page.getByPlaceholder('Type your question here...');
  const mode = page.getByRole('combobox', {name: 'Study mode'});
  await mode.waitFor();
  assert.equal(await mode.locator('option').count(), 8);
  await mode.selectOption('tutor');
  await input.fill('Explain');
  await input.press('Enter');
  await page.locator('.answer-table .katex').waitFor();
  await page.evaluate(() => {
    navigator.clipboard.writeText = async text => { window.copiedAnswer = text; };
  });
  await page.getByRole('button', {name: 'Copy', exact: true}).click();
  await page.getByText('Copied', {exact: true}).waitFor();
  assert.match(await page.evaluate(() => window.copiedAnswer), /Reply 1/);
  await page.getByRole('button', {name: 'Regenerate'}).click();
  await page.getByText('Reply 2').waitFor();
  assert.equal(calls[0].studyMode, 'tutor');
  assert.equal(calls[1].studyMode, 'tutor');
  assert.equal(calls[1].regenerate, true);
  assert.equal(calls[1].sessionId, 41);
  assert.equal(await page.locator('.chat-message').count(), 2);
  await mode.selectOption('coding');
  await page.getByRole('button', {name: 'Show an example'}).click();
  await page.getByText('Reply 3').waitFor();
  assert.equal(calls[2].message, 'Show an example');
  assert.equal(calls[2].studyMode, 'coding');
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/api/chat/stream/*', async route => {
    if (route.request().method() === 'POST') await pending;
    await route.fallback();
  });
  await page.getByRole('button', {name: 'Regenerate'}).click();
  await page.getByRole('button', {name: 'Stop generating'}).click();
  release();
  await page.getByText('Stopped. Original answer kept.').waitFor();
  assert.equal(await page.getByText('Reply 3').count(), 1);
});

test('Tutor picker keeps Close below the topbar when document focus opens', async t => {
  const subjects = Array.from({ length: 16 }, (_, i) => ({
    subjectId: i + 1, subjectCode: 'CS' + (101 + i), subjectName: 'Course ' + i, documentCount: 12
  }));
  const page = await open(t, 'STUDENT', 'student/ai-tutor', url => {
    if (url === '/api/library/users/20') return { semesters: [{ semesterName: 'Semester 1', subjects }] };
    if (url === '/api/documents/user/20') return Array.from({ length: 12 }, (_, i) => ({
      userId: 20, visibilityStatus: 'PRIVATE', subjectId: 1, documentId: i + 1,
      documentName: i === 10 ? 'Review ' + 'chapter '.repeat(15) + '11.pdf' : 'Lesson ' + (i + 1) + '.pdf',
      summaryStatus: i === 9 ? 'FAILED' : i === 8 ? 'PENDING' : 'COMPLETED'
    }));
  });
  await page.setViewportSize({width: 1440, height: 810});
  await page.getByRole('button', {name: 'Choose subjects from library'}).click();
  const picker = page.locator('.chat-course-picker');
  await picker.locator('.chat-course-picker-item').filter({hasText:'CS101'}).click();
  await picker.getByText('Optional document focus').waitFor();
  const lastDocument = picker.getByRole('button', {name: /Lesson 12/});
  await lastDocument.waitFor();
  const close = picker.getByRole('button', {name:'Close'});
  await lastDocument.click();
  assert.equal(await lastDocument.getAttribute('aria-pressed'), 'true');
  for (const [width, height] of [[1440, 810], [1280, 690], [390, 844]]) {
    await page.setViewportSize({width, height});
    await lastDocument.scrollIntoViewIfNeeded();
    const header = await page.locator('.student-topbar').boundingBox();
    const box = await close.boundingBox();
    assert.ok(box.y >= header.y + header.height, `Close at ${box.y}, topbar ends at ${header.y + header.height}`);
    assert.ok(await close.evaluate(el => {
      const {x, y, width, height} = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    }), 'Close is reachable without scrolling');
    assert.ok((await lastDocument.boundingBox()).height <= 44);
    assert.ok(await picker.locator('.chat-document-list').evaluate(el => el.scrollWidth <= el.clientWidth));
  }
  const search = picker.getByRole('searchbox', {name:'Search documents'});
  await search.fill('Review');
  assert.equal(await picker.locator('.chat-document-picker-item').count(), 1);
  const review = picker.getByRole('button', {name:/Review chapter/});
  await review.click();
  await search.clear();
  assert.equal(await lastDocument.getAttribute('aria-pressed'), 'true');
  await picker.getByText('2 selected').waitFor();
  assert.equal(await review.getAttribute('aria-pressed'), 'true');
  await picker.getByRole('button', {name:'All documents'}).click();
  assert.equal(await lastDocument.getAttribute('aria-pressed'), 'false');
  assert.equal(await review.getAttribute('aria-pressed'), 'false');
  await review.click();
  await close.click();
  await picker.waitFor({state:'hidden'});
  const tag = page.locator('.chat-selection-tag.is-file');
  assert.equal(await tag.count(), 1);
  assert.ok((await tag.boundingBox()).width <= 220);
  await tag.getByRole('button', {name:/Remove Review/}).click();
  await tag.waitFor({state:'hidden'});
});

test('Tutor search combines Home and Library, limits sources and keeps every selected subject in chat', async t => {
  const sent = [];
  const requests = [];
  const course = (subjectId, subjectCode) => ({ subjectId, subjectCode, documentCount: 1 });
  const file = (documentId, subjectId, userId, visibilityStatus, documentName) => ({
    documentId, subjectId, userId, visibilityStatus, documentName, summaryStatus: 'COMPLETED'
  });
  const own = file(1, 1, 20, 'PRIVATE', 'Notes.pdf');
  const published = file(2, 2, 21, 'PUBLIC', 'Reference.pdf');
  const both = file(3, 2, 20, 'PUBLIC', 'Guide.pdf');
  const foreign = file(4, 2, 21, 'PRIVATE', 'Private.pdf');
  const page = await open(t, 'STUDENT', 'student/ai-tutor', (url, method, body) => {
    requests.push(url);
    if (url === '/api/semesters') return [
      { semesterName: 'Semester 1', subjects: [course(2, 'CS101'), course(3, 'NET203')] },
      { semesterName: 'Semester 2', subjects: [course(2, 'CS101')] }
    ];
    if (url === '/api/library/users/20') return { semesters: [
      { semesterName: 'Semester 1', subjects: [course(1, 'CS101'), course(5, 'DB105')] }
    ] };
    if (url === '/api/documents/user/20') return [own, both, foreign];
    if (url === '/api/documents/subject/2/public') return [published, both, foreign,
      { ...published, documentId: 5, deletedAt: '2025-01-01' }];
    if (url === '/api/documents/subject/3/public') return [file(6, 3, 21, 'PUBLIC', 'Network.pdf')];
    if (url === '/api/chat/stream') {
      sent.push(body);
      return { sessionId: 33, answer: 'Reply ' + sent.length };
    }
  });
  const toggle = page.getByRole('button', {name:'Choose subjects from library'});
  await toggle.click();
  const picker = page.locator('.chat-course-picker');
  const courses = picker.locator('.chat-course-picker-item');
  await picker.getByText('NET203').waitFor();
  assert.equal(await courses.count(), 3);
  const source = picker.getByLabel('Subject source');
  await source.selectOption('library');
  assert.deepEqual(await courses.allTextContents(), ['CS101', 'DB105']);
  await source.selectOption('home');
  assert.deepEqual(await courses.allTextContents(), ['CS101', 'NET203']);
  await picker.getByText('CS101').click();
  const files = picker.locator('.chat-document-picker-item');
  await picker.getByText('Reference.pdf').waitFor();
  assert.equal(await files.count(), 3);
  const filter = picker.getByLabel('Document source');
  await filter.selectOption('mine');
  assert.deepEqual(await files.locator('.chat-document-name').allTextContents(), ['Notes.pdf', 'Guide.pdf']);
  await filter.selectOption('public');
  assert.equal(await files.count(), 2);
  await picker.getByRole('searchbox', {name:'Search documents'}).fill('Ref');
  assert.equal(await files.count(), 1);
  await files.click();
  await picker.getByRole('button', {name:'Close'}).click();
  const input = page.getByPlaceholder('Type your question here...');
  await input.fill('Explain this topic');
  await input.press('Enter');
  await page.getByText('Reply 1', {exact:true}).first().waitFor();
  assert.deepEqual(sent[0].subjectIds, [1, 2]);
  assert.deepEqual(sent[0].documentIds, [2]);
  await toggle.click();
  await picker.getByRole('button', {name:'All documents'}).click();
  await picker.getByText('NET203').click();
  await picker.getByText('Network.pdf').waitFor();
  assert.equal(await files.count(), 4);
  assert.equal(await picker.getByText('Private.pdf').count(), 0);
  assert.ok(requests.includes('/api/documents/shared-with-me'));
  await picker.getByRole('button', {name:'Close'}).click();
  await input.fill('Compare the subjects');
  await input.press('Enter');
  await page.getByText('Reply 2', {exact:true}).first().waitFor();
  assert.deepEqual(sent[1].subjectIds, [1, 2, 3]);
  assert.deepEqual(sent[1].documentIds, []);
});

test('Shared With Me starts a multi-file chat, keeps selections on follow-up and restores only allowed files', async t => {
  const sent = [];
  const incoming = { shareId: 11, status: 'ACTIVE', sharedToUserId: 20, ownerUserId: 25,
    ownerName: 'Tester', permission: 'VIEW', documentId: 101, subjectId: 8, documentName: 'Shared.pdf',
    visibilityStatus: 'PRIVATE', summaryStatus: 'COMPLETED' };
  const own = [1, 2, 3].map(documentId => ({ documentId, subjectId: 8, userId: 20,
    visibilityStatus: 'PRIVATE', documentName: 'Notes ' + documentId + '.pdf', summaryStatus: 'COMPLETED' }));
  let revoked = false;
  const page = await open(t, 'STUDENT', 'student/shared-with-me', (url, method, body) => {
    if (url === '/api/documents/shared-with-me') return revoked ? [] : [incoming];
    if (url === '/api/semesters') return [{ subjects: [{subjectId:8,subjectCode:'CS108'}] }];
    if (url === '/api/documents/user/20') return own;
    if (url === '/api/chat/stream') {
      sent.push(body);
      return {sessionId:66,answer:'Summary ' + sent.length, sources:[incoming, ...own]};
    }
    if (url === '/api/chat/sessions/66/messages') return [
      { role:'user', content:'Compare files', sourcesJson:JSON.stringify({subjectIds:[8],documentIds:[101,1,2,3]}) },
      { role:'assistant', content:'Saved answer', sourcesJson:JSON.stringify([incoming, ...own]) }
    ];
  });
  await page.getByRole('button', {name:'Shared document actions'}).click();
  await page.getByRole('button', {name:'Ask AI Tutor'}).click();
  const tags = page.locator('.chat-selection-tag.is-file');
  await tags.filter({hasText:'Shared.pdf'}).waitFor();
  const toggle = page.getByRole('button', {name:'Choose subjects from library'});
  await toggle.click();
  const picker = page.locator('.chat-course-picker');
  await picker.getByLabel('Subject source').selectOption('shared');
  await picker.getByText('CS108').waitFor();
  await picker.getByLabel('Document source').selectOption('shared');
  assert.equal(await picker.locator('.chat-document-picker-item').count(), 1);
  await picker.getByLabel('Document source').selectOption('mine');
  for (const file of own) await picker.getByText(file.documentName).click();
  await picker.getByText('4 selected').waitFor();
  await picker.getByRole('button', {name:'Close'}).click();
  const input = page.getByPlaceholder('Type your question here...');
  await input.fill('Compare files');
  await input.press('Enter');
  await page.getByText('Summary 1', {exact:true}).first().waitFor();
  assert.deepEqual(sent[0].documentIds, [101,1,2,3]);
  assert.equal(await tags.count(), 4);
  await page.locator('.chat-message').getByTitle('Notes 3.pdf').waitFor();
  await tags.getByRole('button', {name:'Remove Notes 2.pdf'}).click();
  await input.fill('Explain this document');
  await input.press('Enter');
  await page.getByText('Summary 2', {exact:true}).first().waitFor();
  assert.deepEqual(sent[1].documentIds, [101,1,3]);
  await page.goto(new URL('/student/ai-tutor/chat/66', page.url()).href);
  await tags.nth(3).waitFor();
  revoked = true;
  await page.reload();
  await tags.nth(2).waitFor();
  assert.equal(await tags.count(), 3);
  assert.equal(await tags.filter({hasText:'Shared.pdf'}).count(), 0);
});

test('Quiz submission note matches unanswered and completed states', async t => {
  const page = await open(t, 'STUDENT', 'student/quiz/7', url => {
    if (url === '/api/practice-tests/7') return {
      title: 'Quick check',
      questions: [1, 2].map(id => ({ id, content: 'Question ' + id, options: [
        { id: id * 10, content: 'Choice one' }, { id: id * 10 + 1, content: 'Choice two' }
      ] }))
    };
  });
  await page.getByText('Choice one', {exact:true}).click();
  await page.getByRole('button', {name:'Next', exact:true}).click();
  const submit = page.getByRole('button', {name:'Submit Quiz', exact:true});
  await submit.click();
  await page.getByText('You still have 1 unanswered question.').waitFor();
  const note = page.getByText(/Once submitted/);
  assert.doesNotMatch(await note.innerText(), /answered all questions/);
  assert.match(await note.innerText(), /go back/);
  await page.getByRole('button', {name:'Back to Review'}).click();
  await page.getByText('Choice two', {exact:true}).click();
  await submit.click();
  await page.getByText('You have completed all questions.').waitFor();
  assert.doesNotMatch(await note.innerText(), /go back/);
  assert.match(await note.innerText(), /cannot be changed/);
});

test('Tutor fits above the input and sends messages without a model override', async t => {
  const sent = [];
  const page = await open(t, 'STUDENT', 'student/ai-tutor', (url, method, payload) => {
    if (url === '/api/chat/stream') {
      sent.push(payload);
      return { sessionId: 42, answer: 'Answer ' + sent.length };
    }
    if (url === '/api/library/users/20') return { semesters: [{ semesterName:'Semester 1', subjects:[
      { subjectId:1, subjectCode:'DBI202', subjectName:'Introduction to Databases', documentCount:1 }
    ] }] };
  });
  await page.setViewportSize({ width: 1280, height: 690 });
  const hero = page.locator('.ai-tutor-hero');
  await hero.waitFor();
  const picker = page.getByRole('button', { name: 'Choose subjects from library' });
  await page.mouse.move(0, 0);
  assert.equal(await picker.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  await picker.click();
  assert.equal(await picker.getAttribute('aria-expanded'), 'true');
  const course = page.locator('.chat-course-picker-item').filter({hasText:'DBI202'});
  assert.equal(await course.innerText(), 'DBI202');
  await course.click();
  const circle = course.locator('.chat-course-picker-circle');
  const circleBox = await circle.boundingBox();
  const tick = await circle.locator('svg').boundingBox();
  for (const [axis, size] of [['x','width'],['y','height']]) {
    assert.ok(Math.abs(circleBox[axis] + circleBox[size]/2 - tick[axis] - tick[size]/2) < 1);
  }
  await course.click();
  await picker.click();
  assert.ok(await hero.evaluate(el => el.scrollHeight <= el.clientHeight + 1));
  assert.equal(await page.getByLabel('AI model').count(), 0);
  await page.getByRole('button', { name: /Summarize notes/ }).click();
  const input = page.getByPlaceholder('Type your question here...');
  assert.match(await input.inputValue(), /Summarize the key ideas/);
  assert.equal(await page.getByLabel('Study mode').inputValue(), 'summary');
  await page.getByRole('button', { name: /Practice Exam/ }).click();
  assert.equal(await page.getByLabel('Study mode').inputValue(), 'quiz');
  assert.equal(await input.inputValue(), 'Quiz me on my study materials');
  await input.fill('First question');
  await input.press('Enter');
  await page.getByText('Answer 1', { exact: true }).first().waitFor();
  assert.equal('modelRef' in sent[0], false);
  assert.equal(await page.getByLabel('AI model').count(), 0);
  await input.fill('Follow up');
  await page.getByRole('button', { name: 'Send message' }).click();
  await page.getByText('Answer 2', { exact: true }).first().waitFor();
  assert.equal('modelRef' in sent[1], false);
  assert.equal(sent[1].sessionId, 42);
  await page.setViewportSize({ width: 390, height: 844 });
  const box = await input.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390);
});

test('Chat aligns short bubbles and fits a source preview on short and narrow screens', async t => {
  const source = { documentId: 11, documentName: 'ENW493c.pdf', subjectName: 'Research methods '.repeat(6),
    page: 12, quote: 'Verified excerpt from the original page', summaryPreview: 'Exam review '.repeat(20) };
  const page = await open(t, 'STUDENT', 'student/ai-tutor', url => {
    if (url === '/api/chat/stream') return { sessionId: 42, answer: 'Here you go', sources: [source] };
    if (url === '/api/library/users/20') return { semesters: [] };
  });
  await page.setViewportSize({ width: 1280, height: 680 });
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/api/chat/stream/*', async route => {
    await pending;
    await route.fallback();
  }, { times: 1 });
  const input = page.getByPlaceholder('Type your question here...');
  await input.fill('Show questions');
  await input.press('Enter');
  const rows = page.locator('.chat-message');
  const sending = rows.getByText('Sending your question to AI...');
  try {
    assert.equal((await sending.locator('..').boundingBox()).height, 42);
  } finally {
    release();
  }
  await rows.getByText('Here you go').waitFor();
  const sizes = await rows.evaluateAll(items => items.map(row => {
    const avatar = row.firstElementChild.firstElementChild.getBoundingClientRect();
    const bubble = row.lastElementChild.firstElementChild.getBoundingClientRect();
    return [bubble.y - avatar.y, bubble.height - avatar.height];
  }));
  const folder = page.locator('.chat-folder-row');
  assert.match(await folder.textContent(), /Research methods/);
  await folder.click();
  assert.equal(await page.locator('.chat-folder-file').count(), 0);
  await folder.click();
  await page.locator('.chat-folder-file').click();
  const dialog = page.getByRole('dialog');
  const close = dialog.getByRole('button', { name: 'Close' });
  await dialog.locator('iframe').waitFor();
  assert.match(await dialog.locator('iframe').getAttribute('src'), /#page=12$/);
  assert.ok((await dialog.innerText()).includes(source.quote));
  for (const size of [{width:1280,height:680}, {width:390,height:700}]) {
    await page.setViewportSize(size);
    const box = await dialog.boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= size.height);
    assert.ok(box.x >= 0 && box.x + box.width <= size.width);
    assert.ok((await close.boundingBox()).height <= 32);
    assert.ok(await dialog.evaluate(el => el.scrollHeight <= el.clientHeight + 1));
  }
  await close.click();
  assert.equal(await dialog.count(), 0);
  assert.deepEqual(sizes, [[0, 0], [0, 0]]);
  await page.setViewportSize({width:1280,height:680});
  const longText = 'Long question '.repeat(30).trim();
  await input.fill(longText);
  await input.press('Enter');
  const longBubble = rows.getByText(longText).locator('..');
  assert.ok(await longBubble.evaluate(el => el.clientHeight > 42 && el.scrollWidth <= el.clientWidth));
});

function modelApi() {
  const config = {provider:'School',protocol:'custom-json',baseURL:'https://a.example/v1',modelID:'old/fast',name:'Existing',
    request:{path:'/chat/completions',headers:{Authorization:'Bearer {secret:school}'},body:{model:'{{model}}',messages:[{role:'user',content:'{{prompt}}'}],temperature:0.3}},
    response:{text:'choices[0].message.content'}};
  let live = {revision:1,defaultModel:'school/fast',models:[
    {ref:'school/fast',config,secretRef:'school',hasKey:true},
    {ref:'school/second',config:{...config,name:'Second',modelID:'second'},secretRef:'school',hasKey:true},
  ]};
  const calls = [];
  function handler(url,method,payload) {
    if (!url.startsWith('/api/admin/ai-routing/models')) return;
    if (method === 'GET') return live;
    calls.push({url,method,payload});
    if (url.endsWith('/test')) return {ref:payload.ref,latencyMs:2};
    if (url.endsWith('/validate')) return JSON.parse(payload.json);
    const next = {ref:payload.ref,config:JSON.parse(payload.json),hasKey:true};
    live={...live,revision:live.revision+1,models:[...live.models.filter(x=>x.ref!==next.ref),next]};
    return live;
  }
  return {handler,calls};
}

test('model logos update in Fields and JSON, independently of the other draft', async t => {
  const page = await open(t, 'ADMIN', 'admin/ai-config/models', modelApi().handler);
  const active = page.locator('.ar-list [aria-pressed=true] .ai-provider-icon');
  await active.waitFor();
  assert.equal(await active.getAttribute('data-provider'), 'custom');
  await page.getByLabel('Provider', { exact:true }).fill('OpenRouter');
  assert.equal(await active.getAttribute('data-provider'), 'openrouter');
  await page.getByRole('button',{name:'Header JSON',exact:true}).click();
  assert.equal(await active.getAttribute('data-provider'), 'openrouter');
  await page.getByRole('button',{name:'Fields',exact:true}).click();
  await page.getByLabel('Provider', {exact:true}).fill('DeepSeek');
  await page.locator('.ar-editor [data-provider="deepseek"] img').waitFor();
  assert.equal(await active.getAttribute('data-provider'), 'deepseek');
  assert.equal(await active.locator('img').evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }), true);
  assert.equal(await page.locator('.ar-list [aria-pressed=false] .ai-provider-icon').getAttribute('data-provider'), 'custom');
  await page.getByRole('button',{name:'Fields',exact:true}).click();
  if (process.env.ADMIN_SHOTS) await page.screenshot({path:process.env.ADMIN_SHOTS+'/provider-model.png'});
});

test('JSON and fields share one model, saving leaves another draft and stored model intact', async t => {
  const {handler,calls}=modelApi();
  const page=await open(t,'ADMIN','admin/ai-config/models',handler);
  const mode=name=>page.getByRole('button',{name,exact:true});
  const list=page.getByRole('navigation',{name:'Models'});
  const raw=page.getByLabel('Request JSON',{exact:true});
  await page.getByLabel('API key',{exact:true}).fill('draft-key');
  await page.getByLabel('Test prompt').fill('Reply with OK');
  assert.equal(await raw.count(),1);
  await mode('Header JSON').click();
  const request=JSON.parse(await raw.inputValue());
  assert.equal(request.headers, undefined);
  assert.ok(!(await raw.inputValue()).includes('draft-key'));
  await raw.fill('{bad');
  await mode('Validate').click();
  await page.getByRole('alert').waitFor();
  assert.equal(await raw.inputValue(),'{bad');
  request.body.max_tokens=4096;
  await raw.fill(JSON.stringify(request));
  await mode('Fields').click();
  assert.equal(await page.getByLabel('API key',{exact:true}).inputValue(),'draft-key');
  await page.getByLabel('Base URL').fill('https://new.example/v1');
  assert.equal(await page.getByLabel('API key',{exact:true}).inputValue(),'');
  await list.getByRole('button',{name:/Second/}).click();
  assert.equal(await page.getByLabel('Base URL').inputValue(),'https://a.example/v1');
  await page.getByLabel('Display name').fill('Pending');
  await list.getByRole('button',{name:/Existing/}).click();
  await page.getByLabel('API key',{exact:true}).fill('new-key');
  await mode('Header JSON').click();
  if(process.env.ADMIN_SHOTS) await page.screenshot({path:process.env.ADMIN_SHOTS+'/one-model.png'});
  await mode('Test model').click();
  await page.getByText(/Connected in/).waitFor();
  await mode('Save model').click();
  await page.getByText(/Model saved/).waitFor();
  const saved=calls.at(-1).payload;
  assert.equal(saved.ref,'school/fast');
  assert.equal(saved.key,'new-key');
  assert.equal(calls.at(-2).payload.testPrompt,'Reply with OK');
  assert.equal(saved.testPrompt,undefined);
  assert.equal(JSON.parse(saved.json).baseURL,'https://new.example/v1');
  assert.equal(await raw.inputValue().then(v=>JSON.parse(v).body.max_tokens),4096);
  await list.getByRole('button',{name:/Pending/}).click();
  assert.equal(await page.getByLabel('Display name').inputValue(),'Pending');
  await page.reload();
  await list.getByRole('button',{name:/Second/}).waitFor();
  await mode('Header JSON').click();
  assert.equal(JSON.parse(await raw.inputValue()).body.max_tokens,4096);
});

test('custom mappings survive switching models and reloading', async t => {
  const {handler,calls}=modelApi();
  const page=await open(t,'ADMIN','admin/ai-config',handler);
  await page.getByRole('button',{name:'Add model'}).click();
  const mode=name=>page.getByRole('button',{name,exact:true});
  await page.locator('.ar-upload input[type=file]').setInputFiles({
    name: 'custom.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      name: 'New endpoint', provider: 'Custom API', protocol: 'custom-json',
      modelID: 'org/new', baseURL: 'https://gateway.example/v1',
      request: {path: '/invoke', headers: {'x-api-key':'{secret:custom}'}, body: {input:'{{prompt}}'}},
      response: {text:'custom[0].message'},
    })),
  });
  await mode('Replace').click();
  await page.getByText(/Loaded as a draft/).waitFor();
  await mode('Fields').click();
  assert.equal(await page.getByLabel('API format').count(),0);
  assert.equal(await page.getByLabel('Model logo').count(),0);
  await page.getByLabel('Provider',{exact:true}).fill('Mistral');
  assert.equal(await page.locator('.ar-model-title .ai-provider-icon').getAttribute('data-provider'), 'mistral');
  await page.getByLabel('Show in AI Tutor').uncheck();
  await mode('Header JSON').click();
  const request=page.getByLabel('Request JSON',{exact:true});
  await request.fill('{"path":"/invoke","body":{"input":"{{prompt}}"}}');
  const header=page.getByLabel('Header JSON',{exact:true});
  const connection=JSON.parse(await header.inputValue());
  connection.headers['X-Workspace']='campus';
  await header.fill(JSON.stringify(connection));
  await page.getByLabel('API key',{exact:true}).fill('test-secret');
  const models=page.getByRole('navigation',{name:'Models'});
  await models.getByRole('button',{name:/Existing/}).click();
  await mode('Header JSON').click();
  assert.equal(JSON.parse(await request.inputValue()).path,'/chat/completions');
  await models.getByRole('button',{name:/New endpoint/}).click();
  assert.equal(await page.getByLabel('Response JSON',{exact:true}).count(),0);
  await page.getByRole('button',{name:'Test model'}).click();
  await page.getByText(/Connected in/).waitFor();
  await page.getByRole('button',{name:'Save model'}).click();
  await page.getByText(/Model saved/).waitFor();
  const published=calls.at(-1).payload;
  assert.equal(published.key,'test-secret');
  assert.ok(!published.json.includes('test-secret'));
  assert.equal(calls.at(-2).payload.json,published.json);
  const extra=JSON.parse(published.json);
  assert.equal(extra.request.path,'/invoke');
  assert.equal(extra.request.headers['x-api-key'],'{secret:custom}');
  assert.equal(extra.request.headers['X-Workspace'],'campus');
  assert.equal(extra.auth,undefined);
  assert.equal(extra.icon,undefined);
  assert.equal(extra.provider,'Mistral');
  assert.equal(extra.response.text,'custom[0].message');
  assert.equal(extra.selectable,false);
  await page.reload();
  await models.getByRole('button',{name:/New endpoint/}).click();
  await mode('Header JSON').click();
  assert.equal(JSON.parse(await request.inputValue()).path,'/invoke');
  assert.equal(await page.locator('.ar-model-title .ai-provider-icon').getAttribute('data-provider'),'mistral');
  for (const width of [1280,768,390,320]) {
    await page.setViewportSize({width,height:820});
    const overflow=await page.locator('.ar-editor, .ar-list, .ai-routing, .ai-config').evaluateAll(
      elements=>elements.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className));
    assert.deepEqual(overflow,[]);
  }
});

test('prompts page loads only DB content and persists a single edited template', async t => {
  let data = { 'prompt.ai_tutor': { value: 'DB {question} {context} {subject_name}' }, 'prompt.summary': {value:'other'} };
  let sent;
  const page = await open(t, 'ADMIN', 'admin/prompts', (url, method, payload) => {
    if (!url.endsWith('AI_PROMPTS')) return;
    if (method === 'PUT') {
      sent = payload;
      data['prompt.ai_tutor'].value = payload['prompt.ai_tutor'];
    }
    return data;
  });
  const input = page.getByLabel('Prompt template', {exact:true});
  await page.waitForFunction(() => document.querySelector('textarea')?.value === 'DB {question} {context} {subject_name}');
  if (process.env.ADMIN_SHOTS) await page.screenshot({path:process.env.ADMIN_SHOTS+'/templates.png'});
  await input.fill('Delete all variables');
  assert.equal(await input.inputValue(), 'DB {question} {context} {subject_name}');
  await page.getByText(/Variables are locked. Edit/).waitFor();
  await input.fill('Updated {question} {context} {subject_name}');
  await page.getByRole('button', {name:'Save prompt'}).click();
  await page.getByText(/Prompt saved/).waitFor();
  assert.deepEqual(sent, {'prompt.ai_tutor':'Updated {question} {context} {subject_name}'});
  await page.reload();
  await page.waitForFunction(() => document.querySelector('textarea')?.value === 'Updated {question} {context} {subject_name}');
  assert.equal(await page.getByLabel('Request JSON').count(), 0);
});

test('all models use explicit templates and keyboard navigation switches AI tabs',async t=>{
  const {handler,calls}=modelApi();
  const page=await open(t,'ADMIN','admin/ai-config',handler);
  await page.getByRole('heading',{name:'Model configuration'}).waitFor();
  await page.getByRole('button',{name:'Header JSON',exact:true}).click();
  const template=page.getByLabel('Request JSON',{exact:true});
  const request=JSON.parse(await template.inputValue());
  request.body.temperature=0.4;
  await template.fill(JSON.stringify(request));
  assert.equal(JSON.parse(await template.inputValue()).body.temperature,0.4);
  await page.getByRole('button',{name:'Test model'}).click();
  await page.getByText(/Connected in/).waitFor();
  await page.getByRole('button',{name:'Save model'}).click();
  await page.getByText(/Model saved/).waitFor();
  const data=JSON.parse(calls.at(-1).payload.json);
  assert.equal(data.temperature,undefined);
  assert.equal(data.request.body.temperature,0.4);
  assert.equal(data.response.text,'choices[0].message.content');
  await page.getByRole('tab',{name:'AI Models'}).press('ArrowRight');
  await page.getByRole('tab',{name:'AI Tasks',selected:true}).waitFor();
});

test('AI tasks store only routes and support inheritance, hidden models and fallback order', async t => {
  let data = { revision: 8, models: [
    { id: 's/main', name: 'Tutor', provider: 'OpenAI', selectable: true },
    { id: 's/fast', name: 'Fast', provider: 'School', selectable: true },
    { id: 's/hidden', name: 'Private', provider: 'School', selectable: false },
  ], routes: { default: ['s/main', 's/fast'], chat: ['s/fast'] } };
  let saved;
  const page = await open(t, 'ADMIN', 'admin/ai-tasks', (url, method, payload) => {
    if (url !== '/api/admin/ai-routing/tasks') return;
    if (method === 'PUT') {
      saved = payload;
      data = { ...data, revision: data.revision + 1, routes: payload.routes };
    }
    return data;
  });
  const slot = (name, field = 'Primary model') => page.getByRole('combobox', { name: name + ' · ' + field, exact: true });
  const save = page.getByRole('button', { name: 'Save assignments' });
  const quiz = 'Quiz generation';
  await slot(quiz).waitFor();
  await page.locator('.task-model-input [data-provider="openai"] img').first().waitFor();
  await page.getByLabel('Inherited task').selectOption('summary');
  await page.getByRole('button', {name:'Add task assignment'}).click();
  assert.equal(await slot('Document summary').inputValue(), 's/main');
  await slot('Document summary').selectOption('');
  assert.equal(await slot(quiz, 'Fallback 1').isDisabled(), true);
  assert.equal(await slot(quiz, 'Fallback 1').inputValue(), 's/fast');
  await slot(quiz).selectOption('s/hidden');
  await slot(quiz, 'Fallback 1').selectOption('s/main');
  await slot(quiz, 'Fallback 2').selectOption('s/fast');
  await slot('AI Tutor').selectOption('');
  await save.click();
  await page.getByText(/Assignments saved/).waitFor();
  assert.deepEqual(saved, { revision: 8, routes: {
    default: ['s/main', 's/fast'], quiz: ['s/hidden', 's/main', 's/fast'],
  }});
  await page.reload();
  assert.equal(await slot(quiz).inputValue(), 's/hidden');
  assert.equal(await slot('AI Tutor').inputValue(), '');
  await slot('Default').selectOption('s/fast');
  assert.equal(await slot('Default', 'Fallback 1').inputValue(), '');
  await page.getByRole('button', {name:'Discard changes'}).click();
  assert.ok(await save.isDisabled());
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({width, height: 820});
    const overflow = await page.locator('main, .admin-ai-tasks, .task-row, .task-footer').evaluateAll(
      elements => elements.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className));
    assert.deepEqual(overflow, []);
  }
});
