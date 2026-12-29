import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const user = { userId: 20, fullName: "Test Student", role: "STUDENT", majorId: 1 };
const semesters = [{
  majorId: 1, semesterId: 3, semesterName: "Semester 3",
  subjects: [
    { subjectId: 10, subjectCode: "DBI202", subjectName: "Introduction to Databases" },
    { subjectId: 11, subjectCode: "PRO192", subjectName: "Object-Oriented Programming" },
  ],
}];
let server, browser;

before(async () => {
  server = await createServer({
    define: { "import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api") },
    server: { host: "127.0.0.1", port: 0, hmr: false },
  });
  await server.listen();
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function openStudentPage(t, path) {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  const uploads = [];
  const base = server.resolvedUrls.local[0];
  await page.addInitScript(profile => {
    localStorage.setItem("user", JSON.stringify(profile));
    localStorage.setItem("token", "local-test");
  }, user);
  await page.route("**/*", async route => {
    const request = route.request();
    if (!request.url().startsWith(base)) return route.abort();
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/")) return route.continue();
    let json = [];
    if (url.pathname === "/api/payments/plans") {
      json = { plans: [
        { plan: "BASIC", description: JSON.stringify({ ai_tutor: true, ocr: false }) },
        { plan: "PLUS", description: JSON.stringify([{ label: "Priority support", included: true }]) },
      ] };
    }
    if (url.pathname === "/api/users/20") json = user;
    if (url.pathname === "/api/majors") json = [{ majorId: 1, majorName: "Software Engineering (SE)" }];
    if (url.pathname === "/api/curricula/1") json = {
      selected: 2,
      intakes: [{ id: 2, cohort: "K22B", season: "Fall", entryYear: 2026, title: "BIT_SE-2026_K22B" }],
    };
    if (url.pathname === "/api/semesters") json = semesters;
    if (url.pathname === "/api/practice-tests") {
      json = [{ id: 5, title: "Practice quiz", subjectCode: "ENW493c", course: "Research Methods and Academic Writing Skills", questions: 10 }];
    }
    if (url.pathname === "/api/library/users/20") {
      json = { semesters, maxStorageBytes: 100000, totalStorageBytes: 0, totalFiles: 0 };
    }
    if (path === "practice-tests/generate" && url.pathname === "/api/documents/user/20") {
      json = ["One", "Two"].map((title, i) => ({
        documentId: i + 1, subjectId: 10, title, documentName: title + ".pdf", documentType: "pdf",
      }));
    }
    if (url.pathname === "/api/practice-tests/generate") {
      await new Promise(resolve => setTimeout(resolve, 2200));
      return route.fulfill({ status: 502, json: { message: "Please try again." } });
    }
    if (url.pathname === "/api/documents/upload") {
      const form = await new Response(request.postDataBuffer(), { headers: request.headers() }).formData();
      uploads.push(form);
      json = {
        documentId: 101, subjectId: Number(form.get("subjectId")), title: form.get("title"),
        documentName: form.get("file").name, documentSize: form.get("file").size,
      };
    }
    return route.fulfill({ json });
  });
  await page.goto(base + "student/" + path);
  return { page, uploads };
}

test("Upgrade opens with both seeded and editor-created plans", async t => {
  const { page } = await openStudentPage(t, "shared-with-me");
  await page.getByRole("button", { name: "Upgrade", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Upgrade plan" });
  await dialog.getByText("AI Tutor", { exact: true }).waitFor();
  await dialog.getByText("Priority support", { exact: true }).waitFor();
  const panel = dialog.getByRole("heading", { name: "Elevate Your Learning" }).locator("../..");
  await page.setViewportSize({ width: 1366, height: 680 });
  assert.ok(await panel.evaluate(el => el.scrollHeight <= el.clientHeight));
  await page.setViewportSize({ width: 375, height: 667 });
  assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
  await dialog.getByRole("button", { name: "Yearly" }).click();
  await dialog.getByRole("button", { name: "Close upgrade modal", exact: true }).click();
  assert.equal(await dialog.count(), 0);
});

test("Shared With Me fills the workspace and centers its empty state", async t => {
  const { page } = await openStudentPage(t, "shared-with-me");
  const message = page.getByText("No shared documents yet");
  await message.waitFor();
  const main = await page.locator("main").boundingBox();
  const panel = await message.locator("../..").boundingBox();
  assert.ok(Math.abs(main.y + main.height - panel.y - panel.height - 28) < 2);
  const content = await message.locator("..").evaluate(el => {
    const first = el.firstElementChild.getBoundingClientRect();
    const last = el.lastElementChild.getBoundingClientRect();
    return (first.top + last.bottom) / 2;
  });
  assert.ok(Math.abs(content - panel.y - panel.height / 2) < 2);
});

test("Courses shows the short intake label and can clear the filter", async t => {
  const { page } = await openStudentPage(t, "courses");
  const select = page.getByLabel("Entry intake");
  await select.waitFor();
  assert.equal(await select.locator("option:checked").textContent(), "K22B Â· Fall 2026");
  for (const control of [select, page.locator("label span").filter({hasText:"K22B"}), page.getByRole("button", {name:"All Semesters"}), page.getByRole("button", {name:/Software Engineering/})]) {
    assert.equal(await control.evaluate(el => getComputedStyle(el).fontSize), "12px");
  }
  assert.equal(await select.inputValue(), "2");
  const refresh = page.waitForRequest(req => req.url().includes("/semesters?majorId=1") && !req.url().includes("intakeId"));
  await select.selectOption("");
  await refresh;
  assert.equal(await select.inputValue(), "");
});

test("Practice Tests keeps metrics compact and fills the remaining space", async t => {
  const { page } = await openStudentPage(t, "practice-tests");
  await page.getByText(/No practice tests yet/).waitFor();
  const metric = await page.getByText("0 Quizzes", { exact: true }).locator("..").boundingBox();
  assert.ok(metric.height < 90);
  const state = await page.locator(".student-state").boundingBox();
  assert.ok(Math.abs(state.y + state.height - (page.viewportSize().height - 29)) < 3);
});

test("Shared With Me distinguishes load failure from an empty list", async t => {
  const { page } = await openStudentPage(t, "shared-with-me");
  await page.route("**/api/documents/shared-with-me", route => route.fulfill({ status: 500 }));
  await page.reload();
  await page.getByRole("alert").filter({ hasText: "Could not load shared documents" }).waitFor();
  assert.equal(await page.getByText("No shared documents yet").count(), 0);
});

function pickFile(page, name) {
  return page.locator('input[type="file"]').setInputFiles({
    name, mimeType: "application/pdf", buffer: Buffer.from("sample"),
  });
}

test("an empty Library can upload directly into an inferred course", async t => {
  const { page, uploads } = await openStudentPage(t, "library");
  await page.getByRole("button", { name: "Upload Document" }).click();
  await pickFile(page, "DBI202_Chapter1.pdf");
  const course = page.getByRole("combobox", { name: "Course", exact: true });
  await page.getByText(/Matched DBI202/).waitFor();
  assert.equal(await course.inputValue(), "10");
  assert.equal(uploads.length, 0);
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await page.getByRole("link", { name: "DBI202", exact: true }).waitFor();
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].get("subjectId"), "10");
  assert.equal(uploads[0].get("visibilityStatus"), "PRIVATE");
});

test("a conflicting code in a course folder waits for an explicit switch", async t => {
  const { page, uploads } = await openStudentPage(t, "library/Object-Oriented%20Programming");
  await page.getByRole("button", { name: "Upload Document" }).click();
  await pickFile(page, "DBI202_Lab.pdf");
  const course = page.getByRole("combobox", { name: "Course", exact: true });
  const switchCourse = page.getByRole("button", { name: /DBI202.*Switch/ });
  await switchCourse.waitFor();
  assert.equal(await course.inputValue(), "11");
  await switchCourse.click();
  assert.equal(await course.inputValue(), "10");
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await page.waitForURL("**/library/Introduction%20to%20Databases");
  assert.equal(uploads[0].get("subjectId"), "10");
});

test("the standalone page offers keyword matches and respects a manual choice after edits", async t => {
  const { page } = await openStudentPage(t, "upload-document");
  await pickFile(page, "SQL_Joins_Exercises.pdf");
  const course = page.getByRole("combobox", { name: "Course", exact: true });
  const suggestion = page.getByRole("button", { name: /DBI202.*Select/ });
  await suggestion.waitFor();
  assert.equal(await course.inputValue(), "");
  await suggestion.click();
  assert.equal(await course.inputValue(), "10");
  await course.selectOption("11");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("DBI202 Chapter 2");
  assert.equal(await course.inputValue(), "11");
});

test("keeping the current course dismisses the warning and uploads there", async t => {
  const { page, uploads } = await openStudentPage(t, "library/Object-Oriented%20Programming");
  await page.getByRole("button", { name: "Upload Document" }).click();
  await pickFile(page, "DBI202_Lab.pdf");
  await page.getByRole("button", { name: "Keep PRO192" }).click();
  assert.equal(await page.getByText("A different course code was found").count(), 0);
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await page.getByRole("dialog", { name: "Upload Document" }).waitFor({ state: "hidden" });
  assert.equal(uploads[0].get("subjectId"), "11");
});

test("a replacement file clears the previous match and shows the quota warning before upload", async t => {
  const { page, uploads } = await openStudentPage(t, "library");
  await page.getByRole("button", { name: "Upload Document" }).click();
  await pickFile(page, "PRO192_Exam.pdf");
  const course = page.getByRole("combobox", { name: "Course", exact: true });
  await page.getByText(/Matched PRO192/).waitFor();
  const upload = page.getByRole("button", { name: "Upload", exact: true });
  await pickFile(page, "Notes.pdf");
  assert.equal(await course.inputValue(), "");
  assert.equal(await upload.isDisabled(), true);
  await page.getByLabel("Document Title").fill("DBI202 notes");
  assert.equal(await course.inputValue(), "10");
  await page.locator('input[type="file"]').setInputFiles({
    name: "New.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(150000),
  });
  assert.equal(await page.getByLabel("Document Title").inputValue(), "DBI202 notes");
  assert.equal(await upload.isDisabled(), true);
  await page.getByRole("alert").filter({ hasText: "larger than" }).waitFor();
  assert.equal(uploads.length, 0);
});

test("a missing course does not invite uploads", async t => {
  const { page } = await openStudentPage(t, "library/100%25%20Missing");
  await page.getByText(/This course is unavailable/).waitFor();
  assert.ok(await page.getByRole("button", { name: "Upload Document" }).isDisabled());
  assert.equal(await page.getByText(/Upload your first document/).count(), 0);
});

test("the open course stays selectable if the overview omits it", async t => {
  const { page } = await openStudentPage(t, "library/Object-Oriented%20Programming");
  // The course must be open before simulating a partial overview for the upload dialog.
  await page.locator('button:enabled').filter({ hasText: 'Upload Document' }).waitFor();
  await page.route("**/api/library/users/20", route => route.fulfill({
    json: { semesters: [{ ...semesters[0], subjects: [semesters[0].subjects[0]] }] },
  }));
  await page.getByRole("button", { name: "Upload Document" }).click();
  await pickFile(page, "DBI202.pdf");
  await page.getByRole("button", { name: "Keep PRO192" }).waitFor();
  assert.equal(await page.getByRole("combobox", { name: "Course", exact: true }).inputValue(), "11");
});


test("Quiz selection and progress fit a short laptop screen", async t => {
  const { page } = await openStudentPage(t, "practice-tests/generate");
  await page.setViewportSize({ width: 1120, height: 590 });
  await page.getByRole("button", { name: "DBI202", exact: true }).waitFor();
  await page.getByRole("button", { name: "Two", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "Two", pressed: true }).count(), 1);
  await page.getByRole("button", { name: "Generate Practice Quiz" }).click();
  const panel = page.getByRole("region", { name: "Generating quiz" });
  await panel.getByText("Two.pdf").waitFor();
  assert.equal(await panel.getByText("FSTUDY").count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
  const logo = await panel.locator("header svg").boundingBox();
  const heading = await panel.getByRole("heading", { name: "Preparing your personalized quiz" }).boundingBox();
  assert.ok(logo.y + logo.height <= heading.y);
  assert.ok(Math.abs(logo.x + logo.width / 2 - heading.x - heading.width / 2) < 1);
  if (process.env.QUIZ_PREVIEW) {
    for (const theme of ["light", "dark"]) {
      await page.evaluate(mode => document.documentElement.classList.toggle("dark", mode === "dark"), theme);
      await page.waitForTimeout(350);
      await panel.screenshot({path: "../logs/quiz-" + theme + ".png"});
    }
  }
  const bar = panel.locator("ol [aria-hidden=true] div");
  await page.waitForFunction(() => document.querySelector("ol [aria-hidden=true] div")?.offsetHeight > 5);
  assert.ok((await bar.boundingBox()).width <= 5);
  await page.getByRole("button", { name: "Select Other Materials" }).click();
  await page.getByRole("button", { name: "Two", pressed: true }).waitFor();
});

test("Practice Tests shows only the subject code in the badge", async t => {
  const { page } = await openStudentPage(t, "practice-tests");
  await page.getByText("ENW493c", { exact: true }).waitFor();
  assert.equal(await page.getByText("Research Methods and Academic Writing Skills").count(), 0);
});
