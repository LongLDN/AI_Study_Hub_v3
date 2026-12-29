import test from "node:test";
import assert from "node:assert/strict";
import { suggestCourses } from "../src/utils/courseSuggestions.js";

const database = { subjectId: 1, subjectCode: "DBI202", subjectName: "Introduction to Databases" };
const programming = { subjectId: 2, subjectCode: "PRO192", subjectName: "Object-Oriented Programming" };

test("one exact code in a file name selects its course, ignoring case and separators", () => {
  const result = suggestCourses([programming, database], { fileName: "Slides_dbi202_Chapter_1.pdf" });
  assert.equal(result.autoSelectId, database.subjectId);
});

test("conflicting codes in the title and file offer both choices without guessing", () => {
  const result = suggestCourses([database, programming], {
    fileName: "PRO192_DBI2020.pdf", title: "DBI-202 notes",
  });
  assert.equal(result.autoSelectId, null);
  assert.deepEqual(result.suggestions.map(s => s.course.subjectId).sort(), [1, 2]);
});

test("Vietnamese title keywords find courses by name or description without auto-selecting", () => {
  const courses = [
    { ...database, subjectName: "Cơ sở dữ liệu" },
    { ...programming, description: "Kết nối cơ sở dữ liệu thông qua Java" },
  ];
  const result = suggestCourses(courses, { fileName: "Slide_01.pdf", title: "Co so du lieu" });
  assert.equal(result.autoSelectId, null);
  assert.deepEqual(result.suggestions.map(s => s.course.subjectId), [1, 2]);
});

test("SQL joins suggests Introduction to Databases even when its description omits SQL", () => {
  const result = suggestCourses([programming, database], { fileName: "SQL_Joins_Exercises.pdf" });
  assert.equal(result.suggestions[0]?.course.subjectCode, "DBI202");
  assert.equal(result.autoSelectId, null);
});

test("at most three equally relevant results favor Library and the student's major", () => {
  const courses = [
    { subjectId: 1, subjectName: "Network Routing", majorId: 5 },
    { subjectId: 2, subjectName: "Network Protocols", majorId: 5 },
    { subjectId: 3, subjectName: "Network Security", majorId: 6 },
    { subjectId: 4, subjectName: "Network Administration", added: true, majorId: 5 },
  ];
  const result = suggestCourses(courses, { fileName: "network.pdf", majorId: 6 });
  assert.deepEqual(result.suggestions.map(s => s.course.subjectId), [4, 3, 1]);
});

test("generic study notes and partial course codes leave the choice open", () => {
  const courses = [{ ...database, description: "This course has slides and chapter 101 notes for study." }];
  const result = suggestCourses(courses, {
    fileName: "DBI2020_Chapter_101_Slides.pdf", title: "Study notes for this course",
  });
  assert.deepEqual(result, { autoSelectId: null, suggestions: [] });
});

test("OOP and its Vietnamese name rank the full course ahead of a partial name match", () => {
  const lab = { subjectId: 3, subjectCode: "LAB211", subjectName: "OOP with Java Lab", added: true };
  for (const title of ["OOP", "Lập trình hướng đối tượng"]) {
    const result = suggestCourses([lab, programming], { title });
    assert.equal(result.suggestions[0]?.course.subjectCode, "PRO192");
    assert.equal(result.autoSelectId, null);
  }
});
