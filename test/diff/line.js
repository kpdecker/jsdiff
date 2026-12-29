import {diffLines, diffTrimmedLines, tokenize} from '../../libesm/diff/line.js';
import {convertChangesToXML} from '../../libesm/convert/xml.js';

import {expect} from 'chai';

describe('diff/line', function() {
  // Line Diff
  describe('#diffLines', function() {
    it('should diff lines', function() {
      const diffResult = diffLines(
        'line\nold value\nline',
        'line\nnew value\nline');
      expect(convertChangesToXML(diffResult)).to.equal('line\n<del>old value\n</del><ins>new value\n</ins>line');
    });
    it('should treat identical lines as equal', function() {
      const diffResult = diffLines(
        'line\nvalue\nline',
        'line\nvalue\nline');
      expect(convertChangesToXML(diffResult)).to.equal('line\nvalue\nline');
    });

    it('should handle leading and trailing whitespace', function() {
      const diffResult = diffLines(
        'line\nvalue \nline',
        'line\nvalue\nline');
      expect(convertChangesToXML(diffResult)).to.equal('line\n<del>value \n</del><ins>value\n</ins>line');
    });

    it('should handle windows line endings', function() {
      const diffResult = diffLines(
        'line\r\nold value \r\nline',
        'line\r\nnew value\r\nline');
      expect(convertChangesToXML(diffResult)).to.equal('line\r\n<del>old value \r\n</del><ins>new value\r\n</ins>line');
    });

    it('should handle empty lines', function() {
      const diffResult = diffLines(
        'line\n\nold value \n\nline',
        'line\n\nnew value\n\nline');
      expect(convertChangesToXML(diffResult)).to.equal('line\n\n<del>old value \n</del><ins>new value\n</ins>\nline');
    });

    it('should handle empty input', function() {
      const diffResult = diffLines(
        'line\n\nold value \n\nline',
        '');
      expect(convertChangesToXML(diffResult)).to.equal('<del>line\n\nold value \n\nline</del>');
    });

    it('should tokenize each line together with its line break', function() {
      expect(tokenize('', {})).to.deep.equal([]);
      expect(tokenize('\n\n', {})).to.deep.equal(['\n', '\n']);
      expect(tokenize('a\nb', {})).to.deep.equal(['a\n', 'b']);
      expect(tokenize('a\r\nb\r\n', {})).to.deep.equal(['a\r\n', 'b\r\n']);
      // A lone \r is not a line break
      expect(tokenize('a\rb\n', {})).to.deep.equal(['a\rb\n']);
      expect(tokenize('a\r\n\nb', {newlineIsToken: true})).to.deep.equal(['a', '\r\n', '', '\n', 'b']);
    });

    it('Should prefer to do deletions before insertions, like Unix diff does', function() {
      const diffResult = diffLines('a\nb\nc\nd\n', 'a\nc\nb\nd\n');

      // There are two possible diffs with equal edit distance here; either we
      // can delete the "b" and insert it again later, or we can insert a "c"
      // before the "b" and then delete the original "c" later.
      // For consistency with the convention of other diff tools, we want to
      // prefer the diff where we delete and then later insert over the one
      // where we insert and then later delete.
      expect(convertChangesToXML(diffResult)).to.equal('a\n<del>b\n</del>c\n<ins>b\n</ins>d\n');

      const diffResult2 = diffLines('a\nc\nb\nd\n', 'a\nb\nc\nd\n');
      expect(convertChangesToXML(diffResult2)).to.equal('a\n<del>c\n</del>b\n<ins>c\n</ins>d\n');
    });

    describe('given options.maxEditLength', function() {
      it('terminates early', function() {
        const diffResult = diffLines(
          'line\nold value\nline',
          'line\nnew value\nline', { maxEditLength: 1 });
        expect(diffResult).to.be.undefined;
      });
      it('terminates early - async', function(done) {
        function callback(diffResult) {
          expect(diffResult).to.be.undefined;
          done();
        }
        diffLines(
          'line\nold value\nline',
          'line\nnew value\nline', { callback, maxEditLength: 1 });
      });
    });

    describe('given options.maxEditLength === 0', function() {
      it('returns normally if the strings are identical', function() {
        const diffResult = diffLines(
          'foo\nbar\nbaz\nqux\n',
          'foo\nbar\nbaz\nqux\n',
          { maxEditLength: 0 }
        );
        expect(convertChangesToXML(diffResult)).to.equal('foo\nbar\nbaz\nqux\n');
      });

      it('terminates early if there is even a single change', function() {
        const diffResult = diffLines(
          'foo\nbar\nbaz\nqux\n',
          'fox\nbar\nbaz\nqux\n',
          { maxEditLength: 0 }
        );
        expect(diffResult).to.be.undefined;
      });
    });
  });

  describe('oneChangePerToken option', function() {
    it('emits one change per line', function() {
      const diffResult = diffLines(
        'foo\nbar\nbaz\nqux\n',
        'fox\nbar\nbaz\nqux\n',
        { oneChangePerToken: true }
      );
      expect(diffResult).to.deep.equal(
        [
          {value: 'foo\n', count: 1, added: false, removed: true},
          {value: 'fox\n', count: 1, added: true, removed: false},
          {value: 'bar\n', count: 1, added: false, removed: false},
          {value: 'baz\n', count: 1, added: false, removed: false},
          {value: 'qux\n', count: 1, added: false, removed: false}
        ]
      );
    });
  });

  // Trimmed Line Diff
  describe('#TrimmedLineDiff', function() {
    it('should diff lines', function() {
      const diffResult = diffTrimmedLines(
        'line\nold value\nline',
        'line\nnew value\nline');
      expect(convertChangesToXML(diffResult)).to.equal('line\n<del>old value\n</del><ins>new value\n</ins>line');
    });
    it('should treat identical lines as equal', function() {
      const diffResult = diffTrimmedLines(
        'line\nvalue\nline',
        'line\nvalue\nline');
      expect(convertChangesToXML(diffResult)).to.equal('line\nvalue\nline');
    });

    it('should ignore leading and trailing whitespace', function() {
      const diffResult1 = diffTrimmedLines(
        'line\nvalue \nline',
        'line\nvalue\nline');
      expect(convertChangesToXML(diffResult1)).to.equal('line\nvalue\nline');

      const diffResult2 = diffTrimmedLines(
        'line\nvalue\nline',
        'line\nvalue \nline');
      expect(convertChangesToXML(diffResult2)).to.equal('line\nvalue \nline');

      const diffResult3 = diffTrimmedLines(
        'line\n value\nline',
        'line\nvalue\nline');
      expect(convertChangesToXML(diffResult3)).to.equal('line\nvalue\nline');

      const diffResult4 = diffTrimmedLines(
        'line\nvalue\nline',
        'line\n value\nline');
      expect(convertChangesToXML(diffResult4)).to.equal('line\n value\nline');
    });

    it('should not ignore the insertion or deletion of lines of whitespace at the end', function() {
      const finalChange = diffLines('foo\nbar\n', 'foo\nbar\n  \n  \n  \n', {ignoreWhitespace: true}).pop();
      expect(finalChange.count).to.equal(3);
      expect(finalChange.added).to.equal(true);

      const finalChange2 = diffLines('foo\nbar\n\n', 'foo\nbar\n', {ignoreWhitespace: true}).pop();
      expect(finalChange2.removed).to.equal(true);
    });

    it('should keep leading and trailing whitespace in the output', function() {
      function stringify(value) {
        return JSON.stringify(value, null, 2);
      }
      const diffResult = diffTrimmedLines(
      stringify([10, 20, 30]),
      stringify({ data: [10, 42, 30] }));
      expect(diffResult.filter(change => !change.removed).map(change => change.value).join('')).to.equal(`{
  "data": [
    10,
    42,
    30
  ]
}`);
      expect(convertChangesToXML(diffResult)).to.equal([
          '<del>[\n</del>',
          '<ins>{\n',
          '  "data": [\n</ins>',
          '    10,\n',
          '<del>  20,\n</del>',
          '<ins>    42,\n</ins>',
          '    30\n',
          '  ]\n',
          '<ins>}</ins>'
      ].join('').replace(/"/g, '&quot;'));
    });

    it('should not consider adding whitespace to an empty line an insertion', function() {
      const diffResult = diffTrimmedLines('foo\n\nbar', 'foo\n \nbar');
      expect(convertChangesToXML(diffResult)).to.equal('foo\n \nbar');
    });

    it('should handle windows line endings', function() {
      const diffResult = diffTrimmedLines(
        'line\r\nold value \r\nline',
        'line\r\nnew value\r\nline');
      expect(convertChangesToXML(diffResult)).to.equal('line\r\n<del>old value \r\n</del><ins>new value\r\n</ins>line');
    });

    it('should be compatible with newlineIsToken', function() {
      const diffResult = diffTrimmedLines(
        'line1\nline2\n   \nline4\n \n',
        'line1\nline2\n\n\nline4\n   \n',
        {newlineIsToken: true}
      );
      expect(convertChangesToXML(diffResult)).to.equal('line1\nline2\n<del>   </del>\n<ins>\n</ins>line4\n   \n');
    });

    it('supports async mode by passing a function as the options argument', function(done) {
      diffTrimmedLines(
        'line\r\nold value \r\nline',
        'line \r\nnew value\r\nline',
        function(diffResult) {
          expect(convertChangesToXML(diffResult)).to.equal(
            'line \r\n<del>old value \r\n</del><ins>new value\r\n</ins>line'
          );
          done();
        }
      );
    });
  });

  describe('#diffLinesNL', function() {
    expect(diffLines('restaurant', 'restaurant\n', {newlineIsToken: true})).to.eql([
      {value: 'restaurant', count: 1, added: false, removed: false},
      {value: '\n', count: 1, added: true, removed: false}
    ]);
    expect(diffLines('restaurant', 'restaurant\nhello', {newlineIsToken: true})).to.eql([
      {value: 'restaurant', count: 1, added: false, removed: false},
      {value: '\nhello', count: 2, added: true, removed: false}
    ]);
  });

  describe('Strip trailing CR', function() {
    expect(diffLines('line\nline', 'line\r\nline', {stripTrailingCr: true})).to.eql([
      {value: 'line\nline', count: 2, added: false, removed: false}
    ]);
  });

  it('ignores absence of newline on the last line of file wrt equality when ignoreNewlineAtEof', function() {
    // Example taken directly from https://github.com/kpdecker/jsdiff/issues/324
    expect(diffLines('a\nb\nc', 'a\nb')).to.eql(
      [
        { count: 1, added: false, removed: false, value: 'a\n' },
        { count: 2, added: false, removed: true, value: 'b\nc' },
        { count: 1, added: true, removed: false, value: 'b' }
      ]
    );
    expect(diffLines('a\nb\nc', 'a\nb', { ignoreNewlineAtEof: true })).to.eql(
      [
        { count: 2, added: false, removed: false, value: 'a\nb' },
        { count: 1, added: false, removed: true, value: 'c' }
      ]
    );
    expect(diffLines('a\nb', 'a\nb\nc', { ignoreNewlineAtEof: true })).to.eql(
      [
        { count: 2, added: false, removed: false, value: 'a\nb\n' },
        { count: 1, added: true, removed: false, value: 'c' }
      ]
    );
  });

  describe('texts with many differences', function() {
    // Two unrelated texts made of the same few lines
    function createText(seed, lineCount) {
      let text = '';
      for (let i = 0; i < lineCount; i++) {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
        text += `line ${(seed >>> 8) % 100}\n`;
      }
      return text;
    }

    // Sums up the diff as one string per unchanged line, saying where it is in both texts
    function getUnchangedLines(changes) {
      const unchanged = [];
      let oldLine = 0, newLine = 0;
      for (const {count, added, removed} of changes) {
        for (let i = 0; i < count; i++) {
          if (!added && !removed) {
            unchanged.push(`${oldLine}=${newLine}`);
          }
          oldLine += added ? 0 : 1;
          newLine += removed ? 0 : 1;
        }
      }
      return unchanged.join(' ');
    }

    const oldText = createText(1, 1500), newText = createText(2, 1500);

    it('gives the same diff as when a comparator rules out the faster algorithm', function() {
      const changes = diffLines(oldText, newText);
      expect(changes.filter(change => !change.added).map(change => change.value).join('')).to.equal(oldText);
      expect(changes.filter(change => !change.removed).map(change => change.value).join('')).to.equal(newText);

      const slowChanges = diffLines(oldText, newText, {comparator: (left, right) => left === right});
      expect(getUnchangedLines(changes) === getUnchangedLines(slowChanges)).to.equal(true);
    });

    it('respects maxEditLength', function() {
      const changes = diffLines(oldText, newText);
      const editLength = changes.reduce(
        (sum, change) => sum + (change.added || change.removed ? change.count : 0), 0);
      expect(diffLines(oldText, newText, {maxEditLength: editLength - 1})).to.equal(undefined);
      expect(diffLines(oldText, newText, {maxEditLength: editLength})).to.eql(changes);
    });

    it('supports async mode', function(done) {
      diffLines(oldText, newText, {
        callback: function(changes) {
          expect(changes).to.eql(diffLines(oldText, newText));
          done();
        }
      });
    });

    it('calls back even if maxEditLength is NaN', function(done) {
      diffLines(oldText, newText, {
        maxEditLength: NaN,
        callback: function(changes) {
          expect(changes).to.eql(diffLines(oldText, newText));
          done();
        }
      });
    });

    it('does not take many seconds for large texts', function() {
      const changes = diffLines(createText(3, 20000), createText(4, 20000), {timeout: 1500});
      expect(changes).not.to.equal(undefined);
    });
  });
});
