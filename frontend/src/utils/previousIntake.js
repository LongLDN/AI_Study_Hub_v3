const order = ({entryYear,season}) => 3*entryYear + ['Spring','Summer','Fall'].indexOf(season);

export function previousIntake(intakes, target) {
  const earlier = intakes.filter(i => order(i)<order(target));
  const last = Math.max(...earlier.map(order));
  const candidates = earlier.filter(i => order(i)===last);
  const match = candidates.find(i => i.cohort.trim().toUpperCase()===target.cohort.trim().toUpperCase());
  if (match) return match;
  if (new Set(candidates.map(i => i.curriculumId)).size===1) return candidates[0];
  return null;
}
