import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const user = { id: 1, name: 'Nguyen Minh Anh', email: 'minhanh@example.test', role: 'User', type: 'initials', initials: 'MA', plan: 'Plus', folders: 8, tests: 27 };
const stats = { totalUsers: 1245, newUsersThisMonth: 64, totalDocuments: 508, approvedDocuments: 331, pendingDocuments: 35, totalSizeMb: 785.4, totalPracticeTests: 104, pendingReviews: 12, totalRevenue: 18700000, plusRevenue: 11200000, proRevenue: 7500000, activeSubscriptions: 130, pendingInvoices: 7 };
const major = { id: 1, name: 'Software Engineering', description: 'Programming, databases and software architecture', semesters: 8, subjects: 52, docs: 128, createdAt: '2026-02-04' };
const chat = { id: 1, userName: user.name, userEmail: user.email, title: 'Database revision', messages: [{ id: 1, role: 'user', content: 'How do joins work?' }] };
const responses = {
  dashboard: {
    stats, planDistribution: [{ plan: 'Basic', total: 846 }, { plan: 'Plus', total: 299 }, { plan: 'Pro', total: 100 }],
    recentDocuments: ['Database exercises', 'SQL revision', 'Lecture notes'].map(title => ({ title, user: user.name, time: '1h ago', status: 'Approved' })),
    recentConversations: [{ ...user, text: chat.title, active: true, time: '5m ago' }],
    uploadActivity: Array.from({ length: 30 }, (_, i) => ({ date: '2026-09-' + String(i + 1).padStart(2, '0'), totalBytes: 7340032, uploads: 5 + (i * 7) % 11 })),
  },
  users: [user], majors: [major],
  'documents/trash': [{ documentId: 42, title: 'Archived study notes', documentType: 'pdf', remainingDays: 12 }],
  'library/semesters': [{ id: 1, name: 'Semester 1', courses: 12, docs: 507, storage: '1234.5 MB', createdAt: '2026-02-01' }],
  'practice-tests': [{ id: 1, name: 'Introduction to relational databases', subject: 'Software Engineering', creator: user, docs: 2, questions: 20, attempts: 45, avg: 81, status: 'Published', createdType: 'AI Generated' }],
  'document-management': [{ id: 1, title: 'Lecture notes and exercises', type: 'PDF', course: 'Introduction to Database Systems', semester: 'Semester 2', uploader: user, size: '1.2 MB', sizeMb: 1.2, status: 'Pending', uploadedAt: '2026-02-04' }],
  payments: { stats, members: [{ ...user, status: 'Active', billing: 'Monthly', amount: 120000, paymentDate: '2026-02-04' }] },
  plans: [{ plan: 'PLUS', planId: 2, durationMonth: 1, maxQuiz: 50, versionId: 1, versionNo: 1, isActive: true, price: 120000, maxStorage: 1024, subscriberCount: 10 }],
  'plans/subscriptions': [{ ...user, status: 'Active' }],
  'storage-settings': {provider:'supabase', convertedProvider:'r2', supabaseConfigured:true, r2Configured:true},
  conversations: [chat], 'conversations/1': chat,
};
test('Dark mode switch fits all three headers and remembers keyboard and pointer changes', async t => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  t.after(() => page.close());
  page.setDefaultTimeout(10000);
  const base = server.resolvedUrls.local[0];
  const student = { role: 'STUDENT', userId: 5, majorId: 1, fullName: 'Local Student', streakDays: 365 };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!url.href.startsWith(base)) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (url.pathname === '/api/users/5') return route.fulfill({ json: student });
    if (url.pathname.startsWith('/api/curricula/')) return route.fulfill({ json: { intakes: [], selected: null } });
    return route.fulfill({ json: responses[url.pathname.slice('/api/admin/'.length)] ?? [] });
  });
  const toggle = page.getByRole('switch', { name: 'Dark mode' });
  const checkTheme = async dark => {
    await toggle.waitFor();
    assert.equal(await toggle.isChecked(), dark);
    assert.equal(await page.locator('html').getAttribute('data-theme'), dark ? 'dark' : 'light');
  };
  for (const [path, role] of [['features', null], ['student/profile', 'STUDENT'], ['admin/dashboard', 'ADMIN']]) {
    if (role) {
      await page.evaluate(user => {
        localStorage.setItem('user', JSON.stringify(user));
        localStorage.setItem('token', 'local-test');
      }, { ...student, role });
    }
    await page.goto(base + path);
    await checkTheme(true);
    assert.equal(new URL(page.url()).pathname, '/' + path);
    const sky = page.locator('canvas.theme-stars');
    assert.equal(await sky.count(), 1);
    await toggle.press('Space');
    await checkTheme(false);
    assert.equal(await sky.count(), 1);
    const glint = page.locator('.day-glint').first();
    await glint.waitFor({ state: 'attached' });
    assert.equal(await glint.evaluate(el => getComputedStyle(el).animationName), 'none');
    assert.equal(await page.locator('canvas.eclipse-transition').count(), 0);
    await page.reload();
    await checkTheme(false);
    for (const width of [1280, 768, 501, 390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const { x, width: size } = await toggle.boundingBox();
      assert.ok(x >= 0 && x + size <= width, `${path} at ${width}px: switch spans ${x} to ${x+size}`);
      const overflow = await toggle.evaluate(button => {
        const header = button.closest('nav, header');
        return header.scrollWidth - header.clientWidth;
      });
      assert.ok(overflow <= 1, `${path} at ${width}px: header overflows by ${overflow}px`);
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await toggle.click();
    await checkTheme(true);
    const overlay = page.locator('body > canvas.eclipse-transition');
    await overlay.waitFor();
    assert.deepEqual(await overlay.boundingBox(), { x: 0, y: 0, width: 320, height: 800 });
    assert.equal(await overlay.evaluate(el => getComputedStyle(el).pointerEvents), 'none');
    await overlay.waitFor({ state: 'detached' });
    assert.equal(await page.getByText('Something went wrong', { exact: true }).count(), 0);
    if (role === 'STUDENT') await page.getByRole('button', { name: 'Edit profile' }).waitFor();
    assert.deepEqual(await sky.boundingBox(), { x: 0, y: 0, width: 320, height: 800 });
    assert.equal(await sky.evaluate(el => getComputedStyle(el).pointerEvents), 'none');
    assert.ok(await sky.evaluate(el => el.getContext('2d').getImageData(0, 0, el.width, el.height)
      .data.some((v, i) => i % 4 === 3 && v > 100)));
    if (process.env.ECLIPSE_SHOTS && role) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.screenshot({ path: process.env.ECLIPSE_SHOTS + '/' + role + '-dark.png', animations: 'disabled' });
    }
    await toggle.click();
    await overlay.waitFor();
    await overlay.waitFor({ state: 'detached' });
    await glint.waitFor({ state: 'attached' });
    assert.equal(await sky.count(), 1);
    if (process.env.ECLIPSE_SHOTS && role) {
      await page.screenshot({ path: process.env.ECLIPSE_SHOTS + '/' + role + '-light.png', animations: 'disabled' });
    }
    await toggle.click();
    await overlay.waitFor();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await overlay.waitFor({ state: 'detached' });
  }
});

