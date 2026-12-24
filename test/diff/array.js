import {arrayDiff, diffArrays} from '../../libesm/diff/array.js';

import {expect} from 'chai';

describe('diff/array', function() {
  describe('#diffArrays', function() {
    it('should diff arrays', function() {
      const a = {a: 0}, b = {b: 1}, c = {c: 2};
      const diffResult = diffArrays([a, b, c], [a, c, b]);
      expect(diffResult).to.deep.equals([
          {count: 1, value: [a], removed: false, added: false},
          {count: 1, value: [b], removed: true, added: false},
          {count: 1, value: [c], removed: false, added: false},
          {count: 1, value: [b], removed: false, added: true}
      ]);
    });
    it('should diff falsey values', function() {
      const a = false;
      const b = 0;
      const c = '';
      // Example sequences from Myers 1986
      const arrayA = [a, b, c, a, b, b, a];
      const arrayB = [c, b, a, b, a, c];
      const diffResult = diffArrays(arrayA, arrayB);
      expect(diffResult).to.deep.equals([
        {count: 2, value: [a, b], removed: true, added: false},
        {count: 1, value: [c], removed: false, added: false},
        {count: 1, value: [b], removed: false, added: true},
        {count: 2, value: [a, b], removed: false, added: false},
        {count: 1, value: [b], removed: true, added: false},
        {count: 1, value: [a], removed: false, added: false},
        {count: 1, value: [c], removed: false, added: true}
      ]);
    });

    describe('default equality semantics', function() {
      // These semantics exist simply because they are what `===` does and we use `===`. There is
      // no profound reason a priori that this should be our notion of equality; it is just the
      // natural consequence of using the simplest tool the language gives us. Nonetheless, it is
      // worth having a regression test, just to alert us if we ever change any of this.

      it('always considers NaNs to be insertions or deletions', function() {
        expect(diffArrays(
          [NaN, 1, NaN, 2, NaN], [NaN, 100, NaN, 200, NaN]
        )).to.eql([
          {
            value: [NaN, 1, NaN, 2, NaN],
            count: 5,
            removed: true,
            added: false
          },
          {
            value: [NaN, 100, NaN, 200, NaN],
            count: 5,
            removed: false,
            added: true
          }
        ]);
      });

      it('uses object identity, not structural equality', function() {
        expect(diffArrays(
          [{ a: 1 }], [{ a: 1 }]
        )).to.eql([
          {
            value: [{ a: 1 }],
            count: 1,
            removed: true,
            added: false
          },
          {
            value: [{ a: 1 }],
            count: 1,
            removed: false,
            added: true
          }
        ]);
      });

      it('treats 0 and -0 as equal', function() {
        expect(diffArrays(
          [0, 11, -0, 12, 13, -0],
          [-0, 21, 0, 22, 13, 0]
        )).to.eql([
          {
            value: [-0],
            count: 1,
            removed: false,
            added: false
          },
          {
            value: [11],
            count: 1,
            removed: true,
            added: false
          },
          {
            value: [21],
            count: 1,
            removed: false,
            added: true
          },
          {
            value: [0],
            count: 1,
            removed: false,
            added: false
          },
          {
            value: [12],
            count: 1,
            removed: true,
            added: false
          },
          {
            value: [22],
            count: 1,
            removed: false,
            added: true
          },
          {
            value: [13, 0],
            count: 2,
            removed: false,
            added: false
          }
        ]);
      });
    });

    it('supports overriding normalizeToken in subclasses', function() {
      class TrimDiff extends arrayDiff.constructor {
        normalizeToken(token, options) {
          const normalized = super.normalizeToken(token, options);
          if (Object.is(normalized, -0)) {
            // Motivation: test that our common-prefix-stripping logic won't
            // mishandle the 0 and -0 in the arrays below, which would NORMALLY
            // be considered equal but aren't due to this:
            return '-0';
          }
          return typeof normalized === 'string' ? normalized.trim() : normalized;
        }
      }

      const result = new TrimDiff().diff(
        [0, ' FIRST ', 'OLD', ' Shared '],
        [-0, 'first', 'NEW', 'shared'],
        {ignoreCase: true}
      );
      expect(result).to.eql([
        {value: [0], count: 1, removed: true, added: false},
        {value: [-0], count: 1, removed: false, added: true},
        {value: ['first'], count: 1, removed: false, added: false},
        {value: ['OLD'], count: 1, removed: true, added: false},
        {value: ['NEW'], count: 1, removed: false, added: true},
        {value: ['shared'], count: 1, removed: false, added: false}
      ]);
    });

    it('handles common prefixes, NaNs, and unique-to-one-side tokens properly when a comparator is passed', function() {
      // Motivation: ensure our various optimizations in buildDiscardPlan don't fire in cases
      // where a custom comparator makes them unsound
      function comparator(left, right) {
        if (left === 'prefix' && right === 'prefix') {
          return false;
        }
        return Object.is(left, right) || (
          left === 'X' && right === 'Y'
        );
      }
      expect(diffArrays(
        ['prefix', 'X', NaN, 'removed'],
        ['prefix', 'Y', NaN, 'added'],
        {comparator}
      )).to.eql([
        {value: ['prefix'], count: 1, removed: true, added: false},
        {value: ['prefix'], count: 1, removed: false, added: true},
        {value: ['Y', NaN], count: 2, removed: false, added: false},
        {value: ['removed'], count: 1, removed: true, added: false},
        {value: ['added'], count: 1, removed: false, added: true}
      ]);
    });

    describe('anti-aliasing', function() {
      // Test apparent contract that no chunk value is ever an input argument.
      const value = [0, 1, 2];
      const expected = [
        {count: value.length, value: value, removed: false, added: false}
      ];

      const input = value.slice();
      const diffResult = diffArrays(input, input);
      it('returns correct deep result for identical inputs', function() {
        expect(diffResult).to.deep.equals(expected);
      });
      it('does not return the input array', function() {
        expect(diffResult[0].value).to.not.equal(input);
      });

      const input1 = value.slice();
      const input2 = value.slice();
      const diffResult2 = diffArrays(input1, input2);
      it('returns correct deep result for equivalent inputs', function() {
        expect(diffResult2).to.deep.equals(expected);
      });
      it('does not return the first input array', function() {
        expect(diffResult2[0].value).to.not.equal(input1);
      });
      it('does not return the second input array', function() {
        expect(diffResult2[0].value).to.not.equal(input2);
      });
    });
    it('should not throw on non-string items when passed ignoreCase', function() {
      const a = {a: 0}, b = {a: 1}, c = {a: 2};
      expect(diffArrays([a, b], [a, b], { ignoreCase: true })).to.deep.equals([
          {count: 2, value: [a, b], removed: false, added: false}
      ]);
      expect(diffArrays([a, b], [a, c], { ignoreCase: true })).to.deep.equals([
          {count: 1, value: [a], removed: false, added: false},
          {count: 1, value: [b], removed: true, added: false},
          {count: 1, value: [c], removed: false, added: true}
      ]);
    });
    it('should diff arrays with comparator', function() {
      const a = {a: 0}, b = {a: 1}, c = {a: 2}, d = {a: 3};
      function comparator(left, right) {
        return left.a === right.a;
      }
      const diffResult = diffArrays([a, b, c], [a, b, d], { comparator: comparator });
      expect(diffResult).to.deep.equals([
          {count: 2, value: [a, b], removed: false, added: false},
          {count: 1, value: [c], removed: true, added: false},
          {count: 1, value: [d], removed: false, added: true}
      ]);
    });
    it('should pass old/new tokens as the left/right comparator args respectively', function() {
      diffArrays(
        ['a', 'b', 'c'],
        ['x', 'y', 'z'],
        {
          comparator: function(left, right) {
            expect(left).to.be.oneOf(['a', 'b', 'c']);
            expect(right).to.be.oneOf(['x', 'y', 'z']);
            return left === right;
          }
        }
      );
    });
    it('should compare each pair of items at most once and rely on the first answer', function() {
      // This comparator only lets each item match once, so asking it again gives another answer.
      const matched = new Set();
      let calls = 0;
      function comparator(left, right) {
        calls++;
        if (left !== right || matched.has(left)) {
          return false;
        }
        matched.add(left);
        return true;
      }
      expect(diffArrays([1, 2], [1, 2, 3], {comparator})).to.deep.equals([
          {count: 2, value: [1, 2], removed: false, added: false},
          {count: 1, value: [3], removed: false, added: true}
      ]);
      expect(calls).to.equal(2);
    });
    it('should find a minimal diff between long arrays with few items in common', function() {
      // Deterministic pseudo-random arrays, so that the shortest edit script is hundreds of edits
      let seed = 1;
      function randomArray(length) {
        return Array.from({length}, () => {
          seed = seed * 48271 % 2147483647;
          return seed % 50;
        });
      }
      const oldArr = randomArray(700), newArr = randomArray(800);

      // Length of the longest common subsequence, by dynamic programming
      let row = new Array(newArr.length + 1).fill(0);
      for (const oldItem of oldArr) {
        const nextRow = [0];
        newArr.forEach((newItem, i) => {
          nextRow.push(oldItem === newItem ? row[i] + 1 : Math.max(row[i + 1], nextRow[i]));
        });
        row = nextRow;
      }

      for (const options of [{}, {comparator: (left, right) => left === right}]) {
        const diffResult = diffArrays(oldArr, newArr, options);
        const kept = diffResult.filter(change => !change.added && !change.removed);
        expect(diffResult.filter(change => !change.added).flatMap(change => change.value)).to.deep.equal(oldArr);
        expect(diffResult.filter(change => !change.removed).flatMap(change => change.value)).to.deep.equal(newArr);
        expect(kept.reduce((sum, change) => sum + change.count, 0)).to.equal(row[newArr.length]);
      }
    });
    it('should terminate early if execution time exceeds `timeout` ms', function() {
      // To test this, we also pass a comparator that hot sleeps as a way to
      // artificially slow down execution so we reach the timeout.
      function comparator(left, right) {
        const start = Date.now();
        // Hot-sleep for 10ms
        while (Date.now() < start + 10) {
          // Do nothing
        }
        return left === right;
      }

      // It will require 14 comparisons (140ms) to diff these arrays:
      const arr1 = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
      const arr2 = ['a', 'b', 'c', 'd', 'x', 'y', 'z'];

      // So with a timeout of 50ms, we are guaranteed failure:
      expect(diffArrays(arr1, arr2, {comparator, timeout: 50})).to.be.undefined;

      // But with a longer timeout, we expect success:
      expect(diffArrays(arr1, arr2, {comparator, timeout: 1000})).not.to.be.undefined;
    });
  });
});
