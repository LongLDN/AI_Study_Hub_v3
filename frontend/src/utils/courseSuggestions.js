function normalize(text) {
  return (text || "").toLowerCase().normalize("NFD")
    .replace(/\p{M}/gu, "").replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function keywords(text) {
  return text.replace(/\b(databases?|sql|dbms|csdl|co so du lieu)\b/g, "database")
    .replace(/\b(oop|lap trinh huong doi tuong)\b/g, "object oriented programming")
    .split(" ");
}

const genericWords = new Set((
  "the for and with from this that are into about course subject study student students " +
  "chapter lecture lectures slide slides week lesson notes note document file material materials " +
  "revision review final midterm exam test quiz exercises exercise assignment lab practice " +
  "introduction overview basic part unit tai lieu bai tap chuong mon hoc phan thi cuoi ky"
).split(" "));

function keywordMatches(courses, inputs) {
  const words = [...new Set(inputs.flatMap(keywords))].filter(word =>
    word.length >= 3 && /[a-z]/.test(word) && !genericWords.has(word)
  );
  if (!words.length) return [];
  const matches = [];
  for (const course of courses) {
    const name = new Set(keywords(normalize(course.subjectName)));
    const description = new Set(keywords(normalize(course.description)));
    const terms = words.filter(word => name.has(word) || description.has(word));
    if (!terms.length) continue;
    const fullName = [...name].every(word => terms.includes(word) || genericWords.has(word));
    const score = terms.reduce((sum, word) => sum + (name.has(word) ? 3 : 1), fullName ? 1 : 0);
    matches.push({ course, score, reason: "Keywords: " + terms.join(", ") });
  }
  return matches;
}

export function suggestCourses(courses, { fileName = "", title = "", majorId }) {
  const inputs = [fileName.replace(/\.[^.]+$/, ""), title].map(value => " " + normalize(value) + " ");
  const matches = courses.filter(({ subjectCode }) => {
    const code = normalize(subjectCode);
    const spaced = code.replace(/^([a-z]+)(\d)/, "$1 $2");
    return code && inputs.some(text =>
      text.includes(" " + code + " ") || text.includes(" " + spaced + " ")
    );
  });
  const suggestions = matches.length
    ? matches.map(course => ({ course, score: 1, reason: "Course code" }))
    : keywordMatches(courses, inputs);
  const preference = course =>
    (course.added ? 2 : 0) + (majorId && Number(majorId) === Number(course.majorId) ? 1 : 0);
  suggestions.sort((a, b) => b.score - a.score || preference(b.course) - preference(a.course));
  return {
    autoSelectId: matches.length === 1 ? matches[0].subjectId : null,
    suggestions: suggestions.slice(0, 3),
  };
}