test('Landing stars travel once per toggle, inward for day and outward for night', async t => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  t.after(() => page.close());
  page.setDefaultTimeout(8000);
  const base = server.resolvedUrls.local[0];
  await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  await page.goto(base + 'features');
  const toggle = page.getByRole('switch', { name: 'Dark mode' });
  const overlay = page.locator('canvas.eclipse-transition');
  await toggle.waitFor();
  assert.equal(await overlay.count(), 0);
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
  const litCorners = () => overlay.evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    const w = Math.floor(canvas.width / 5), h = Math.floor(canvas.height / 5);
    return [0, canvas.width - w].flatMap(x => [0, canvas.height - h].map(y =>
      ctx.getImageData(x, y, w, h).data.some((v, i) => i % 4 === 3 && v > 20)));
  });
  for (const theme of ['light', 'dark']) {
    await toggle.click();
    await overlay.waitFor();
    assert.equal(await overlay.count(), 1);
    await page.clock.fastForward(90);
    const startCorners = await litCorners();
    await page.clock.fastForward(510);
    if (process.env.ECLIPSE_SHOTS) {
      await page.screenshot({ path: process.env.ECLIPSE_SHOTS + '/' + theme + '.png' });
    }
    await page.clock.fastForward(420);
    if (process.env.ECLIPSE_SHOTS) {
      await page.screenshot({ path: process.env.ECLIPSE_SHOTS + '/' + theme + '-sky.png' });
    }
    await page.clock.fastForward(430);
    const endCorners = await litCorners();
    const [spread, gathered] = theme === 'light' ? [startCorners, endCorners] : [endCorners, startCorners];
    assert.ok(spread.every(Boolean), 'stars reach all four corners');
    assert.ok(!gathered[1] && !gathered[3], 'stars stay near the switch at the other end');
    if (theme === 'light') {
      await page.clock.fastForward(700);
      assert.equal(await overlay.count(), 0);
      const glint = page.locator('.day-glint').first();
      await glint.waitFor();
      assert.equal(await glint.evaluate(el => getComputedStyle(el).animationName), 'daylight-glint');
      if (process.env.ECLIPSE_SHOTS) {
        await page.screenshot({ path: process.env.ECLIPSE_SHOTS + '/day-stars.png' });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.screenshot({ path: process.env.ECLIPSE_SHOTS + '/day-mobile.png', animations: 'disabled' });
        await page.setViewportSize({ width: 1280, height: 720 });
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.fastForward(100);
  assert.deepEqual(await overlay.boundingBox(), { x: 0, y: 0, width: 390, height: 844 });
  await page.clock.fastForward(1000);
  assert.equal(await overlay.count(), 0);
  assert.equal(await page.locator('.day-glint').count(), 0);
  const sky = page.locator('canvas.theme-stars');
  await sky.waitFor();
  assert.deepEqual(await sky.boundingBox(), { x: 0, y: 0, width: 390, height: 844 });
  assert.ok(await sky.evaluate(canvas => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    return pixels.some((value, index) => index % 4 === 3 && value > 100);
  }));
  if (process.env.ECLIPSE_SHOTS) {
    await page.screenshot({ path: process.env.ECLIPSE_SHOTS + '/stars-mobile.png', animations: 'disabled' });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.clock.resume();
  await page.waitForFunction(() => document.querySelector('.theme-stars').width === 1280);
  if (process.env.ECLIPSE_SHOTS) {
    await page.screenshot({ path: process.env.ECLIPSE_SHOTS + '/stars-desktop.png', animations: 'disabled' });
  }
  await page.locator('.feature-spotlight').first().scrollIntoViewIfNeeded();
  assert.deepEqual(await sky.boundingBox(), { x: 0, y: 0, width: 1280, height: 800 });
  await toggle.dblclick();
  assert.equal(await overlay.count(), 1);
  assert.equal(await toggle.isChecked(), true);
  await page.getByRole('link', { name: 'Guide', exact: true }).first().click();
  await page.waitForURL('**/guide');
  await overlay.waitFor({ state: 'detached' });
  await sky.waitFor({ state: 'detached' });
});

test('Student selects semester at registration and only intake on profile', async t => {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(10000);
  const base = server.resolvedUrls.local[0];
  const data = {
    intakes:[{id:2,cohort:'K20',season:'Spring',entryYear:2026,majorName:'SE'}],
    terms:[{id:3,intakeId:2,name:'Semester 1'},{id:4,intakeId:2,name:'Semester 2'},
      {id:5,intakeId:2,name:'Other'},{id:6,intakeId:7,name:'Semester 3'}],
    selected:2,currentSemesterId:3
  };
  const student = {role:'STUDENT',userId:5,majorId:1,majorName:'SE',fullName:'Local Student'};
  const fixtures = {'registration/intakes':data,'curricula/1':data,'users/5':student,'majors':[student]};
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!url.href.startsWith(base)) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    return route.fulfill({json:fixtures[url.pathname.slice(5)] ?? []});
  });
  await page.goto(base+'register');
  await page.getByLabel('Major and entry intake').selectOption('2');
  const current = page.getByLabel('Current semester');
  assert.deepEqual(await current.locator('option').allTextContents(),['All semesters','Semester 1','Semester 2']);
  await current.selectOption('4');
  await page.getByPlaceholder('Enter your full name').fill('Local Student');
  await page.getByPlaceholder('name@example.com').fill('test@example.com');
  await page.getByPlaceholder('Min. 8 characters').fill('Sample1234!');
  await page.locator('input[type=checkbox]').check();
  const register = page.waitForRequest('**/api/auth/register');
  await page.locator('form button[type=submit]').click();
  const payload = (await register).postDataJSON();
  assert.equal(payload.currentSemesterId,4);
  assert.equal(payload.intakeId,2);
  await page.addInitScript(user => {
    localStorage.setItem('user',JSON.stringify(user));
    localStorage.setItem('token','local-test');
  },student);
  await page.goto(base+'student/profile');
  const intake = page.getByLabel('Entry intake');
  assert.equal(await intake.inputValue(),'2');
  assert.equal(await current.count(),0);
  const save = page.waitForRequest('**/api/curricula/me');
  await intake.selectOption('');
  assert.deepEqual((await save).postDataJSON(),{intakeId:null,currentSemesterId:null});
  const triggers = page.getByRole('button',{name:'Account for Local Student'});
  assert.equal(await triggers.count(),2);
  for (const trigger of await triggers.all()) {
    await trigger.click();
    const menu = page.getByRole('navigation',{name:'Account'});
    await menu.getByRole('link',{name:'Profile'}).waitFor();
    await menu.getByRole('link',{name:'Settings'}).waitFor();
    await menu.getByRole('button',{name:'Logout'}).waitFor();
    await page.keyboard.press('Escape');
    await menu.waitFor({state:'hidden'});
  }
});

