import test from 'node:test';
import assert from 'node:assert/strict';
import Excel from 'exceljs';
import {previousIntake} from '../src/utils/previousIntake.js';
import {template,parseIntake,readRows,reconcile,mergeRows,withOther} from '../src/utils/curriculumExcel.js';

const terms = withOther([{name:'Semester 1',id:2}]);
const courses = [{id:13,name:'Java',code:'CS1'}];
test('round trip template, reuse subject, add extracurricular and preserve omitted courses',async () => {
  const book = new Excel.Workbook();
  await book.xlsx.load(await template(terms));
  assert.match(book.getWorksheet('Instructions').getCell('A1').text, /{Cohort} {Season} {Year}/);
  const guide = book.getWorksheet('Instructions');
  assert.equal(guide.getCell('A'+(guide.rowCount-1)).text,'Semester 1');
  assert.deepEqual(book.definedNames.getRanges('SemesterList').ranges,[`Instructions!$A$${guide.rowCount-1}:$A$${guide.rowCount}`]);
  const sheet = book.getWorksheet('Courses');
  assert.notEqual(sheet.getCell('A1').fill?.pattern,'solid');
  assert.equal(sheet.getCell('C2').dataValidation.formulae[0],'SemesterList');
  assert.deepEqual(sheet.getRow(1).values.slice(1),['Course Code','Course Name','Semester','Description']);
  assert.equal(sheet.getCell('D2').dataValidation,undefined);
  sheet.getRow(2).values = [' cs1 ','Java','Semester 1','Ignored'];
  sheet.getRow(3).values = ['CS2','Java',0,' Lập trình Java '];
  const items = [{subjectId:13,semesterId:9},{subjectId:14,semesterId:9}];
  const review = reconcile(await readRows(await book.xlsx.writeBuffer()),terms,courses,items);
  assert.deepEqual(review.map(r=>r.errors),[[],[]]);
  assert.deepEqual(review.map(r=>r.item.description),[undefined,'Lập trình Java']);
  assert.deepEqual(mergeRows(items,review).map(i=>[i.subjectId,i.semesterId]),[[14,9],[13,2],[null,-1]]);
});
test('legacy elective column does not override the selected semester',async () => {
  const book = new Excel.Workbook();
  const sheet = book.addWorksheet('Courses');
  sheet.addRow(['Course Code','Course Name','Semester','Elective']);
  sheet.addRow(['CS1','Java','Semester 1','Yes']);
  sheet.addRow(['CS2','Chess','Other','No']);
  const rows = await readRows(await book.xlsx.writeBuffer());
  assert.equal(rows[1].values[3],undefined);
  assert.deepEqual(reconcile(rows,terms,courses,[]).map(r=>r.item.semesterId),[2,-1]);
});
test('parse intake from renamed files and reject ambiguous names',()=>{
  for (const name of ['K20 Fall 2026.xlsx','Curriculum_K20_Fall_2026.xlsx','K20-fall2026.XLSX'])
    assert.deepEqual(parseIntake(name),{cohort:'K20',season:'Fall',entryYear:2026});
  for (const name of ['Curriculum.xlsx','K20 Winter 2026.xlsx','K20 Fall 2300.xlsx','K20 Fall 2026 (1).xlsx'])
    assert.throws(()=>parseIntake(name),/Rename/);
});
test('reject conflicts, repeated codes and missing terms',()=>{
  const rows = [['CS1','Other','1',''],['cs1','Java','Other',''],['CS2','Java','','']];
  assert.ok(reconcile(rows.map(values=>({values})),terms,courses,[]).every(r=>r.errors.length));
});
test('prior term crosses years, excludes future and resolves ties by cohort',()=>{
  const last = {cohort:'K20',entryYear:2025,season:'Fall',curriculumId:1};
  const next = {...last,entryYear:2026,season:'Spring'};
  const summer = {...next,season:'Summer'};
  assert.equal(previousIntake([last,summer,next],next),last);
  assert.equal(previousIntake([last,next],summer),next);
  const other = {...next,cohort:'K21',curriculumId:2};
  assert.equal(previousIntake([other,next],summer),next);
  assert.equal(previousIntake([other,next],{...summer,cohort:'K22'}),null);
});
