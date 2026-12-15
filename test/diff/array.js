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

    // TODO: Remove this describe block
    describe('discarding tokens that cannot match', function() {
      const ArrayDiff = arrayDiff.constructor;

      // A comparator disables the optimization, giving us the same Myers algorithm as a reference.
      function unoptimized(diff, oldTokens, newTokens, options = {}) {
        return diff.diff(oldTokens, newTokens, {...options, comparator: (left, right) => left === right});
      }

      // Inspect the actual input to the Myers loop without overriding equals (which would disable
      // the optimization). Use a separate instance so concurrent diffs cannot affect the spy.
      function observeSkeleton(diff) {
        const extractCommon = diff.extractCommon;
        let skeleton;
        diff.extractCommon = function(path, newTokens, oldTokens, k, options) {
          if (!skeleton) {
            skeleton = {oldTokens: oldTokens.slice(), newTokens: newTokens.slice()};
          }
          return extractCommon.call(this, path, newTokens, oldTokens, k, options);
        };
        return () => skeleton;
      }

      function expectTokens(actual, expected) {
        expect(actual).to.have.length(expected.length);
        expected.forEach((token, i) => expect(actual[i]).to.equal(token));
      }

      // Compare token values by identity as well as component flags and counts. Deep equality alone
      // would miss a wrong choice between two distinct objects with the same properties.
      function expectSameChanges(actual, expected) {
        if (expected === undefined) {
          expect(actual).to.be.undefined;
          return;
        }
        expect(actual).to.have.length(expected.length);
        expected.forEach((change, i) => {
          expect(actual[i]).to.include({count: change.count, added: change.added, removed: change.removed});
          expect(actual[i].value).to.have.length(change.value.length);
          change.value.forEach((token, j) => expect(Object.is(actual[i].value[j], token)).to.equal(true));
        });
      }

      async function runAsync(start) {
        let synchronous = true, calledSynchronously;
        const result = await new Promise(resolve => {
          const returned = start(value => {
            calledSynchronously = synchronous;
            resolve(value);
          });
          expect(returned).to.be.undefined;
          synchronous = false;
        });
        expect(calledSynchronously).to.equal(false);
        return result;
      }

      function checkDiff(oldTokens, newTokens, expectedOldSkeleton, expectedNewSkeleton, options = {}) {
        const expected = unoptimized(new ArrayDiff(), oldTokens, newTokens, options);
        const diff = new ArrayDiff();
        const getSkeleton = observeSkeleton(diff);
        const actual = diff.diff(oldTokens, newTokens, options);
        expectSameChanges(actual, expected);
        expectSameChanges(diffArrays(oldTokens, newTokens, options), expected);
        const skeleton = getSkeleton();
        expect(skeleton).not.to.be.undefined;
        expectTokens(skeleton.oldTokens, expectedOldSkeleton);
        expectTokens(skeleton.newTokens, expectedNewSkeleton);
        return actual;
      }

      it('handles mixed types, symbols, undefined and null after normalization', function() {
        const sharedSymbol = Symbol('shared'), oldSymbol = Symbol('same'), newSymbol = Symbol('same');
        const sharedObject = {};
        function sharedFunction() {}
        checkDiff(
          ['PREFIX', oldSymbol, null, undefined, sharedObject, 1, 1n, sharedFunction, false, '', -0, sharedSymbol, 'CASE'],
          ['prefix', newSymbol, null, undefined, sharedObject, '1', 1n, sharedFunction, false, '', 0, sharedSymbol, 'case'],
          [null, undefined, sharedObject, 1n, sharedFunction, false, '', -0, sharedSymbol, 'case'],
          [null, undefined, sharedObject, 1n, sharedFunction, false, '', 0, sharedSymbol, 'case'],
          {ignoreCase: true, oneChangePerToken: true}
        );
      });

      it('uses normalized values, including non-strings and NaN, rather than original tokens', function() {
        const shared = {}, symbol = Symbol('normalized');
        const normalized = new Map([
          ['prefix', 7], ['old-only', {}], ['new-only', {}], ['left', shared], ['right', shared],
          ['old-nan', NaN], ['new-nan', NaN], ['old-zero', -0], ['new-zero', 0], ['last', symbol]
        ]);
        class NormalizingArrayDiff extends ArrayDiff {
          normalizeToken(token, options) {
            return normalized.get(super.normalizeToken(token, options));
          }
        }
        const oldTokens = ['PREFIX', 'old-only', 'left', 'old-nan', 'old-zero', 'last'];
        const newTokens = ['prefix', 'new-only', 'right', 'new-nan', 'new-zero', 'last'];
        const options = {ignoreCase: true};
        const reference = unoptimized(new NormalizingArrayDiff(), oldTokens, newTokens, options);
        const diff = new NormalizingArrayDiff();
        const getSkeleton = observeSkeleton(diff);
        const actual = diff.diff(oldTokens, newTokens, options);
        expectSameChanges(actual, reference);
        expectTokens(getSkeleton().oldTokens, [shared, -0, symbol]);
        expectTokens(getSkeleton().newTokens, [shared, 0, symbol]);
      });

      it('does not discard tokens that a custom comparator or equals override can match', function() {
        const oldObject = {id: 1}, newObject = {id: 1};
        const oldTokens = [oldObject, 10], newTokens = [newObject, 10];
        function equals(left, right) {
          return left === right || (typeof left === 'object' && typeof right === 'object' && left.id === right.id);
        }
        class CustomEqualsArrayDiff extends ArrayDiff {
          equals(left, right) {
            return equals(left, right);
          }
        }
        for (const [diff, options] of [
          [new ArrayDiff(), {comparator: equals}],
          [new CustomEqualsArrayDiff(), {}]
        ]) {
          const getSkeleton = observeSkeleton(diff);
          const result = diff.diff(oldTokens, newTokens, options);
          expectSameChanges(result, [{count: 2, value: newTokens, added: false, removed: false}]);
          expectTokens(getSkeleton().oldTokens, oldTokens);
          expectTokens(getSkeleton().newTokens, newTokens);
        }
      });

      it('allows a custom comparator to match NaN', function() {
        expectSameChanges(diffArrays([NaN], [NaN], {comparator: Object.is}), [
          {count: 1, value: [NaN], added: false, removed: false}
        ]);
      });

      it('counts discarded tokens and skeleton edits against maxEditLength', function() {
        const oldTokens = [NaN, 1, 2, NaN, 3];
        const newTokens = [NaN, 2, 1, NaN, 3];
        const referenceDiff = new ArrayDiff();
        const reference = unoptimized(referenceDiff, oldTokens, newTokens);
        expect(reference.filter(change => change.added || change.removed)
          .reduce((count, change) => count + change.count, 0)).to.equal(6);
        for (const maxEditLength of [0, 3, 4, 5, 6, 7]) {
          const options = {maxEditLength};
          const expected = unoptimized(referenceDiff, oldTokens, newTokens, options);
          expectSameChanges(diffArrays(oldTokens, newTokens, options), expected);
          if (maxEditLength < 6) {
            expect(expected).to.be.undefined;
          } else {
            expectSameChanges(expected, reference);
          }
        }
        checkDiff(oldTokens, newTokens, [1, 2, 3], [2, 1, 3], {maxEditLength: 6});
      });

      it('preserves results and edit limits in async mode while pruning', async function() {
        const oldTokens = [NaN, 1, 2, NaN, 3];
        const newTokens = [NaN, 2, 1, NaN, 3];
        for (const maxEditLength of [3, 5, 6]) {
          const options = {maxEditLength};
          const expected = unoptimized(new ArrayDiff(), oldTokens, newTokens, options);
          const diff = new ArrayDiff();
          const getSkeleton = observeSkeleton(diff);
          const actual = await runAsync(callback => diff.diff(oldTokens, newTokens, {...options, callback}));
          expectSameChanges(actual, expected);
          const publicResult = await runAsync(callback => diffArrays(oldTokens, newTokens, {...options, callback}));
          expectSameChanges(publicResult, expected);
          if (maxEditLength >= 5) {
            expectTokens(getSkeleton().oldTokens, [1, 2, 3]);
            expectTokens(getSkeleton().newTokens, [2, 1, 3]);
          }
        }
      });

      it('handles an all-discarded NaN diff asynchronously at the edit limit', async function() {
        for (const maxEditLength of [1, 2]) {
          const options = {maxEditLength};
          const expected = unoptimized(new ArrayDiff(), [NaN], [NaN], options);
          const diff = new ArrayDiff();
          const getSkeleton = observeSkeleton(diff);
          const actual = await runAsync(callback => diff.diff([NaN], [NaN], {...options, callback}));
          expectSameChanges(actual, expected);
          const publicResult = await runAsync(callback => diffArrays([NaN], [NaN], {...options, callback}));
          expectSameChanges(publicResult, expected);
          if (maxEditLength === 2) {
            expectTokens(getSkeleton().oldTokens, []);
            expectTokens(getSkeleton().newTokens, []);
          }
        }
      });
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