test('Student overview is read-only until Actions and the major has contrast in both themes', async t => {
  const page = await openAdmin(t,'majors');
  const data = {
    versions:[{id:7,title:'Core',status:'PUBLISHED'}],
    intakes:[{id:2,cohort:'K20',season:'Fall',entryYear:2025,curriculumId:7,title:'Core'}],
    students:[{id:8,name:'Alex',email:'alex@example.org',intakeId:2,currentSemesterId:3}],
    adjustments:[],template:[],items:[],terms:[{id:3,name:'Semester 1'}],courses:[]
  };
  await page.route('**/api/admin/curricula/1', route => route.fulfill({json:data}));
  const writes = [];
  await page.route('**/api/admin/curricula/students/8',route => {
    writes.push(route.request().postDataJSON());
    return route.fulfill({status:204});
  });
  await page.getByText('Intakes & curricula',{exact:false}).first().click();
  await page.getByRole('link',{name:'Students',exact:true}).click();
  await page.locator('.cu-student').getByText('Semester 1').waitFor();
  assert.equal(await page.getByLabel('Assigned intake').count(),0);
  for (const dark of [true,false]) {
    const contrast = await page.locator('.cu-title select').evaluate((el,dark) => {
      document.documentElement.classList.toggle('dark',dark);
      const luminance = color => color.match(/\d+/g).slice(0,3).reduce((sum,n,i) => {
        const v = n/255;
        return sum + [0.2126,0.7152,0.0722][i]*(v<=0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4);
      },0);
      const style = getComputedStyle(el);
      const a = luminance(style.color), b = luminance(style.backgroundColor);
      return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
    },dark);
    assert.ok(contrast>=4.5,'Contrast '+contrast);
  }
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Actions for Alex'}).click();
  await page.getByLabel('Assigned intake').selectOption('');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.deepEqual(writes,[]);
  await page.getByRole('button',{name:'Actions for Alex'}).click();
  assert.equal(await page.getByLabel('Assigned intake').inputValue(),'2');
  assert.ok(await page.locator('.curricula').evaluate(el => el.scrollWidth<=el.clientWidth+1));
});

