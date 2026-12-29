const headers = ['Course Code', 'Course Name', 'Semester'];
const key = value => String(value ?? '').trim().toUpperCase();
export const termKey = name => key(name).replace(/^(?:(?:HỌC )?K[ỲÌ]|SEMESTER)\s*(\d+)$/, '$1').replace(/^0$/, 'OTHER');

export function withOther(terms) {
  return terms.some(t => termKey(t.name)==='OTHER') ? terms : [...terms,{id:-1,name:'Other'}];
}

async function workbook() {
  const { default: Excel } = await import('exceljs');
  return new Excel.Workbook();
}

export function parseIntake(filename) {
  const match = /^(?:Curriculum[ _-]+)?([\p{L}\d][\p{L}\d-]{0,39}?)[ _-]+(Spring|Summer|Fall)[ _-]*(\d{4})\.xlsx$/iu.exec(filename);
  if (!match || +match[3] < 1900 || +match[3] > 2200)
    throw new Error('Rename the file to {Cohort} {Season} {Year}.xlsx, e.g. K20 Fall 2026.xlsx. Use Spring, Summer or Fall and a year from 1900 to 2200.');
  const [,cohort,season,year] = match;
  return {cohort,season:season[0].toUpperCase()+season.slice(1).toLowerCase(),entryYear:+year};
}

export const COHORT_RE = /^[\p{L}\d][\p{L}\d-]{0,39}$/u;

export function buildTemplateFilename(intake) {
  const cohort = String(intake?.cohort ?? '').trim();
  const season = String(intake?.season ?? '');
  const year = Number(intake?.entryYear);
  if (!COHORT_RE.test(cohort) || !['Spring', 'Summer', 'Fall'].includes(season) || !Number.isInteger(year) || year < 1900 || year > 2200)
    return '';
  return `${cohort} ${season} ${year}.xlsx`;
}

export async function template(terms, intake) {
  const book = await workbook();
  const sheet = book.addWorksheet('Courses', { views: [{state:'frozen', ySplit:1}] });
  const guide = book.addWorksheet('Instructions');
  [24,36,24,48].forEach((width,i) => { guide.getColumn(i+1).width = width; });
  function note(text, heading = false) {
    const row = guide.addRow([text]);
    guide.mergeCells(row.number,1,row.number,4);
    row.height = heading ? 26 : 36;
    row.getCell(1).alignment = {wrapText:true,vertical:'middle'};
    if (heading) row.getCell(1).font = {bold:true,size:12};
  }
  const configuredName = buildTemplateFilename(intake);
  note('1. Đổi tên tệp theo mẫu {Cohort} {Season} {Year}.xlsx',true);
  if (configuredName) {
    note(`Tệp này đã được đặt tên sẵn cho khóa ${configuredName.replace(/\.xlsx$/i, '')}: ${configuredName}. Giữ nguyên tên tệp khi Import Excel (nếu dùng cho khóa khác, nhớ đổi lại tên tệp).`);
  }
  note('Ví dụ: K20 Fall 2026.xlsx áp dụng cho khóa K20 nhập học kỳ Thu năm 2026. Thay cả phần trong ngoặc và dấu { } bằng thông tin thật. Dùng một khoảng trắng giữa các phần.');
  note('{Cohort} là mã khóa, ví dụ K20. Dùng từ 1 đến 40 chữ cái, chữ số hoặc dấu gạch ngang. Bắt đầu bằng chữ hoặc số và viết liền.');
  note('{Season} là kỳ nhập học. Gõ Spring cho kỳ Xuân, Summer cho kỳ Hè hoặc Fall cho kỳ Thu. {Year} là năm nhập học gồm 4 chữ số, từ 1900 đến 2200.');
  note('Ví dụ khác: K21 Spring 2027.xlsx. Giữ định dạng Excel (.xlsx). Nếu máy đã ẩn đuôi tệp, chỉ nhập K21 Spring 2027. Xóa phần (1) nếu có.');
  note('2. Điền danh sách môn học trong trang Courses',true);
  note('Giữ nguyên tên trang và tiêu đề dòng 1. Bắt đầu từ dòng 2, mỗi dòng một môn. Nhập giá trị trực tiếp, không dùng công thức. Mỗi tệp chỉ dành cho một khóa và kỳ nhập học.');
  note('A · Course Code (bắt buộc). Nhập mã môn, ví dụ PRF192, tối đa 50 ký tự. Không lặp mã trong cùng tệp, kể cả khi viết hoa hoặc viết thường khác nhau.');
  note('B · Course Name. Môn mới cần tên đầy đủ, tối đa 255 ký tự. Nếu mã đã có trong danh mục, để trống hoặc nhập đúng tên hiện tại.');
  note('C · Semester (bắt buộc). Chọn kỳ học của môn từ danh sách thả xuống. Ví dụ, môn học ở kỳ 1 thì chọn kỳ 1 của ngành, dù kỳ nhập học trong tên tệp là Fall 2026.');
  note('Với môn ngoại khóa hoặc môn chưa xếp vào kỳ cụ thể, chọn Other hoặc nhập số 0. Xem danh sách kỳ hợp lệ ở cuối trang này.');
  note('D · Description (tùy chọn). Với môn mới, mô tả nội dung hoặc kỹ năng sẽ học trong tối đa 2.000 ký tự. Môn đã có sẽ giữ nguyên mô tả và tài liệu, kể cả khi bạn điền cột D.');
  note('3. Ví dụ minh họa từng dòng (không nhập các dòng này nếu không cần)',true);
  guide.addRow([...headers,'Description']).font = {bold:true};
  const exampleTerm = terms.find(t => termKey(t.name) !== 'OTHER')?.name || 'Other';
  guide.addRow(['PRF192','Programming Fundamentals',exampleTerm,'Viết chương trình C với hàm và mảng.']);
  guide.addRow(['MAE101','',exampleTerm,'']);
  guide.addRow(['CLB01','Câu lạc bộ tiếng Anh','Other','Luyện nói theo nhóm hằng tuần.']);
  note('Ví dụ trên giả định PRF192 và CLB01 là môn mới. MAE101 đã có trong danh mục nên chỉ cần điền mã và kỳ học.');
  note('4. Kiểm tra và lưu trong Import Curriculum',true);
  note('Chọn đúng ngành và phiên bản, bấm Import Excel rồi chọn tệp đã đổi tên (tối đa 5 MB). Kiểm tra khóa, kỳ nhập học và từng dòng. Nếu sai, bấm Cancel review, sửa tệp rồi nhập lại.');
  note('Bấm Apply to list để áp dụng. Môn không có trong tệp vẫn được giữ lại. Nếu nhập nhiều lần, tên tệp áp dụng gần nhất quyết định Intake cho toàn bộ phiên bản.');
  note('Kiểm tra tên phiên bản. Save draft lưu cả thông tin Intake dự kiến. Publish tạo Intake hoặc chuyển Intake hiện có sang phiên bản này sau khi bạn xác nhận.');
  note('Nếu Intake đã có sinh viên hoặc kế hoạch học tập, hệ thống sẽ chặn việc chuyển phiên bản. Kiểm tra lại khóa, kỳ và năm nhập học trước khi tiếp tục.');
  note('5. Các giá trị có thể chọn tại cột C · Semester',true);
  const firstTerm = guide.rowCount + 1;
  terms.forEach(t => guide.addRow([t.name]));
  sheet.addRow([...headers,'Description']);
  sheet.getRow(1).font = {bold:true};
  [22,50,28,65].forEach((width,i) => { sheet.getColumn(i+1).width = width; });
  sheet.getColumn(4).alignment = {wrapText:true};
  sheet.getColumn(1).numFmt = '@';
  if (terms.length) {
    book.definedNames.add(`'Instructions'!$A$${firstTerm}:$A$${guide.rowCount}`, 'SemesterList');
    sheet.dataValidations.add('C2:C1001',{type:'list',formulae:['SemesterList']});
  }
  return book.xlsx.writeBuffer();
}

