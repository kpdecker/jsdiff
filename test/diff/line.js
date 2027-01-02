import {diffLines, diffTrimmedLines, lineDiff, tokenize} from '../../libesm/diff/line.js';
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

  // diffLines skips the unchanged lines at both ends of the texts; lineDiff.diff doesn't
  describe('skipping unchanged lines', function() {
    const before = Array.from({length: 30}, (_, i) => `before ${i}\n`).join('');
    const after = Array.from({length: 30}, (_, i) => `after ${i}\n`).join('');

    it('should reinstate the skipped lines', function() {
      expect(diffLines(before + 'old\n' + after, before + 'new\n' + after)).to.eql([
        {value: before, count: 30, added: false, removed: false},
        {value: 'old\n', count: 1, added: false, removed: true},
        {value: 'new\n', count: 1, added: true, removed: false},
        {value: after, count: 30, added: false, removed: false}
      ]);
      expect(diffLines(before + after, before + after)).to.eql([
        {value: before + after, count: 60, added: false, removed: false}
      ]);
    });

    it('should extend unchanged lines that differ in ignored ways', function() {
      expect(diffLines(
        before + ' A\nold\nb\n' + after,
        before + 'a \nnew\n B\n' + after,
        {ignoreCase: true, ignoreWhitespace: true}
      )).to.eql([
        {value: before + 'a \n', count: 31, added: false, removed: false},
        {value: 'old\n', count: 1, added: false, removed: true},
        {value: 'new\n', count: 1, added: true, removed: false},
        {value: ' B\n' + after, count: 31, added: false, removed: false}
      ]);
    });

    it('should not skip lines at the end that the diff does not match with each other', function() {
      // One of the shortest diffs inserts 'b' and deletes the first 'a', but it's not the one we pick
      const as = 'a\n'.repeat(30);
      expect(diffLines('a\n' + as, 'b\n' + as)).to.eql([
        {value: 'b\n', count: 1, added: true, removed: false},
        {value: as, count: 30, added: false, removed: false},
        {value: 'a\n', count: 1, added: false, removed: true}
      ]);
    });

    for (const options of [{}, {ignoreCase: true}, {maxEditLength: 2}]) {
      it(`should give the same result as not skipping anything with ${JSON.stringify(options)}`, function() {
        // All texts of up to 3 lines, each line being one of 3
        const texts = [''];
        for (let i = 0; texts[i].length < 6; i++) {
          texts.push(texts[i] + 'a\n', texts[i] + 'A\n', texts[i] + 'b\n');
        }
        const ends = ['a\n'.repeat(30), 'a\nb\n'.repeat(15), 'b\nA\na\n'.repeat(10) + 'a', after];
        for (const end of ends) {
          for (const oldText of texts) {
            for (const newText of texts) {
              const actual = diffLines(oldText + end, newText + end, options);
              const expected = lineDiff.diff(oldText + end, newText + end, options);
              // Much faster than asserting on each of them
              if (JSON.stringify(actual) !== JSON.stringify(expected)) {
                expect(actual).to.eql(expected);
              }
            }
          }
        }
      });
    }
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
});