test('Curricula CRUD lists versions, edits published versions and submits all four intake fields', async t => {
  const page = await openAdmin(t,'majors');
  const versions = [7,8].map(id => ({id,title:id===7?'Core':'LongTitle'.repeat(13),status:'PUBLISHED'}));
  const data = {
    versions, intakes:versions.map(v => ({id:v.id,cohort:'K20',season:'Fall',entryYear:2025,curriculumId:v.id,title:v.title})),
    students:[],adjustments:[],template:[],items:[{version:7,subjectId:6,semesterId:3}],
    terms:[{id:3,name:'Semester 0'}],courses:[{id:6,name:'Java',code:'CS1'}]
  };
  await page.route('**/api/admin/curricula/1', route => route.fulfill({json:data}));
  await page.getByText('Intakes & curricula',{exact:false}).first().click();
  await page.getByRole('link',{name:'Versions',exact:true}).click();
  await page.getByText('Add Version',{exact:false}).waitFor();
  assert.equal(await page.locator('.cu-versions tbody tr').count(),2);
  await page.getByText('Edit version',{exact:true}).first().click();
  await page.getByLabel('Version name').fill('Edited');
  assert.equal(await page.locator('.cu-row select').count(),0);
  await page.getByRole('link',{name:'Intakes',exact:true}).click();
  const edit = page.locator('.cu-row-actions').getByText('Edit',{exact:true});
  assert.equal((await edit.first().boundingBox()).x,(await edit.last().boundingBox()).x);
  await edit.first().click();
  const fields = page.locator('.cu-intake-form input, .cu-intake-form select');
  assert.deepEqual(await fields.evaluateAll(nodes=>nodes.map(n=>n.value)),['K20','2025','Fall','7']);
  await page.getByLabel('Cohort').fill('K21');
  await page.getByLabel('Entry year').fill('2026');
  await page.getByLabel('Entry term').selectOption('Spring');
  await page.getByLabel('Published version').selectOption('8');
  const request = page.waitForRequest('**/api/admin/curricula/1/intakes/7');
  await page.locator('.cu-intake-form button').click();
  assert.deepEqual((await request).postDataJSON(),{cohort:'K21',entryYear:2026,season:'Spring',curriculumId:8});
});

test('Major intake inherits a curriculum and Excel review stages courses', async t => {
  const page = await openAdmin(t, 'majors');
  page.setDefaultTimeout(20000);
  const data = {
    versions:[{id:7,title:'Core',status:'PUBLISHED'}],
    intakes:[{id:2,cohort:'K20',season:'Fall',entryYear:2025,curriculumId:7,title:'Core'}],
    students:[],adjustments:[],template:[],items:[],
    terms:[{id:3,name:'Semester 1'}],courses:[{id:6,name:'Java',code:'CS1'}]
  };
  await page.route('**/api/admin/curricula/1', route => route.fulfill({json:data}));
  await page.getByText('Intakes & curricula',{exact:false}).first().click();
  await page.getByLabel('Entry year').fill('2026');
  await page.getByLabel('Cohort').fill('K21');
  await page.getByText(/Using the curriculum from K20/).waitFor();
  await page.getByText('View curriculum',{exact:false}).click();
  await page.getByText('Make a copy',{exact:true}).click();
  await page.route('**/api/admin/library/semesters',route => {
    const term = {id:4,name:route.request().postDataJSON().name};
    data.terms.push(term);
    return route.fulfill({json:term});
  });
  await page.getByRole('button',{name:'Add semester'}).click();
  await page.getByRole('heading',{name:'Semester 2 · 0'}).waitFor();
  await page.waitForFunction(() => document.activeElement.id==='cu-code-4');
  assert.equal(new URL(page.url()).searchParams.get('curricula'),'versions');
  const semester = page.locator('.cu-semester').first();
  assert.equal(await page.locator('.cu-semester input[type=checkbox]').count(),0);
  assert.equal(await semester.locator('.cu-entry').count(),2);
  await semester.getByText('Add row').click();
  assert.equal(await semester.locator('.cu-entry').count(),3);
  await semester.getByLabel('Course code 1').fill('CS1');
  assert.equal(await semester.getByLabel('Course name 1').inputValue(),'Java');
  await semester.getByRole('button',{name:'Add course'}).first().click();
  await semester.getByLabel('Course code 2').fill('ART1');
  await semester.getByLabel('Course name 2').fill('Drawing');
  await page.getByRole('link',{name:'Intakes',exact:true}).click();
  await page.goBack();
  assert.equal(await semester.getByLabel('Course name 2').inputValue(),'Drawing');
  await semester.getByRole('button',{name:'Add course'}).nth(1).click();
  await semester.locator('h3 button').click();
  assert.equal(await semester.locator('.cu-content').isVisible(),false);
  await semester.locator('h3 button').click();
  for (const width of [390,1280]) {
    await page.setViewportSize({width,height:850});
    assert.ok(await page.locator('.curricula').evaluate(el => el.scrollWidth<=el.clientWidth+1));
    assert.ok(await semester.locator('.cu-entry').first().evaluate(el => el.scrollWidth<=el.clientWidth+1));
    assert.ok(await page.getByLabel('Version name').isEditable());
  }
  await semester.getByText('Remove',{exact:true}).last().click();
  const {default:Excel} = await import('exceljs');
  const book = new Excel.Workbook();
  await page.getByRole('button',{name:'Download template'}).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Template cohort').fill('K21');
  await dialog.getByLabel('Template entry year').fill('2026');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button',{name:'Download template'}).click(),
  ]);
  await book.xlsx.readFile(await download.path());
  const sheet = book.getWorksheet('Courses');
  sheet.getRow(2).values = ['CS1','Java',1];
  sheet.getRow(3).values = ['NEW','Chess',0];
  await page.locator('.curricula input[type=file]').setInputFiles({
    name:download.suggestedFilename(),mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer:await book.xlsx.writeBuffer()
  });
  await page.getByText('Apply to list').click();
  await page.getByRole('heading',{name:'Other · 1'}).waitFor();
  assert.equal(await page.locator('.cu-row select').count(),0);
  assert.equal(await page.locator('.cu-row').getByText('Move',{exact:true}).count(),2);
});