export async function readRows(bytes) {
  const book = await workbook();
  await book.xlsx.load(bytes);
  const sheet = book.getWorksheet('Courses');
  if (!sheet || headers.some((h,i) => key(sheet.getCell(1,i+1).text)!==key(h)))
    throw new Error('Use the Courses sheet and keep the original headers.');
  const columns = key(sheet.getCell('D1').text)==='DESCRIPTION' ? [...headers,'Description'] : headers;
  const rows = [];
  sheet.eachRow((row,line) => {
    if (line === 1) return;
    const values = columns.map((_,i) => {
      const cell = row.getCell(i+1);
      if (cell.formula || cell.value?.error) throw new Error('Row '+line+' contains a formula or error. Enter plain values.');
      return cell.text.trim();
    });
    if (values.some(Boolean)) rows.push({line,values});
  });
  if (!rows.length) throw new Error('The workbook contains no courses.');
  return rows;
}

export function reconcile(rows, terms, courses, items) {
  const catalog = new Map();
  for (const course of courses) {
    const code = key(course.code);
    catalog.set(code, catalog.has(code) ? null : course);
  }
  const seen = new Set();
  return rows.map(({line,values:[raw,name,term,description]}) => {
    const code = key(raw);
    const course = catalog.get(code);
    const matches = terms.filter(t => termKey(t.name) === termKey(term));
    const errors = [];
    if (!code || code.length > 50) errors.push('Invalid course code');
    if (seen.has(code)) errors.push('Duplicate code in file');
    seen.add(code);
    if (course === null) errors.push('Multiple matching courses in the catalog');
    if (course && name && key(name)!==key(course.name)) errors.push('Name does not match the existing course. Check the code.');
    if (!course && (!name || name.length>255)) errors.push('New courses require a name of 1–255 characters');
    if (matches.length!==1) errors.push('Unknown or ambiguous semester · '+(term || 'blank'));
    const previous = items.find(i => course ? i.subjectId===course.id : key(i.code)===code);
    if (!course && description?.length > 2000) errors.push('Description exceeds 2,000 characters');
    const item = {subjectId:course?.id ?? null, code, name:course?.name ?? name,
      description:course ? undefined : description || previous?.description,
      semesterId:matches[0]?.id, elective:previous?.elective ?? false};
    return {line,item,previous,errors, conflict:course && name && name!==course.name ? name : ''};
  });
}

export function mergeRows(items, review) {
  const replaced = new Set(review.map(r => r.previous));
  return [...items.filter(i => !replaced.has(i)), ...review.map(r => r.item)];
}
