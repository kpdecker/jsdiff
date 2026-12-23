// Iterator that traverses in the range of [min, max], stepping
// by distance from a given start position, including the start itself.
// For [0, 4], with start of 2, this will iterate 2, 3, 1, 4, 0.
export default function* (start: number, minLine: number, maxLine: number): Generator<number> {
  if (minLine > maxLine) { return; }
  if (start < minLine) { start = minLine; }
  if (start > maxLine) { start = maxLine; }
  yield start;
  for (
    let distance = 1;
    start - distance >= minLine || start + distance <= maxLine;
    distance++
  ) {
    if (start + distance <= maxLine) {
      yield start + distance;
    }
    if (start - distance >= minLine) {
      yield start - distance;
    }
  }
}