test('Dashboard period, separate AI Chat and PayOS gateway', async t => {
  const page = await openAdmin(t, 'dashboard');
  await page.getByLabel('Upload period').selectOption('7');
  assert.equal(await page.locator('.activity-chart-svg circle').count(), 7);
  assert.equal(await page.getByText(chat.title).count(), 0);
  await page.getByRole('link',{name:'AI Config',exact:true}).click();
  await page.getByRole('heading',{name:'AI Config'}).waitFor();
  assert.equal(await page.getByRole('tab').count(), 4);
  await page.getByRole('tab',{name:'AI Chat'}).click();
  await page.getByRole('heading',{name:chat.title}).waitFor();
  await page.getByRole('tab',{name:'AI Prompts'}).click();
  assert.equal(await page.locator('.template-mark svg').count(), 7);
  await page.setViewportSize({width:390,height:844});
  await page.locator('.template-mark svg').first().waitFor();
  await page.setViewportSize({width:1440,height:900});
  await page.getByRole('link',{name:'Payment',exact:true}).click();
  await page.getByRole('button',{name:'PayOS Gateway'}).click();
  await page.getByRole('heading',{name:/PayOS Payment Gateway/}).waitFor();
});

test('Plan Management renders seeded flags and editable feature lists', async t => {
  const original = responses.plans;
  t.after(() => { responses.plans = original; });
  responses.plans = [
    { ...original[0], plan: 'BASIC', planId: 1, isStarter: true, price: 0,
      featuresJson: '{"ai_tutor":true,"ocr":false,"priority_support":false}' },
    { ...original[0], plan: 'PRO', planId: 2, featuresJson: '[{"label":"Extra storage","included":true}]' },
  ];
  const page = await openAdmin(t, 'plans');
  const feature = label => page.locator('input.as-form-input').filter({visible:true})
    .evaluateAll((inputs, name) => inputs.find(input => input.value === name)?.parentElement.querySelector('input[type=checkbox]')?.checked, label);
  await page.getByText('Add Feature', { exact:true }).waitFor({timeout:3000});
  assert.equal(await feature('AI Tutor'), true);
  assert.equal(await feature('OCR'), false);
  assert.equal(await feature('Priority support'), false);
  await page.getByRole('combobox', {name:'Plan', exact:true}).selectOption({label:'PRO'});
  assert.equal(await feature('Extra storage'), true);
});

test('Starter plan offers only active free versions and saves the selected plan', async t => {
  const original = responses.plans;
  t.after(() => { responses.plans = original; });
  const free = { ...original[0], price: 0 };
  responses.plans = [
    { ...free, plan: 'BASIC', planId: 1, isStarter: true },
    ...original,
    { ...free, plan: 'WELCOME', planId: 3 },
    { ...free, plan: 'OLD', planId: 4, isActive: false },
  ];
  const page = await openAdmin(t, 'plans');
  const selector = page.getByLabel(/Free plan.*Lifetime/);
  await selector.waitFor();
  assert.deepEqual(await selector.locator('option').allTextContents(), ['BASIC', 'WELCOME']);
  assert.equal(await selector.inputValue(), '1');
  const save = page.getByRole('button', { name: 'Save', exact: true });
  assert.ok(await save.isDisabled());
  await selector.selectOption('3');
  const request = page.waitForRequest('**/api/admin/plans/starter/3');
  await save.click();
  assert.equal((await request).method(), 'PUT');
  await page.getByText(/New students receive WELCOME/).waitFor();
  assert.ok(await save.isDisabled());
});

