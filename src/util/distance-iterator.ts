// Iterator that traverses in the range of [min, max], stepping
// by distance from a given start position, excluding the start itself.
// For [0, 4], with start of 2, this will iterate 3, 1, 4, 0.
export default function(start: number, minLine: number, maxLine: number): () => number | undefined {
  // Use boundary cursors outside the range, avoiding large-coordinate subtraction.
  if (start <= minLine) {
    let next = minLine;
    return () => next <= maxLine ? next++ : undefined;
  }
  if (start >= maxLine) {
    let next = maxLine;
    return () => next >= minLine ? next-- : undefined;
  }

  let wantForward = true,
      backwardExhausted = false,
      forwardExhausted = false,
      localOffset = 1;

  return function iterator(): number | undefined {
    if (wantForward && !forwardExhausted) {
      if (backwardExhausted) {
        localOffset++;
      } else {
        wantForward = false;
      }

      // Check if trying to fit beyond text length, and if not, check it fits
      // after offset location (or desired location on first iteration)
      if (start + localOffset <= maxLine) {
        return start + localOffset;
      }

      forwardExhausted = true;
    }

    if (!backwardExhausted) {
      if (!forwardExhausted) {
        wantForward = true;
      }

      // Check if trying to fit before text beginning, and if not, check it fits
      // before offset location
      if (minLine <= start - localOffset) {
        return start - localOffset++;
      }

      backwardExhausted = true;
      return iterator();
    }

    // We tried to fit hunk before text beginning and beyond text length, then
    // hunk can't fit on the text. Return undefined
    return undefined;
  };
}
