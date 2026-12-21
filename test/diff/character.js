import {diffChars} from '../../libesm/diff/character.js';
import {convertChangesToXML} from '../../libesm/convert/xml.js';

import {expect} from 'chai';

describe('diff/character', function() {
  describe('#diffChars', function() {
    it('Should diff chars', function() {
      const diffResult = diffChars('Old Value.', 'New ValueMoreData.');
      expect(convertChangesToXML(diffResult)).to.equal('<del>Old</del><ins>New</ins> Value<ins>MoreData</ins>.');
    });

    it('reinstates the common prefix before discarded tokens in both output modes', function() {
      expect(diffChars('abXcd', 'abYcd')).to.deep.equal([
        {value: 'ab', count: 2, added: false, removed: false},
        {value: 'X', count: 1, added: false, removed: true},
        {value: 'Y', count: 1, added: true, removed: false},
        {value: 'cd', count: 2, added: false, removed: false}
      ]);
      expect(diffChars('abXcd', 'abYcd', {oneChangePerToken: true})).to.deep.equal([
        {value: 'a', count: 1, added: false, removed: false},
        {value: 'b', count: 1, added: false, removed: false},
        {value: 'X', count: 1, added: false, removed: true},
        {value: 'Y', count: 1, added: true, removed: false},
        {value: 'c', count: 1, added: false, removed: false},
        {value: 'd', count: 1, added: false, removed: false}
      ]);
    });

    describe('maxEditLength option', function() {
      it('counts all edits against the limit (including common prefixes and unique-to-one-side tokens)', function() {
        expect(diffChars('a', 'b', {maxEditLength: 1})).to.be.undefined;
        expect(diffChars('a', 'b', {maxEditLength: 2})).to.deep.equal(diffChars('a', 'b'));
        expect(diffChars('aXbc', 'aYcb', {maxEditLength: 3})).to.be.undefined;
        expect(diffChars('aXbc', 'aYcb', {maxEditLength: 4})).to.deep.equal(diffChars('aXbc', 'aYcb'));
      });

      it('applies the limit even in the case where all tokens are unique to one side or the other', function() {
        // (Motivation: to confirm that our optimization whereby we drop tokens unique to either
        // the old or new text before running the diffing algorithm does not result in bypassing
        // the maxEditLength parameter.)
        expect(diffChars('xxx', 'yyy', { maxEditLength: 2 })).to.be.undefined;
      });

      it('always fails when maxEditLength is negative', function() {
        expect(diffChars('xxx', 'xxx', { maxEditLength: -1 })).to.be.undefined;
      });
    });

    describe('oneChangePerToken option', function() {
      it('emits one change per character', function() {
        const diffResult = diffChars('Old Value.', 'New ValueMoreData.', {oneChangePerToken: true});
        expect(diffResult.length).to.equal(21);
        expect(convertChangesToXML(diffResult)).to.equal('<del>O</del><del>l</del><del>d</del><ins>N</ins><ins>e</ins><ins>w</ins> Value<ins>M</ins><ins>o</ins><ins>r</ins><ins>e</ins><ins>D</ins><ins>a</ins><ins>t</ins><ins>a</ins>.');
      });

      it('correctly handles the case where the texts are identical', function() {
        const diffResult = diffChars('foo bar baz qux', 'foo bar baz qux', {oneChangePerToken: true});
        expect(diffResult).to.deep.equal(
          ['f', 'o', 'o', ' ', 'b', 'a', 'r', ' ', 'b', 'a', 'z', ' ', 'q', 'u', 'x'].map(
            char => ({value: char, count: 1, added: false, removed: false})
          )
        );
      });
    });

    describe('handling of empty strings', function() {
      it('should emit insertions only when the old text is empty', function() {
        const diffResult = diffChars('', 'bla');
        expect(diffResult).to.deep.equal(
          [
            { value: 'bla', count: 3, added: true, removed: false }
          ]
        );
      });

      it('should emit deletions only when the new text is empty', function() {
        const diffResult = diffChars('bla', '');
        expect(diffResult).to.deep.equal(
          [
            { value: 'bla', count: 3, added: false, removed: true }
          ]
        );
      });

      it('should emit an empty change list when both texts are empty strings', function() {
        const diffResult = diffChars('', '');
        expect(diffResult).to.deep.equal([]);
      });
    });

    it('should treat a code point that consists of two UTF-16 code units as a single character, not two', function() {
      const diffResult = diffChars('𝟘𝟙𝟚𝟛', '𝟘𝟙𝟚𝟜𝟝𝟞');
      expect(diffResult.length).to.equal(3);
      expect(diffResult[2].count).to.equal(3);
      expect(convertChangesToXML(diffResult)).to.equal('𝟘𝟙𝟚<del>𝟛</del><ins>𝟜𝟝𝟞</ins>');
    });

    describe('case insensitivity', function() {
      it("is considered when there's no difference", function() {
        const diffResult = diffChars('New Value.', 'New value.', {ignoreCase: true});
        expect(convertChangesToXML(diffResult)).to.equal('New value.');
      });

      it("is considered when there's a difference", function() {
        const diffResult = diffChars('New Values.', 'New value.', {ignoreCase: true});
        expect(convertChangesToXML(diffResult)).to.equal('New value<del>s</del>.');
      });

      it('is applied before tokens are passed to a comparator', function() {
        const seen = [];
        diffChars('A', 'b', {ignoreCase: true, comparator: (left, right) => {
          seen.push(left + right);
          return left === right;
        }});
        expect(seen).to.eql(['ab']);
      });
    });
  });

  describe('async mode', function() {
    it('should return undefined when called in async mode', function() {
      expect(diffChars('whatever', 'whatever', {callback: () => {}})).to.be.undefined;
      expect(diffChars('whatever', 'whatever else', {callback: () => {}})).to.be.undefined;
    });

    // No common prefix, and both tokens occur on both sides, so the discard-unique-tokens
    // optimization cannot shorten the diff. The short old text keeps each iteration cheap.
    const oldText = 'ba';
    const newText = 'ab' + 'b'.repeat(999);

    it('should not wait for a timer between iterations in async mode', function(done) {
      // The edit distance is 1001, so waiting for setTimeout between iterations used to take
      // at least 1s in Node and 4s in browsers, due to timer clamping.
      const start = Date.now();
      diffChars(oldText, newText, function(diffResult) {
        expect(diffResult).to.have.length(3);
        expect(Date.now() - start).to.be.below(500);
        done();
      });
    });

    it('does not starve timers while it runs', function(done) {
      // Confirm that we're actually yielding control back to the event loop in a way that allows
      // other stuff to run - that is after all the point of async mode!
      let ticks = 0;
      let comparisons = 0;
      const interval = setInterval(() => { ticks++; }, 1);
      diffChars(oldText, newText, {
        comparator: (left, right) => {
          // These tokens are compared repeatedly across separate edit-length iterations.
          // Slow every tenth such comparison so the test runs long enough even on fast machines.
          if (left === 'a' && right === 'b' && ++comparisons % 10 === 0) {
            const start = Date.now();
            while (Date.now() < start + 1) {
              // Do nothing
            }
          }
          return left === right;
        },
        callback: () => {
          clearInterval(interval);
          expect(comparisons).to.be.at.least(100);
          expect(ticks).to.be.at.least(10);
          done();
        }
      });
    });

    it('should not be susceptible to race conditions in async mode when called with different options', function(done) {
      // (regression test for https://github.com/kpdecker/jsdiff/issues/477)
      diffChars('wibblywobbly', 'WIBBLYWOBBLY', {ignoreCase: false, callback: (diffResult) => {
        expect(convertChangesToXML(diffResult)).to.equal('<del>wibblywobbly</del><ins>WIBBLYWOBBLY</ins>');
        done();
      }});

      // Historically, doing this while async execution of the previous
      // diffChars call was ongoing would overwrite this.options and make the
      // ongoing diff become case-insensitive partway through execution.
      diffChars('whatever', 'whatever', {ignoreCase: true});
      diffChars('whatever', 'whatever', {ignoreCase: true, callback: () => {}});
    });

    it('calls the callback in async mode asynchronously even when the diff is trivial', function(done) {
      // We try 3 scenarios here: empty string vs empty string, identical non-empty strings, and
      // strings with no common tokens.
      let callback1Called = false;
      diffChars('', '', {
        callback: function(result) {
          callback1Called = true;
          expect(result).to.eql([]);
          let callback2Called = false;
          diffChars('abc', 'abc', {
            callback: function(result) {
              callback2Called = true;
              expect(convertChangesToXML(result)).to.equal('abc');
              let callback3Called = false;
              diffChars('x', 'y', {
                callback: function(result) {
                  callback3Called = true;
                  expect(convertChangesToXML(result)).to.equal('<del>x</del><ins>y</ins>');
                  done();
                }
              });
              expect(callback3Called).to.equal(false);
            }
          });
          expect(callback2Called).to.equal(false);
        }
      });
      expect(callback1Called).to.equal(false);
    });
  });
});