test('Plan feature actions fit on mobile and work in both editors', async t => {
  const page = await openAdmin(t, 'plans');
  const button = name => page.getByRole('button', {name, exact:true});
  await button('Use suggestions').click();
  await page.getByLabel('Include Priority email support').waitFor();
  const modal = page.getByRole('dialog', { name: 'Replace features?' });
  const first = page.getByLabel('Feature 1', { exact: true });
  await first.fill('Custom feature');
  await button('Use suggestions').click();
  await modal.getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await first.inputValue(), 'Custom feature');
  await button('Use suggestions').click();
  await modal.waitFor();
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });
  assert.equal(await first.inputValue(), 'Custom feature');
  await button('Use suggestions').click();
  await modal.getByRole('button', { name: 'Replace' }).click();
  await button('Remove Priority email support').click();
  assert.equal(await page.getByLabel('Feature 1',{exact:true}).inputValue(),'Smart citation generator');
  for (const create of [false, true]) {
    if (create) await button('Add Plan').click();
    await button('Add Feature').click();
    const remove = button('Remove New feature');
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const box = await remove.boundingBox();
      if (process.env.ADMIN_SHOTS && !create && [1440,390].includes(width)) {
        await page.locator('.plan-feature-heading').locator('..').screenshot({path:process.env.ADMIN_SHOTS+'/features-'+width+'.png'});
      }
      assert.ok(box.width >= 36 && box.x + box.width <= width, JSON.stringify({width,box}));
      assert.deepEqual(await page.locator('.plan-editor,.plan-feature-row,.plan-starter,.plan-picker,.plan-block')
        .evaluateAll(nodes => nodes.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)), []);
    }
    await remove.click();
    assert.equal(await remove.count(),0);
  }
});

test('Plan timing is exclusive, and current users can be excluded', async t => {
  const page = await openAdmin(t, 'plans');
  const now = page.getByRole('radio',{name:/Apply immediately/});
  await now.check();
  await page.getByRole('radio',{name:/Apply after expiry/}).check();
  assert.equal(await now.isChecked(),false);
  await page.getByRole('radio',{name:/Keep existing terms/}).check();
  await page.getByText('Current subscribers', {exact:false}).first().scrollIntoViewIfNeeded();
  if (process.env.ADMIN_SHOTS) await page.locator('.plan-policy').screenshot({path:process.env.ADMIN_SHOTS+'/policy.png'});
});

test('Storage allows separate destinations and keeps credentials on the same page', async t => {
  const page = await openAdmin(t, 'storage');
  await page.getByLabel('Original PDFs').selectOption('r2');
  await page.getByLabel('Converted documents').selectOption('supabase');
  let sent;
  await page.route('**/api/admin/storage-settings',route => {
    sent = route.request().postDataJSON();
    return route.fulfill({json:{...responses['storage-settings'],...sent}});
  });
  await page.getByRole('button',{name:'Save destinations'}).click();
  await page.getByText('Storage assignments saved.').waitFor();
  assert.deepEqual(sent,{provider:'r2',convertedProvider:'supabase'});
  await page.setViewportSize({width:320,height:800});
  for (const card of await page.locator('.storage-provider').all()) {
    await card.click();
    const overflow = await page.locator('main, .as-section, .as-section-body').evaluateAll(els =>
      els.filter(el => el.scrollWidth > el.clientWidth+1).map(el => el.className));
    assert.deepEqual(overflow, []);
  }
});

let server, browser;

before(async () => {
  server = await createServer({
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  await server.listen();
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function openAdmin(t, path) {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(7000);
  const base = server.resolvedUrls.local[0];
  await page.addInitScript(() => {
    localStorage.setItem('user', JSON.stringify({ role: 'ADMIN', userId: 5 }));
    localStorage.setItem('token', 'local-test');
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!url.href.startsWith(base)) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    return route.fulfill({ json: responses[url.pathname.slice('/api/admin/'.length)] ?? [] });
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(base + 'admin/' + path);
  await page.locator('main h1').waitFor();
  return page;
}

for (const path of ['dashboard', 'users', 'majors', 'library', 'practice-tests', 'documents', 'payments', 'plans', 'storage', 'settings', 'ai-config/models', 'ai-tasks', 'prompts', 'question-review', 'conversations']) {
  test('Admin layout - ' + path, async t => {
    const page = await openAdmin(t, path);
    const issues = [];
    for (const width of [1440, 1280, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 850 });
      if (width === 1024) await page.getByTitle('Switch to Light mode').click();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      if (width === 1024) await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished)));
      const problems = await page.evaluate(() => {
        const elements = document.querySelectorAll('.admin-main, .admin-topbar, .admin-page, .admin-metric, .admin-overview, .as-section, .as-section-body, .admin-page-heading, .admin-major-filter, .admin-user-mgmt-card, .lib-table-card, .ptm-table-card, .dm-table-card');
        const errors = Array.from(elements)
          .filter(el => el.scrollWidth > el.clientWidth + 1)
          .map(el => el.className + ' ' + el.scrollWidth + '/' + el.clientWidth);
        const search = document.querySelector('.admin-top-search');
        const content = document.querySelector('.admin-page');
        if (window.innerWidth > 900 && Math.abs(search.getBoundingClientRect().left - content.getBoundingClientRect().left) > 1) {
          errors.push('header and page margins differ');
        }
        const metrics = document.querySelector('.admin-metrics');
        if (metrics) {
          const last = metrics.lastElementChild.getBoundingClientRect();
          if (Math.abs(last.right - metrics.getBoundingClientRect().right) > 1) errors.push('unused metric column');
        }
        return errors;
      });
      if (problems.length) issues.push({ width, problems });
      if (process.env.ADMIN_SHOTS && [1440, 1024, 390].includes(width)) {
        await page.screenshot({ path: process.env.ADMIN_SHOTS + '/' + path + '-' + width + '.png' });
      }
    }
    assert.deepEqual(issues, []);
  });
}

test('Document trash and preview fit in a narrow window', async t => {
  const page = await openAdmin(t, 'documents');
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole('button', { name: /Trash/ }).click();
  await page.getByText('Archived study notes').click();
  await page.locator('.admin-trash-preview').waitFor();
  const clipped = await page.locator('.admin-trash-content, .admin-trash-list, .admin-trash-preview').evaluateAll(
    elements => elements.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)
  );
  assert.deepEqual(clipped, []);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
});

