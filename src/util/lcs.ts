/**
 * A run of `count` consecutive tokens that are kept, ending just before `oldEnd` / `newEnd`. Runs
 * are chained back-to-front.
 */
export interface MatchRun {
  oldEnd: number;
  newEnd: number;
  count: number;
  previous: MatchRun | undefined;
}

/**
 * Finds a longest common subsequence of two sequences of token ids, where the ids are integers in
 * [0, idCount). For each old token it looks at the new tokens equal to it, and may also have to
 * scan 1 bit for every 32 new tokens. It never takes more than about oldLen * newLen / 32 steps,
 * however different the inputs are. That makes it far quicker than the Myers algorithm for inputs
 * with many differences, and far slower for long inputs with few differences and few distinct tokens.
 *
 * Let L(x, y) be the length of the longest common subsequence of the first x old and the first y
 * new tokens. We go through the old tokens one at a time, keeping in `row` one bit per new token:
 * bit y is 0 if L(x, y + 1) = L(x, y) + 1, and 1 if the two are equal. Hyyrö's formula ("Bit-parallel
 * LCS-length computation revisited", 2004) turns the row for x into the row for x + 1, 32 bits at a
 * time:
 *
 *     row = (row + (row & matches)) | (row & ~matches)
 *
 * where `matches` has a 1 for each new token equal to the current old one. A word can only change if
 * it contains a match or is carried into from the word below, so we visit just those words. A carry
 * also passes straight through any word that is all ones and has no matches. Those come in long
 * stretches, so `hasZero` keeps track of the other words to let us skip to the next one.
 *
 * There are usually many longest common subsequences. To pick the same one as the Myers loop in
 * base.ts, we walk back from the end and, wherever there is a choice, prefer an insertion to a
 * deletion and a deletion to a match. The walk needs every earlier row; we get them back by logging
 * each word we overwrite and then undoing the log. To bound the size of the log it is divided into
 * blocks: only the latest block is kept, along with a copy of the row at the start of each block,
 * from which the walk recomputes a block's log when it gets there.
 *
 * We also save work by ignoring matches that are too far off the diagonal to matter. If some common
 * subsequence has length n, then no longest one needs more than oldLen - n deletions or
 * newLen - n insertions, so old token x can only be matched with new tokens from
 * x - (oldLen - n) to x + (newLen - n). We get n from a first, quick pass that only looks at matches
 * in a narrow band. (Ignoring those matches can't affect the walk back: it only visits points on
 * longest common subsequences, where L comes out the same, and elsewhere L can only come out lower.)
 *
 * This is a generator so that the caller can do other things, or give up, between blocks.
 * `blockSize` is how many log entries to aim for in a block.
 */
