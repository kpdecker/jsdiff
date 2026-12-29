import {longestCommonSubsequence} from '../../libesm/util/lcs.js';

import {expect} from 'chai';

// A small deterministic random number generator, so that failures can be reproduced
function createRandom(seed) {
  return function(max) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return Math.floor(seed / 0x80000000 * max);
  };
}

function randomIds(random, length, idCount) {
  return Array.from({length}, () => random(idCount));
}

// Returns the pairs of indices matched, in order
function findMatches(oldIds, newIds, idCount, blockSize) {
  const search = longestCommonSubsequence(oldIds, newIds, idCount, blockSize);
  let result;
  do {
    result = search.next();
  } while (!result.done);
  const matches = [];
  for (let run = result.value; run; run = run.previous) {
    for (let i = 1; i <= run.count; i++) {
      matches.push([run.oldEnd - i, run.newEnd - i]);
    }
  }
  return matches.reverse();
}

// The textbook algorithm, with the same preferences: insertion, then deletion, then match
function findMatchesSlowly(oldIds, newIds) {
  const lengths = [new Int32Array(newIds.length + 1)];
  for (let x = 1; x <= oldIds.length; x++) {
    lengths.push(new Int32Array(newIds.length + 1));
    for (let y = 1; y <= newIds.length; y++) {
      lengths[x][y] = oldIds[x - 1] === newIds[y - 1]
        ? lengths[x - 1][y - 1] + 1
        : Math.max(lengths[x - 1][y], lengths[x][y - 1]);
    }
  }
  const matches = [];
  let x = oldIds.length, y = newIds.length;
  while (x && y) {
    if (lengths[x][y - 1] === lengths[x][y]) {
      y--;
    } else if (lengths[x - 1][y] === lengths[x][y]) {
      x--;
    } else {
      matches.push([--x, --y]);
    }
  }
  return matches.reverse();
}

describe('util/lcs', function() {
  describe('#longestCommonSubsequence', function() {
    it('handles empty inputs and inputs with nothing in common', function() {
      expect(findMatches([], [], 0)).to.eql([]);
      expect(findMatches([0], [], 1)).to.eql([]);
      expect(findMatches([], [0], 1)).to.eql([]);
      expect(findMatches([0, 0], [1, 1, 1], 2)).to.eql([]);
    });

    it('finds the same matches as the textbook algorithm', function() {
      const random = createRandom(1);
      for (let i = 0; i < 300; i++) {
        const idCount = [1, 2, 5, 30, 200][i % 5];
        const oldIds = randomIds(random, random(200), idCount);
        const newIds = randomIds(random, random(200), idCount);
        expect(findMatches(oldIds, newIds, idCount)).to.eql(findMatchesSlowly(oldIds, newIds));
      }
    });

    it('finds the same matches when a large part has moved', function() {
      const random = createRandom(2);
      const oldIds = randomIds(random, 1500, 300);
      const newIds = [...oldIds.slice(900), ...oldIds.slice(0, 900)];
      expect(findMatches(oldIds, newIds, 300)).to.eql(findMatchesSlowly(oldIds, newIds));
    });

    it('finds the same matches when it has to work in several blocks', function() {
      const random = createRandom(3);
      const oldIds = randomIds(random, 1000, 4);
      const newIds = randomIds(random, 1000, 4);

      const search = longestCommonSubsequence(oldIds, newIds, 4, 1);
      let yields = 0;
      while (!search.next().done) {
        yields++;
      }
      expect(yields).to.be.greaterThan(10);

      expect(findMatches(oldIds, newIds, 4, 1)).to.eql(findMatchesSlowly(oldIds, newIds));

      for (const [oldLen, newLen, idCount] of [[300, 2100, 30], [1100, 1300, 60], [2100, 300, 200]]) {
        const oldIds = randomIds(random, oldLen, idCount);
        const newIds = randomIds(random, newLen, idCount);
        expect(findMatches(oldIds, newIds, idCount, 1)).to.eql(findMatchesSlowly(oldIds, newIds));
      }
    });
  });
});