test('Mobile navigation opens, changes page and closes without changing the desktop preference', async t => {
  const page = await openAdmin(t, 'users');
  await page.getByTitle('Collapse sidebar').click();
  await page.setViewportSize({ width: 390, height: 720 });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('link', { name: 'Major Management' }).click();
  await page.getByRole('heading', { name: 'Major Management' }).waitFor();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByTitle('Expand sidebar').waitFor();
});

for (const [path, title] of [['majors', 'Edit Major'], ['library', 'Edit Semester']]) {
  test(path + ' row actions are reachable on a phone', async t => {
    const page = await openAdmin(t, path);
    await page.setViewportSize({ width: 360, height: 720 });
    await page.getByTitle('Edit', { exact: true }).click();
    await page.getByRole('heading', { name: title }).waitFor();
    const box = await page.locator('.lib-modal-card').boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 360, 'dialog extends outside the viewport');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByTitle('Delete', { exact: true }).click();
    await page.getByRole('button', { name: /^Keep (Major|Semester)$/ }).click();
  });
}

test('All settings categories fit on a phone and the selected category is retained on desktop', async t => {
  const page = await openAdmin(t, 'settings');
  await page.setViewportSize({ width: 320, height: 740 });
  const picker = page.getByRole('combobox', { name: 'Settings category' });
  const categories = await picker.locator('option').evaluateAll(options => options.map(option => option.value));
  const issues = [];
  for (const category of categories) {
    await picker.selectOption(category);
    await page.locator('.as-section').first().waitFor();
    const overflow = await page.locator('main, .as-section, .as-section-body, .as-group').evaluateAll(elements =>
      elements.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className + ' ' + el.scrollWidth + '/' + el.clientWidth)
    );
    if (overflow.length) issues.push({ category, overflow });
  }
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.getByRole('button', { name: /Announcements/, pressed: true }).waitFor();
  assert.deepEqual(issues, []);
});

test('empty semester list centers its message and keeps pagination at the bottom', async t => {
  const page = await openAdmin(t, 'library');
  await page.route('**/api/admin/library/semesters', route => route.fulfill({json: []}));
  await page.reload();
  await page.getByText('No semesters yet.').waitFor();
  assert.equal(await page.getByText(/Manage Majors/).count(), 0);
  assert.equal(await page.locator('.lib-pagination-info').innerText(), '0 semesters');
  for (const width of [1440, 390]) {
    await page.setViewportSize({width, height: 960});
    const card = await page.locator('.lib-table-card').boundingBox();
    const header = await page.locator('.admin-table-wrapper').boundingBox();
    const footer = await page.locator('.lib-pagination').boundingBox();
    const empty = await page.locator('.lib-empty-state').boundingBox();
    assert.ok(Math.abs(card.y + card.height - footer.y - footer.height) < 3);
    assert.ok(Math.abs(2 * empty.y + empty.height - header.y - header.height - footer.y) < 3);
  }
  await page.getByPlaceholder('Search semester...').fill('Spring');
  await page.getByText('No results found for “Spring”').waitFor();
});
test('Storage provider headers stay in place when either form opens', async t => {
  const page = await openAdmin(t, 'storage');
  await page.setViewportSize({width:1550,height:1000});
  await page.locator('.storage-badge.is-ready').first().waitFor();
  const cards = page.locator('.storage-provider');
  const positions = () => cards.evaluateAll(items => items.map(item =>
    [item.offsetLeft, item.offsetTop, item.offsetWidth, item.offsetHeight]));
  const initial = await positions();
  assert.equal(initial.length, 2);
  for (const card of await cards.all()) {
    await card.locator('strong').click();
    await page.locator('.storage-provider-body:visible').first().waitFor();
    assert.deepEqual(await positions(), initial);
    await card.locator('strong').click();
    assert.equal(await page.locator('.storage-provider-body:visible').count(), 0);
  }
});

test('Major onboarding saves the chosen cohort without asking for a semester', async t => {
  const page = await browser.newPage({viewport:{width:1536,height:698}});
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  const base = server.resolvedUrls.local[0];
  const student = {role:'STUDENT',userId:5,fullName:'Local Student'};
  const fixtures = {
    'users/5':student,
    majors:Array.from({length:20}, (_,i) => ({majorId:i+1,majorName:i ? 'Communication Technology '+i : 'Preparation',description:'Bachelor Program '.repeat(10)})),
    'curricula/1':{intakes:[{id:2,cohort:'K22A',season:'Spring',entryYear:2026}],terms:[{id:3,intakeId:2,name:'Semester 1'}]},
  };
  await page.addInitScript(user => {
    localStorage.setItem('user',JSON.stringify(user));
    localStorage.setItem('token','local-test');
  },student);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!url.href.startsWith(base)) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    return route.fulfill({json:fixtures[url.pathname.slice(5)] ?? []});
  });
  await page.goto(base+'student/profile');
  const submit = page.getByRole('button',{name:'Confirm & Continue'});
  await submit.waitFor();
  const dialog = page.getByRole('dialog').filter({has:submit});
  await dialog.getByLabel('Entry cohort').selectOption({label:'K22A · Spring 2026'});
  assert.equal(await dialog.getByLabel('Current semester').count(), 0);
  for (const [width,height] of [[1536,698],[1280,600],[375,667],[320,568]]) {
    await page.setViewportSize({width,height});
    const title = await page.getByText('Select Your Academic Major').boundingBox();
    const list = dialog.locator('form > div').first();
    assert.ok(await list.evaluate(el => el.clientHeight >= 96 && el.scrollHeight > el.clientHeight && el.scrollWidth <= el.clientWidth));
    assert.ok(await dialog.locator('form').evaluate(el => el.scrollWidth <= el.clientWidth));
    const button = await submit.boundingBox();
    assert.ok(title.y >= 0 && button.y + button.height <= height, JSON.stringify({width,height,title,button}));
  }
  const saved = page.waitForRequest('**/api/users/me/major');
  await submit.click();
  assert.deepEqual((await saved).postDataJSON(), {majorId:1, intakeId:2});
});