export function* longestCommonSubsequence(
  oldIds: ArrayLike<number>,
  newIds: ArrayLike<number>,
  idCount: number,
  blockSize = 1 << 20
): Generator<undefined, MatchRun | undefined, undefined> {
  const oldLen = oldIds.length, newLen = newIds.length;
  const rowLen = (newLen + 31) >>> 5;

  // The `matches` bits for each id, as a list of the nonzero words. Those for `id` are at indices
  // firstMask[id] to firstMask[id + 1] - 1 of maskWord (the position in the row) and maskBits.
  const firstMask = new Int32Array(idCount + 1),
        lastWord = new Int32Array(idCount).fill(-1);
  for (let y = 0; y < newLen; y++) {
    const id = newIds[y];
    if (lastWord[id] !== y >>> 5) {
      lastWord[id] = y >>> 5;
      firstMask[id + 1]++;
    }
  }
  for (let id = 0; id < idCount; id++) {
    firstMask[id + 1] += firstMask[id];
  }
  const maskWord = new Int32Array(firstMask[idCount]),
        maskBits = new Int32Array(firstMask[idCount]),
        nextMask = firstMask.slice();
  lastWord.fill(-1);
  for (let y = 0; y < newLen; y++) {
    const id = newIds[y];
    if (lastWord[id] !== y >>> 5) {
      lastWord[id] = y >>> 5;
      maskWord[nextMask[id]++] = y >>> 5;
    }
    maskBits[nextMask[id] - 1] |= 1 << (y & 31);
  }

  let row = new Int32Array(rowLen).fill(-1);
  // One bit for each word of `row`: 1 if the word contains a zero, 0 if it is all ones.
  const hasZero = new Int32Array((rowLen + 31) >>> 5);

  // A block spans at least sqrt(oldLen) old tokens, so there are never more than about that many
  // copies of the row.
  const logCapacity = Math.min(
          oldLen * rowLen + 1,
          Math.max(blockSize, rowLen * Math.ceil(Math.sqrt(oldLen) + 1) + 1)
        ),
        logWord = new Int32Array(logCapacity),
        logBits = new Int32Array(logCapacity),
        // Where in the log the changes made by each old token begin.
        logStart = new Int32Array(oldLen + 1);
  let logLen = 0;

  function setWord(word: number, before: number, after: number) {
    logWord[logLen] = word;
    logBits[logLen] = before;
    // (Usually but unpredictably true, so advancing by 0 or 1 is quicker than branching.)
    logLen += +(after !== before);
    row[word] = after;
    if (after === -1) {
      hasZero[word >>> 5] &= ~(1 << (word & 31));
    } else {
      hasZero[word >>> 5] |= 1 << (word & 31);
    }
  }

  // Carries a 1 into `word`, given that there are no matches from there up to `end`. Returns whether
  // it is carried on into `end`.
  function carryUpTo(word: number, end: number): number {
    if (word >= end) {
      return 1;
    }
    let i = word >>> 5, bits = hasZero[i] & (-1 << (word & 31));
    while (!bits) {
      if (++i << 5 >= end) {
        return 1;
      }
      bits = hasZero[i];
    }
    word = (i << 5) + 31 - Math.clz32(bits & -bits);
    if (word >= end) {
      return 1;
    }
    setWord(word, row[word], row[word] | (row[word] + 1));
    return 0;
  }

  // The most deletions and insertions to allow for: old token x is only matched with new tokens from
  // x - maxDeletions to x + maxInsertions (give or take a few, as we go by whole words).
  const bandWidth = Math.ceil(newLen / 64);
  let maxDeletions = Math.max(oldLen - newLen, 0) + bandWidth,
      maxInsertions = Math.max(newLen - oldLen, 0) + bandWidth;

  // Advances `row` from old token `x` as far as `end`, or until the log might overflow. Returns the
  // old token reached.
  function advance(x: number, end: number): number {
    logLen = 0;
    // The first of each id's masks that isn't below the band. This only ever goes up.
    nextMask.set(firstMask);
    for (; x < end && logLen + rowLen < logCapacity; x++) {
      logStart[x] = logLen;
      const id = oldIds[x],
            minWord = (x - maxDeletions) >> 5,
            maxWord = (x + maxInsertions) >> 5,
            maskEnd = firstMask[id + 1];
      let mask = nextMask[id];
      while (mask < maskEnd && maskWord[mask] < minWord) {
        mask++;
      }
      nextMask[id] = mask;
      let word = 0, carry = 0;
      for (; mask < maskEnd && maskWord[mask] <= maxWord; mask++) {
        if (carry) {
          carry = carryUpTo(word, maskWord[mask]);
        }
        word = maskWord[mask];
        const matches = maskBits[mask],
              before = row[word],
              addend = before & matches,
              sum = (before + addend + carry) | 0;
        setWord(word, before, sum | (before & ~matches));
        carry = (addend | (before & ~sum)) >>> 31;
        word++;
      }
      if (carry) {
        // There's no need to look above the band: the words there are still all ones.
        carryUpTo(word, Math.min(maxWord + 1, rowLen));
      }
    }
    logStart[x] = logLen;
    return x;
  }

  // The first pass, to find a common subsequence that is hopefully not much shorter than the longest.
  for (let x = 0; x < oldLen;) {
    x = advance(x, oldLen);
    yield;
  }
  let length = 0;
  for (let word = 0; word < rowLen; word++) {
    for (let zeros = ~row[word]; zeros; zeros &= zeros - 1) {
      length++;
    }
  }
  maxDeletions = oldLen - length;
  maxInsertions = newLen - length;

  // The second pass, to find a longest one.
  row.fill(-1);
  hasZero.fill(0);
  const blocks: {start: number, row: Int32Array<ArrayBuffer>}[] = [];
  for (let x = 0; x < oldLen;) {
    if (x) {
      yield;
    }
    blocks.push({start: x, row: row.slice()});
    x = advance(x, oldLen);
  }

  // Now walk back, collecting runs of matches in reverse order.
  const runs: MatchRun[] = [];
  let x = oldLen, y = newLen;
  while (blocks.length && y) {
    const block = blocks.pop()!;
    if (x < oldLen) {
      yield;
      row = block.row;
      hasZero.fill(0);
      for (let word = 0; word < rowLen; word++) {
        if (row[word] !== -1) {
          hasZero[word >>> 5] |= 1 << (word & 31);
        }
      }
      advance(block.start, x);
    }
    while (x > block.start && y) {
      const word = (y - 1) >>> 5, bit = 1 << (y - 1);
      if (row[word] & bit) {
        y--; // Insertion
        continue;
      }
      // Go back to the row before old token x - 1
      for (let i = logStart[x - 1]; i < logStart[x]; i++) {
        row[logWord[i]] = logBits[i];
      }
      if (row[word] & bit) {
        const run = runs[runs.length - 1];
        if (run && run.oldEnd - run.count === x && run.newEnd - run.count === y) {
          run.count++;
        } else {
          runs.push({oldEnd: x, newEnd: y, count: 1, previous: undefined});
        }
        y--;
      } // else deletion
      x--;
    }
  }

  for (let i = 1; i < runs.length; i++) {
    runs[i - 1].previous = runs[i];
  }
  return runs[0];
}