test('Library shows all semesters and lets students add a course in one step', async t => {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  const base = server.resolvedUrls.local[0];
  const student = {role:'STUDENT',userId:5,majorId:1,fullName:'Local Student'};
  const semesters = [1,2].map(id => ({
    semesterId:id, semesterName:'Semester '+id, majorId:1,
    subjects:[{subjectId:id,subjectCode:'TEST'+id,subjectName:'Course '+id,added:true}],
  }));
  const curriculum = {selected:7,currentSemesterId:2,intakes:[{id:7}],terms:[]};
  semesters[0].subjects.push({subjectId:3,subjectCode:'NEW3',subjectName:'New course',added:false});
  semesters.push({semesterId:4,semesterName:'Semester 4',majorId:2,majorName:'Accounting',
    subjects:[{subjectId:4,subjectCode:'ACC4',subjectName:'Accounting basics',added:false}]});
  const fixtures = {'users/5':student,'curricula/1':curriculum,semesters,'library/users/5':{semesters}};
  await page.addInitScript(user => {
    localStorage.setItem('user',JSON.stringify(user));
    localStorage.setItem('token','local-test');
  },student);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!url.href.startsWith(base)) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    return route.fulfill({json:fixtures[url.pathname.slice(5)] ?? []});
  });
  await page.goto(base+'student/library');
  const courses = page.getByRole('link',{name:/TEST\d/});
  await page.getByRole('link',{name:'TEST2'}).waitFor();
  assert.deepEqual(await courses.allTextContents(), ['TEST1','TEST2']);
  await page.getByRole('button',{name:'Create course'}).click();
  const dialog = page.getByRole('dialog',{name:'Create course'});
  const majorPicker = dialog.getByRole('combobox',{name:'Major'});
  assert.equal(await majorPicker.evaluate(el => getComputedStyle(el).fontSize),'13px');
  assert.equal(await dialog.getByRole('heading').evaluate(el => getComputedStyle(el).fontSize),'16px');
  assert.equal(await dialog.getByRole('button',{name:'Add to Library'}).evaluate(el => getComputedStyle(el).fontSize),'13px');
  assert.equal(await majorPicker.inputValue(),'1');
  assert.equal(await dialog.getByText('ACC4').count(),0);
  await dialog.getByRole('button',{name:/NEW3/}).click();
  await majorPicker.selectOption('2');
  assert.ok(await dialog.getByRole('button',{name:'Add to Library'}).isDisabled());
  assert.equal(await dialog.getByText('NEW3').count(),0);
  assert.equal(await dialog.getByRole('radio').count(),1);
  await dialog.getByText('ACC4').waitFor();
  await majorPicker.selectOption('');
  assert.equal(await dialog.getByRole('radio').count(),3);
  await majorPicker.selectOption('1');
  await dialog.getByPlaceholder('Search by course name or code').fill('new3');
  await dialog.getByRole('button',{name:/NEW3/}).click();
  const first = dialog.getByRole('radio',{name:'Semester 1'});
  const second = dialog.getByRole('radio',{name:'Semester 2'});
  assert.ok(await first.isChecked());
  const course = dialog.getByRole('button',{name:/NEW3/});
  const left = await course.boundingBox();
  assert.ok(left.x + left.width < (await first.boundingBox()).x);
  await dialog.getByPlaceholder('Search semesters').fill('2');
  assert.equal(await first.count(),0);
  await second.check();
  await page.setViewportSize({width:375,height:667});
  assert.ok((await second.boundingBox()).y > (await course.boundingBox()).y);
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  await page.setViewportSize({width:1280,height:800});
  const request = page.waitForRequest('**/api/user-subjects?*');
  await dialog.getByRole('button',{name:'Add to Library'}).click();
  const params = new URL((await request).url()).searchParams;
  assert.equal(params.get('semesterId'),'2');
  assert.equal(params.get('subjectId'),'3');
  await page.getByRole('link',{name:'NEW3'}).waitFor();
  assert.deepEqual(await page.getByRole('link',{name:/TEST|NEW3/}).allTextContents(), ['TEST1','TEST2','NEW3']);
  await page.goto(base+'student/home');
  await page.getByText('Semester 2',{exact:true}).first().waitFor();
  assert.ok(await page.getByText('Semester 1',{exact:true}).count());
});
