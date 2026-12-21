import {applyPatch, applyPatches} from '../../libesm/patch/apply.js';
import {parsePatch} from '../../libesm/patch/parse.js';
import {createPatch} from '../../libesm/patch/create.js';
import {structuredPatch} from '../../libesm/patch/create.js';

import {expect} from 'chai';

describe('patch/apply', function() {
  describe('#applyPatch', function() {
    it('should leave the source unchanged when applying an empty patch', function() {
      for (const source of ['', 'text', 'text\n', 'text\r\n']) {
        expect(applyPatch(source, '')).to.equal(source);
        expect(applyPatch(source, parsePatch(''))).to.equal(source);
      }
    });

    it('should accept parsed patches', function() {
      const patch = parsePatch(
          'Index: test\n'
          + '===================================================================\n'
          + '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' line2\n'
          + ' line3\n'
          + '+line4\n'
          + ' line5\n');

      expect(applyPatch(
          'line2\n'
          + 'line3\n'
          + 'line5\n',

          patch))
        .to.equal(
          'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n');

      expect(applyPatch(
          'line2\n'
          + 'line3\n'
          + 'line5\n',

          patch[0]))
        .to.equal(
          'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n');
    });

    it('should validate fuzzFactor even for an empty patch', function() {
      for (const fuzzFactor of [-1, 0.5, Infinity]) {
        expect(() => applyPatch('text', '', {fuzzFactor}))
          .to['throw']('fuzzFactor must be a non-negative integer');
      }
    });

    it('should error if passed multiple indexes', function() {
      expect(function() {
        applyPatch('', [1, 2]);
      }).to['throw']('applyPatch only works with a single input.');
    });

    it('should apply patches that change the last line', function() {
      expect(applyPatch(
          'line2\n'
          + 'line3\n'
          + 'line5\n',

          'Index: test\n'
          + '===================================================================\n'
          + '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' line2\n'
          + ' line3\n'
          + '+line4\n'
          + ' line5\n'))
        .to.equal(
          'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n');

      expect(applyPatch(
          'line2\nline3\nline4\n',

          'Index: test\n'
          + '===================================================================\n'
          + '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' line2\n'
          + ' line3\n'
          + ' line4\n'
          + '+line5\n'))
        .to.equal('line2\nline3\nline4\nline5\n');

      expect(applyPatch(
          'line1\nline2\nline3\nline4\n',

          'Index: test\n'
          + '===================================================================\n'
          + '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,4 +1,4 @@\n'
          + ' line1\n'
          + ' line2\n'
          + ' line3\n'
          + '+line44\n'
          + '-line4\n'))
        .to.equal('line1\nline2\nline3\nline44\n');

      expect(applyPatch(
          'line1\nline2\nline3\nline4\n',

          'Index: test\n'
          + '===================================================================\n'
          + '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,4 +1,5 @@\n'
          + ' line1\n'
          + ' line2\n'
          + ' line3\n'
          + '+line44\n'
          + '+line5\n'
          + '-line4\n'))
        .to.equal('line1\nline2\nline3\nline44\nline5\n');
    });

    it('should merge EOFNL', function() {
      expect(applyPatch(
          'line1\nline2\nline3\nline4\n',

          'Index: test\n'
          + '===================================================================\n'
          + '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,4 +1,4 @@\n'
          + ' line1\n'
          + ' line2\n'
          + ' line3\n'
          + '+line4\n'
          + '\\ No newline at end of file\n'
          + '-line4\n'))
        .to.equal('line1\nline2\nline3\nline4');

      expect(applyPatch(
          'line1\nline2\nline3\nline4',

          'Index: test\n'
          + '===================================================================\n'
          + '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,4 +1,4 @@\n'
          + ' line1\n'
          + ' line2\n'
          + ' line3\n'
          + '+line4\n'
          + '-line4\n'
          + '\\ No newline at end of file\n'))
        .to.equal('line1\nline2\nline3\nline4\n');

      expect(applyPatch(
          'line11\nline2\nline3\nline4',

            'Index: test\n'
            + '===================================================================\n'
            + '--- test\theader1\n'
            + '+++ test\theader2\n'
            + '@@ -1,4 +1,4 @@\n'
            + '+line1\n'
            + '-line11\n'
            + ' line2\n'
            + ' line3\n'
            + ' line4\n'
            + '\\ No newline at end of file\n'))
        .to.equal('line1\nline2\nline3\nline4');

      expect(applyPatch(
          'line11\nline2\nline3\nline4\nline4\nline4\nline4',

          'Index: test\n'
          + '===================================================================\n'
          + '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,5 +1,5 @@\n'
          + '+line1\n'
          + '-line11\n'
          + ' line2\n'
          + ' line3\n'
          + ' line4\n'
          + ' line4\n'))
        .to.equal('line1\nline2\nline3\nline4\nline4\nline4\nline4');

      // Test empty lines in patches
      expect(applyPatch(
          'line11\nline2\n\nline4',

            'Index: test\n'
            + '===================================================================\n'
            + '--- test\theader1\n'
            + '+++ test\theader2\n'
            + '@@ -1,4 +1,4 @@\n'
            + '+line1\n'
            + '-line11\n'
            + ' line2\n'
            + '\n'
            + ' line4\n'
            + '\\ No newline at end of file\n'))
        .to.equal('line1\nline2\n\nline4');
    });

    it('should apply patches', function() {
      const oldFile =
        'value\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'remove value\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'remove value\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'value\n'
        + 'context\n'
        + 'context';
      const newFile =
        'new value\n'
        + 'new value 2\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'add value\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'context\n'
        + 'new value\n'
        + 'new value 2\n'
        + 'context\n'
        + 'context';
      const diffFile =
        'Index: testFileName\n'
        + '===================================================================\n'
        + '--- testFileName\tOld Header\n'
        + '+++ testFileName\tNew Header\n'
        + '@@ -1,5 +1,6 @@\n'
        + '+new value\n'
        + '+new value 2\n'
        + '-value\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '@@ -7,9 +8,8 @@\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '-remove value\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '@@ -17,20 +17,21 @@\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '-remove value\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '+add value\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '+new value\n'
        + '+new value 2\n'
        + '-value\n'
        + ' context\n'
        + ' context\n'
        + '\\ No newline at end of file\n';

      expect(applyPatch(oldFile, diffFile)).to.equal(newFile);

      const identityFile =
        'Index: testFileName\n'
        + '===================================================================\n'
        + '--- testFileName\tOld Header\n'
        + '+++ testFileName\tNew Header\n';
      expect(applyPatch(oldFile, identityFile)).to.equal(oldFile);
    });

    it('should apply patches that lack an index header', function() {
      expect(applyPatch(
          'line2\n'
          + 'line3\n'
          + 'line5\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' line2\n'
          + ' line3\n'
          + '+line4\n'
          + ' line5\n'))
        .to.equal(
          'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n');
    });

    it('should apply a patch produced by `git format-patch`', function() {
      expect(applyPatch(
          'line2\n'
          + 'line3\n'
          + 'line5\n',

          'From 6e7f6fce09cfc088fe20446ebcfd02fc35541947 Mon Sep 17 00:00:00 2001\n'
          + 'From: A U Thor <author@example.com>\n'
          + 'Date: Fri, 23 Oct 2026 12:56:36 +0300\n'
          + 'Subject: [PATCH] Add line4\n'
          + '\n'
          + '---\n'
          + ' test | 1 +\n'
          + ' 1 file changed, 1 insertion(+)\n'
          + '\n'
          + 'diff --git a/test b/test\n'
          + 'index cc8654b..84275f9 100644\n'
          + '--- a/test\n'
          + '+++ b/test\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' line2\n'
          + ' line3\n'
          + '+line4\n'
          + ' line5\n'
          + '-- \n'
          + '2.50.1\n'
          + '\n'))
        .to.equal(
          'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n');
    });

    it('should apply single line patches with zero context and zero removed', function() {
      expect(applyPatch(
          'line2\n'
          + 'line3\n'
          + 'line5\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -2,0 +3 @@\n'
          + '+line4\n'))
        .to.equal(
          'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n');
    });

    it('should apply multiline patches with zero context and zero removed', function() {
      expect(applyPatch(
          'line2\n'
          + 'line3\n'
          + 'line7\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -2,0 +3,3 @@\n'
          + '+line4\n'
          + '+line5\n'
          + '+line6\n'))
        .to.equal(
          'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n'
          + 'line6\n'
          + 'line7\n');
    });

    it('should apply single line patches with zero context and zero removed at start of file', function() {
      expect(applyPatch(
          'line2\n'
          + 'line3\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -0,0 +1 @@\n'
          + '+line1\n'))
        .to.equal(
          'line1\n'
          + 'line2\n'
          + 'line3\n');
    });

    for (const [label, sourceNewline, patchNewline] of [
      ['Unix', '\n', '\n'],
      ['Windows', '\r\n', '\r\n'],
      ['Windows patch against Unix source', '\n', '\r\n']
    ]) {
      for (const operation of ['substitution', 'insertion']) {
        it(`should allow an empty-line context ${operation} with fuzzFactor 1 (${label})`, function() {
          // (Trailing '' in these arrays isn't a line; it just lets us get a trailing newline when
          // we use .join below.)
          const oldLines = ['a', 'b', 'c', 'd', ''];
          const newLines = ['a', 'b', 'c', 'D', ''];
          const sourceLines = operation === 'substitution'
            ? ['a', '', 'c', 'd', '']
            : ['a', 'b', '', 'c', 'd', ''];
          const expectedLines = operation === 'substitution'
            ? ['a', '', 'c', 'D', '']
            : ['a', 'b', '', 'c', 'D', ''];
          const patch = createPatch('test.txt', oldLines.join(patchNewline), newLines.join(patchNewline));
          const source = sourceLines.join(sourceNewline);

          expect(applyPatch(source, patch)).to.equal(false);
          expect(applyPatch(source, patch, {fuzzFactor: 1})).to.equal(expectedLines.join(sourceNewline));
        });
      }
    }

    for (const source of ['a\nb\nc\n', 'a\nb\nc']) {
      it(`should allow (within fuzzFactor) missing context at EOF (${JSON.stringify(source)})`, function() {
        const patch = createPatch('test.txt', 'a\nb\nc\nd\n', 'a\nB\nc\nd\n');
        expect(applyPatch(source, patch, {fuzzFactor: 1})).to.equal(source.replace('b', 'B'));
      });
    }

    it('should apply multi line patches with zero context and zero removed at start of file', function() {
      expect(applyPatch(
          'line3\n'
          + 'line4\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -0,0 +1,2 @@\n'
          + '+line1\n'
          + '+line2\n'))
        .to.equal(
          'line1\n'
          + 'line2\n'
          + 'line3\n'
          + 'line4\n');
    });

    it('should apply multi line patches with zero context and zero removed at end of file', function() {
      expect(applyPatch(
          'line1\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,0 +2 @@\n'
          + '+line2\n'))
        .to.equal(
          'line1\n'
          + 'line2\n');
    });

    it('should apply multi line patches with zero context and zero removed at end of file', function() {
      expect(applyPatch(
          'line1\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,0 +2,2 @@\n'
          + '+line2\n'
          + '+line3\n'))
        .to.equal(
          'line1\n'
          + 'line2\n'
          + 'line3\n');
    });

    it('should apply single line patches with zero context and zero added at beginning of file', function() {
      expect(applyPatch(
          'line1\n'
          + 'line2\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1 +0,0 @@\n'
          + '-line1\n'))
        .to.equal(
          'line2\n');
    });

    it('should apply multi line patches with zero context and zero added at beginning of file', function() {
      expect(applyPatch(
          'line1\n'
          + 'line2\n'
          + 'line3\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,2 +0,0 @@\n'
          + '-line1\n'
          + '-line2\n'))
        .to.equal(
          'line3\n');
    });

    it('should apply single line patches with zero context and zero added at end of file', function() {
      expect(applyPatch(
          'line1\n'
          + 'line2\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -2 +1,0 @@\n'
          + '-line2\n'))
        .to.equal(
          'line1\n');
    });

    it('should apply multi line patches with zero context and zero added at end of file', function() {
      expect(applyPatch(
          'line1\n'
          + 'line2\n'
          + 'line3\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -2,2 +1,0 @@\n'
          + '-line2\n'
          + '-line3\n'))
        .to.equal(
          'line1\n');
    });

    it('should fail on mismatch', function() {
      expect(applyPatch(
          'line2\n'
          + 'line2\n'
          + 'line5\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' line2\n'
          + ' line3\n'
          + '+line4\n'
          + ' line5\n'))
        .to.equal(false);
    });

    it("should fail if a line to delete doesn't match, even with fuzz factor", function() {
      const patch = 'Index: foo.txt\n' +
        '===================================================================\n' +
        '--- foo.txt\n' +
        '+++ foo.txt\n' +
        '@@ -1,4 +1,3 @@\n' +
        ' foo\n' +
        '-bar\n' +
        ' baz\n' +
        ' qux\n';

      // Sanity-check - patch should apply fine to this:
      const result1 = applyPatch('foo\nbar\nbaz\nqux\n', patch, {fuzzFactor: 99});
      expect(result1).to.equal('foo\nbaz\nqux\n');

      // ... but not to this:
      const result2 = applyPatch('foo\nSOMETHING ENTIRELY DIFFERENT\nbaz\nqux\n', patch, {fuzzFactor: 99});
      expect(result2).to.equal(false);
    });

    it("should fail if either line immediately next to an insertion doesn't match, regardless of fuzz factor", function() {
      expect(applyPatch(
          'lineA\n'
          + 'lineB\n'
          + 'lineC\n'
          + 'lineD\n'
          + 'lineE\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,5 +1,6 @@\n'
          + ' lineA\n'
          + ' lineB\n'
          + ' lineC\n'
          + '+lineNEW\n'
          + ' lineX\n'
          + ' lineE\n',
          {fuzzFactor: 10}))
        .to.equal(false);

      expect(applyPatch(
          'lineA\n'
          + 'lineB\n'
          + 'lineC\n'
          + 'lineD\n'
          + 'lineE\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,5 +1,6 @@\n'
          + ' lineA\n'
          + ' lineB\n'
          + ' lineX\n'
          + '+lineNEW\n'
          + ' lineD\n'
          + ' lineE\n',
          {fuzzFactor: 10}))
        .to.equal(false);
    });

    it('should support using a custom comparator', function() {
      const source = 'start\none\ntwo\nkeep\nDELETE\nend\n';
      const patch = '--- test\n'
        + '+++ test\n'
        + '@@ -1,6 +1,6 @@\n'
        + ' start\n'
        + ' expected1\n'
        + ' expected2\n'
        + ' keep\n'
        + '-delete\n'
        + '+replacement\n'
        + ' end\n';

      expect(applyPatch(source, patch, {fuzzFactor: 2})).to.equal(false);
      expect(applyPatch(source, patch, {
        fuzzFactor: 2,
        compareLine(lineNumber, line, operation, patchContent) {
          // TODO: Re-evaluate the `?` below in the course of https://github.com/kpdecker/jsdiff/issues/745
          return line?.toLowerCase() === patchContent.toLowerCase();
        }
      })).to.equal('start\none\ntwo\nkeep\nreplacement\nend\n');
    });

    it('should not repeatedly search the same failing fuzzy matches', function() {
      const patch = parsePatch('--- test\n'
        + '+++ test\n'
        + '@@ -1,17 +1,16 @@\n'
        + ' a\n'.repeat(16)
        + '-missing\n')[0];
      let lineReads = 0;
      patch.hunks[0].lines = new Proxy(patch.hunks[0].lines, {
        get(target, key, receiver) {
          // Slightly perversely, the condition below is how to check if your array proxy is
          // getting a (numerical) array index access. We need the type check to ensure it's not
          // a lookup by Symbol, and the regex to confirm the key is a numerical one.
          if (typeof key === 'string' && (/^\d+$/).test(key)) {
            // Every time a line of context from the patch fails to match a line in the source
            // where expected, we have three possible ways to fix it: assume the line was deleted
            // from the source, assume a line was added to the source, or assume the line was
            // changed in the source.
            // With 16 mismatching lines in this test case, that yields over 3^16 branches, i.e.
            // millions.
            // However, many of these branches converge (e.g. assuming there was a line inserted
            // into the source and then a line deleted leads to the same state as assuming there
            // was a line deleted and then a line inserted which is in turn a strictly worse state
            // than assuming there was a substitution). Our memoization in applyHunk exploits this
            // to avoid truly exploring millions of branches.
            // This test confirms that - and bails out, without hanging the test suite, if we're
            // going too far.
            if (++lineReads > 50000) {
              throw new Error('Too many patch line reads');
            }
          }
          return Reflect.get(target, key, receiver);
        }
      });

      expect(applyPatch('b\n'.repeat(16), patch, {fuzzFactor: 16})).to.equal(false);
    });

    it('should not repeatedly search the same failing fuzzy matches with a custom comparator', function() {
      // See test above; this just verifies the same memoisation happens with a custom comparator provided.
      const patch = '--- test\n'
        + '+++ test\n'
        + '@@ -1,17 +1,16 @@\n'
        + ' a\n'.repeat(16)
        + '-missing\n';
      let comparisons = 0;

      expect(applyPatch('b\n'.repeat(16), patch, {
        fuzzFactor: 16,
        compareLine(lineNumber, line, operation, patchContent) {
          if (++comparisons > 50000) {
            throw new Error('Too many line comparisons');
          }
          return line?.toLowerCase() === patchContent.toLowerCase();
        }
      })).to.equal(false);
    });

    it('should not reuse failed fuzzy matches from a different hunk', function() {
      const patch = '--- test\n'
        + '+++ test\n'
        + '@@ -9,4 +9,4 @@\n'
        + '-0\n'
        + '+first\n'
        + ' x\n'
        + ' absent\n'
        + ' also absent\n'
        + '@@ -17,1 +17,1 @@\n'
        + '-8\n'
        + '+second\n';

      expect(applyPatch('0\nx\nz\n3\n4\n5\n6\n7\n8\n9\n', patch, {fuzzFactor: 2}))
        .to.equal('first\nx\nz\n3\n4\n5\n6\n7\nsecond\n9\n');
    });

    it('should, given a fuzz factor, allow mismatches caused by presence of extra lines', function() {
      expect(applyPatch(
        'line1\n'
        + 'line2\n'
        + 'line2.5\n'
        + 'line3\n'
        + 'line4\n'
        + 'line6\n'
        + 'line7\n'
        + 'line8\n'
        + 'line8.5\n'
        + 'line9\n'
        + 'line10\n',

        '--- foo.txt\t2024-07-19 09:58:02.489059795 +0100\n'
        + '+++ bar.txt\t2024-07-19 09:58:24.768153252 +0100\n'
        + '@@ -2,8 +2,8 @@\n'
        + ' line2\n'
        + ' line3\n'
        + ' line4\n'
        + '+line5\n'
        + ' line6\n'
        + ' line7\n'
        + ' line8\n'
        + '-line9\n'
        + ' line10\n',

        {fuzzFactor: 2}
      )).to.equal(
        'line1\n'
        + 'line2\n'
        + 'line2.5\n'
        + 'line3\n'
        + 'line4\n'
        + 'line5\n'
        + 'line6\n'
        + 'line7\n'
        + 'line8\n'
        + 'line8.5\n'
        + 'line10\n'
      );
    });

    it('should, given a fuzz factor, allow mismatches due to missing lines', function() {
      expect(applyPatch(
        'line1\n'
        + 'line2\n'
        + 'line4\n'
        + 'line6\n'
        + 'line7\n'
        + 'line9\n'
        + 'line10\n',

        '--- foo.txt\t2024-07-19 09:58:02.489059795 +0100\n'
        + '+++ bar.txt\t2024-07-19 09:58:24.768153252 +0100\n'
        + '@@ -2,8 +2,8 @@\n'
        + ' line2\n'
        + ' line3\n'
        + ' line4\n'
        + '+line5\n'
        + ' line6\n'
        + ' line7\n'
        + ' line8\n'
        + '-line9\n'
        + ' line10\n',

        {fuzzFactor: 2}
      )).to.equal(
        'line1\n'
        + 'line2\n'
        + 'line4\n'
        + 'line5\n'
        + 'line6\n'
        + 'line7\n'
        + 'line10\n'
      );
    });

    it('should, given a fuzz factor, allow mismatches caused by lines being changed', function() {
      expect(applyPatch(
        'line1\n'
        + 'line2\n'
        + 'lineTHREE\n'
        + 'line4\n'
        + 'line6\n'
        + 'line7\n'
        + 'lineEIGHT\n'
        + 'line9\n'
        + 'line10\n',

        '--- foo.txt\t2024-07-19 09:58:02.489059795 +0100\n'
        + '+++ bar.txt\t2024-07-19 09:58:24.768153252 +0100\n'
        + '@@ -2,8 +2,8 @@\n'
        + ' line2\n'
        + ' line3\n'
        + ' line4\n'
        + '+line5\n'
        + ' line6\n'
        + ' line7\n'
        + ' line8\n'
        + '-line9\n'
        + ' line10\n',

        {fuzzFactor: 2}
      )).to.equal(
        'line1\n'
        + 'line2\n'
        + 'lineTHREE\n'
        + 'line4\n'
        + 'line5\n'
        + 'line6\n'
        + 'line7\n'
        + 'lineEIGHT\n'
        + 'line10\n'
      );
    });

    it('should, given a fuzz factor, allow mismatches caused by a mixture of ins/sub/del', function() {
      expect(applyPatch(
        'line1\n'
        + 'line2\n'
        + 'line2.5\n'
        + 'lineTHREE\n'
        + 'line4\n'
        + 'line6\n'
        + 'line7\n'
        + 'line9\n'
        + 'line10\n',

        '--- foo.txt\t2024-07-19 09:58:02.489059795 +0100\n'
        + '+++ bar.txt\t2024-07-19 09:58:24.768153252 +0100\n'
        + '@@ -2,8 +2,8 @@\n'
        + ' line2\n'
        + ' line3\n'
        + ' line4\n'
        + '+line5\n'
        + ' line6\n'
        + ' line7\n'
        + ' line8\n'
        + '-line9\n'
        + ' line10\n',

        {fuzzFactor: 3}
      )).to.equal(
        'line1\n'
        + 'line2\n'
        + 'line2.5\n'
        + 'lineTHREE\n'
        + 'line4\n'
        + 'line5\n'
        + 'line6\n'
        + 'line7\n'
        + 'line10\n'
      );
    });

    it('should fail if number of lines of context mismatch is greater than fuzz factor', function() {
      // 3 extra lines of context, but fuzzFactor: 2
      expect(applyPatch(
        'line1\n'
        + 'line2\n'
        + 'line2.5\n'
        + 'line3\n'
        + 'line4\n'
        + 'line6\n'
        + 'line6.5\n'
        + 'line7\n'
        + 'line8\n'
        + 'line8.5\n'
        + 'line9\n'
        + 'line10\n',

        '--- foo.txt\t2024-07-19 09:58:02.489059795 +0100\n'
        + '+++ bar.txt\t2024-07-19 09:58:24.768153252 +0100\n'
        + '@@ -2,8 +2,8 @@\n'
        + ' line2\n'
        + ' line3\n'
        + ' line4\n'
        + '+line5\n'
        + ' line6\n'
        + ' line7\n'
        + ' line8\n'
        + '-line9\n'
        + ' line10\n',

        {fuzzFactor: 2}
      )).to.equal(
        false
      );

      // 2 lines of context missing from file to patch, fuzz factor 1
      expect(applyPatch(
        'line1\n'
        + 'line2\n'
        + 'line4\n'
        + 'line6\n'
        + 'line7\n'
        + 'line9\n'
        + 'line10\n',

        '--- foo.txt\t2024-07-19 09:58:02.489059795 +0100\n'
        + '+++ bar.txt\t2024-07-19 09:58:24.768153252 +0100\n'
        + '@@ -2,8 +2,8 @@\n'
        + ' line2\n'
        + ' line3\n'
        + ' line4\n'
        + '+line5\n'
        + ' line6\n'
        + ' line7\n'
        + ' line8\n'
        + '-line9\n'
        + ' line10\n',

        {fuzzFactor: 1}
      )).to.equal(false);

      // 3 changed context lines, but fuzzFactor of 2
      expect(applyPatch(
        'line1\n'
        + 'lineTWO\n'
        + 'lineTHREE\n'
        + 'line4\n'
        + 'line6\n'
        + 'line7\n'
        + 'lineEIGHT\n'
        + 'line9\n'
        + 'line10\n',

        '--- foo.txt\t2024-07-19 09:58:02.489059795 +0100\n'
        + '+++ bar.txt\t2024-07-19 09:58:24.768153252 +0100\n'
        + '@@ -2,8 +2,8 @@\n'
        + ' line2\n'
        + ' line3\n'
        + ' line4\n'
        + '+line5\n'
        + ' line6\n'
        + ' line7\n'
        + ' line8\n'
        + '-line9\n'
        + ' line10\n',

        {fuzzFactor: 2}
      )).to.equal(false);

      // 3 total changes, fuzzFactor 2
      expect(applyPatch(
        'line1\n'
        + 'line2\n'
        + 'line2.5\n'
        + 'lineTHREE\n'
        + 'line4\n'
        + 'line6\n'
        + 'line7\n'
        + 'line9\n'
        + 'line10\n',

        '--- foo.txt\t2024-07-19 09:58:02.489059795 +0100\n'
        + '+++ bar.txt\t2024-07-19 09:58:24.768153252 +0100\n'
        + '@@ -2,8 +2,8 @@\n'
        + ' line2\n'
        + ' line3\n'
        + ' line4\n'
        + '+line5\n'
        + ' line6\n'
        + ' line7\n'
        + ' line8\n'
        + '-line9\n'
        + ' line10\n',

        {fuzzFactor: 2}
      )).to.equal(false);
    });

    it('should adjust where it starts looking to apply the hunk based on offsets of prior hunks', function() {
      const patch = '--- foo.txt\t2024-07-19 12:28:25.056182029 +0100\n' +
        '+++ bar.txt\t2024-07-19 12:28:13.036639136 +0100\n' +
        '@@ -9,7 +9,6 @@\n' +
        ' 1 2 3 introductory text\n' +
        ' Baa oink moo introductory text\n' +
        ' Probably enough introductory text\n' +
        '-Incy wincy mincy introductory text\n' +
        ' \n' +
        ' Three repeated verses:\n' +
        ' \n' +
        '@@ -28,7 +27,7 @@\n' +
        ' The wind came along and blew them in again\n' +
        ' Poor old Michael Finnegan, begin again\n' +
        ' \n' +
        '-There was an old man named Michael Finnegan\n' +
        '+There was an old man named Bob\n' +
        ' He had whiskers on his chinnegan\n' +
        ' The wind came along and blew them in again\n' +
        ' Poor old Michael Finnegan, begin again\n';


      // First we try applying the text to the original text I used to generate the patch.
      // The patch was generated by modifying the fourth of the six occurrences of the repeated
      // verse, and that's what we should see when we apply it...
      expect(applyPatch(
        'Bla bla bla introductory text\n' +
        'Foo bar baz introductory text\n' +
        'Fworble worble glorble introductory text\n' +
        'Need to be at least 6 lines of introductory text\n' +
        'Jingle jangle jungle introductory text\n' +
        'Horgle worgle borgle introductory text\n' +
        'Wiggly jiggly piggly introductory text\n' +
        'A B C introductory text\n' +
        '1 2 3 introductory text\n' +
        'Baa oink moo introductory text\n' +
        'Probably enough introductory text\n' +
        'Incy wincy mincy introductory text\n' +
        '\n' +
        'Three repeated verses:\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n',

        patch
      )).to.equal(
        'Bla bla bla introductory text\n' +
        'Foo bar baz introductory text\n' +
        'Fworble worble glorble introductory text\n' +
        'Need to be at least 6 lines of introductory text\n' +
        'Jingle jangle jungle introductory text\n' +
        'Horgle worgle borgle introductory text\n' +
        'Wiggly jiggly piggly introductory text\n' +
        'A B C introductory text\n' +
        '1 2 3 introductory text\n' +
        'Baa oink moo introductory text\n' +
        'Probably enough introductory text\n' +
        '\n' +
        'Three repeated verses:\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Bob\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n'
      );

      // But what if we apply the patch to a source file where the first 5 lines are deleted?
      // Then we expect applyPatch to still modify the fourth occurrence of the repeated verse,
      // NOT the fifth (which is now the one at the line number indicated by the hunk header). This
      // is because it should be able to tell when it applied the previous hunk that 5 lines at the
      // beginning of the file had been deleted, and to adjust where it tries to apply the second
      // hunk accordingly.
      expect(applyPatch(
        'Horgle worgle borgle introductory text\n' +
        'Wiggly jiggly piggly introductory text\n' +
        'A B C introductory text\n' +
        '1 2 3 introductory text\n' +
        'Baa oink moo introductory text\n' +
        'Probably enough introductory text\n' +
        'Incy wincy mincy introductory text\n' +
        '\n' +
        'Three repeated verses:\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n',

        patch
      )).to.equal(
        'Horgle worgle borgle introductory text\n' +
        'Wiggly jiggly piggly introductory text\n' +
        'A B C introductory text\n' +
        '1 2 3 introductory text\n' +
        'Baa oink moo introductory text\n' +
        'Probably enough introductory text\n' +
        '\n' +
        'Three repeated verses:\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Bob\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n'
      );

      // What if we instead ADD five lines? Same thing - we still expect verse 4 to be the one
      // changed
      expect(applyPatch(
        'line1\n' +
        'line2\n' +
        'line3\n' +
        'line4\n' +
        'line5\n' +
        'Bla bla bla introductory text\n' +
        'Foo bar baz introductory text\n' +
        'Fworble worble glorble introductory text\n' +
        'Need to be at least 6 lines of introductory text\n' +
        'Jingle jangle jungle introductory text\n' +
        'Horgle worgle borgle introductory text\n' +
        'Wiggly jiggly piggly introductory text\n' +
        'A B C introductory text\n' +
        '1 2 3 introductory text\n' +
        'Baa oink moo introductory text\n' +
        'Probably enough introductory text\n' +
        'Incy wincy mincy introductory text\n' +
        '\n' +
        'Three repeated verses:\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n',

        patch
      )).to.equal(
        'line1\n' +
        'line2\n' +
        'line3\n' +
        'line4\n' +
        'line5\n' +
        'Bla bla bla introductory text\n' +
        'Foo bar baz introductory text\n' +
        'Fworble worble glorble introductory text\n' +
        'Need to be at least 6 lines of introductory text\n' +
        'Jingle jangle jungle introductory text\n' +
        'Horgle worgle borgle introductory text\n' +
        'Wiggly jiggly piggly introductory text\n' +
        'A B C introductory text\n' +
        '1 2 3 introductory text\n' +
        'Baa oink moo introductory text\n' +
        'Probably enough introductory text\n' +
        '\n' +
        'Three repeated verses:\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Bob\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n' +
        '\n' +
        'There was an old man named Michael Finnegan\n' +
        'He had whiskers on his chinnegan\n' +
        'The wind came along and blew them in again\n' +
        'Poor old Michael Finnegan, begin again\n'
      );
    });

    it('should succeed when hunk needs a negative offset', function() {
      expect(applyPatch(
          'line1\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -3,2 +3,3 @@\n'
          + ' line1\n'
          + '+line2\n'
          + ' line3\n'))
        .to.equal(
          'line1\n'
          + 'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n');
    });

    describe('zero-context insertion bounds', function() {
      const patch = createPatch('f', 'a\nb\nc\n', 'a\nb\nc\nx\n', undefined, undefined, {context: 0});

      for (const fuzzFactor of [0, 1, 2]) {
        it(`fits beyond-EOF insertions at the last available position with fuzz ${fuzzFactor}`, function() {
          for (const source of ['a\n', '', '\n', 'a\n\n']) {
            expect(applyPatch(source, patch, {fuzzFactor})).to.equal(source + 'x\n');
          }
        });
      }

      it('preserves valid insertion positions', function() {
        for (const source of ['a\nb\nc\n', 'a\nb\nc\nd\n']) {
          expect(applyPatch(source, patch)).to.equal(source.replace('c\n', 'c\nx\n'));
        }
      });

      it('keeps EOF newline removal separate from a real final blank line', function() {
        const noEOFNL = createPatch('f', 'a\nb\nc\n', 'a\nb\nc\nx', undefined, undefined, {context: 0});
        expect(applyPatch('a\n\n', noEOFNL)).to.equal('a\n\nx');
        expect(applyPatch('', noEOFNL)).to.equal('x');
      });

      it('fits insertions at EOF while preserving the absence of a final newline', function() {
        const atEnd = createPatch('f', 'a\n', 'a\nx\n', undefined, undefined, {context: 0});
        expect(applyPatch('a', patch)).to.equal(applyPatch('a', atEnd));
        expect(applyPatch('a', atEnd)).to.equal('a\nx');
      });

      it('fits insertions after an earlier hunk has shifted backwards', function() {
        const shifted = createPatch('f', 'p\nq\na\nb\nc\n', 'p\nq\nA\nb\nc\nx\n', undefined, undefined, {context: 0});
        expect(applyPatch('a\nc\n', shifted)).to.equal('A\nc\nx\n');
      });

      it('preserves Windows line endings', function() {
        expect(applyPatch('a\r\nb\r\nc\r\nd\r\n', patch)).to.equal('a\r\nb\r\nc\r\nx\r\nd\r\n');
        expect(applyPatch('a\r\n', patch)).to.equal('a\r\nx\r\n');
      });

      it('keeps multiple insertion hunks in order after fitting at EOF', function() {
        const multiple = createPatch('f', 'a\nb\nc\nd\ne\n', 'a\nx\nb\nc\nd\ne\ny\n', undefined, undefined, {context: 0});
        expect(applyPatch('a\n', multiple)).to.equal('a\nx\ny\n');
        expect(applyPatch('', multiple)).to.equal('x\ny\n');
      });
    });

    it('can handle an insertion before the first line', function() {
      expect(applyPatch(
          'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,2 +1,3 @@\n'
          + '+line1\n'
          + ' line2\n'
          + ' line3\n'))
        .to.equal(
          'line1\n'
          + 'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n');
    });

    it('can handle an insertion after the first line', function() {
      expect(applyPatch(
          'line1\n'
          + 'line2\n'
          + 'line3\n'
          + 'line4\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -3,2 +3,3 @@\n'
          + ' line3\n'
          + ' line4\n'
          + '+line5\n'))
        .to.equal(
          'line1\n'
          + 'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n');
    });

    it('should succeed when hunk needs a positive offset', function() {
      expect(applyPatch(
          'line1\n'
          + 'line2\n'
          + 'line3\n'
          + 'line5\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,2 +1,3 @@\n'
          + ' line3\n'
          + '+line4\n'
          + ' line5\n'))
        .to.equal(
          'line1\n'
          + 'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n');
    });

    it('should succeed when 1st hunk specifies invalid newStart', function() {
      expect(applyPatch(
          'line1\n'
          + 'line2\n'
          + 'line3\n'
          + 'line5\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,2 +2,3 @@\n'
          + ' line3\n'
          + '+line4\n'
          + ' line5\n'))
        .to.equal(
          'line1\n'
          + 'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n');
    });

    it('should succeed when 2nd hunk specifies invalid newStart', function() {
      expect(applyPatch(
          'line1\n'
          + 'line2\n'
          + 'line3\n'
          + 'line5\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,3 +1,2 @@\n'
          + ' line1\n'
          + '-line2\n'
          + ' line3\n'
          + '@@ -3,2 +3,3 @@\n'
          + ' line3\n'
          + '+line4\n'
          + ' line5\n'))
        .to.equal(
          'line1\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n');
    });

    it('should create a file', function() {
      expect(applyPatch('',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -0,0 +1,4 @@\n'
          + '+line1\n'
          + '+line2\n'
          + '+line3\n'
          + '+line4\n'))
        .to.equal(
          'line1\n'
          + 'line2\n'
          + 'line3\n'
          + 'line4\n');
    });

    it('should erase a file', function() {
      expect(applyPatch(
          'line1\n'
          + 'line2\n'
          + 'line3\n'
          + 'line4\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,4 +0,0 @@\n'
          + '-line1\n'
          + '-line2\n'
          + '-line3\n'
          + '-line4\n'))
        .to.equal('');
    });

    it('should allow custom line comparison', function() {
      expect(applyPatch(
          'line2\n'
          + 'line2\n'
          + 'line5\n',

          '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' line2\n'
          + ' line3\n'
          + '+line4\n'
          + ' line5\n',
          {
            compareLine(lineNumber, line, operation, patchContent) {
              expect(lineNumber).to.be.a('number');
              if (lineNumber === 2) {
                expect(line).to.equal('line2');
                expect(operation).to.equal(' ');
                expect(patchContent).to.equal('line3');
              }

              return true;
            }
          }))
        .to.equal(
          'line2\n'
          + 'line2\n'
          + 'line4\n'
          + 'line5\n');
    });

    it('should work with unicode newline characters', function() {
      const oldtext = 'AAAAAAAAAAAAAAAA\n\n';
      const newtext = 'AAAAAAAAAAAAAAAA\nBBBBBB' + String.fromCharCode(0x2028) + '\nCCCCCCCCCCCCCCCCCC\n\n';

      const diffed = createPatch('test', oldtext, newtext);
      expect(applyPatch(oldtext, diffed)).to.equal(newtext);
    });

    it('handle empty text', function() {
      const oldtext = '';
      const newtext = 'asdasd\n';

      const diffed = createPatch('test', oldtext, newtext);
      expect(applyPatch(oldtext, diffed)).to.equal(newtext);
    });

    it('handle two common text', function() {
      const oldtext = 's';
      const newtext = 'sdfsdf\n';
      const diffed = createPatch('test', oldtext, newtext);
      expect(applyPatch(oldtext, diffed)).to.equal(newtext);
    });

    it('should accept structured patches', function() {
      const oldContent = [
        'line1',
        'line2',
        ''
      ].join('\n');
      const newContent = [
        'line1',
        'line02'
      ].join('\n');
      const patch = structuredPatch('test.txt', 'test.txt', oldContent, newContent);

      expect(applyPatch(oldContent, patch)).to.equal(newContent);
    });

    describe('unprefixed blank context lines', function() {
      for (const [label, newline, blank] of [
        ['LF', '\n', ''],
        ['CRLF', '\r\n', '\r']
      ]) {
        const patch = {
          hunks: [{oldStart: 1, oldLines: 2, newStart: 1, newLines: 2,
            lines: ['-old' + blank, '+new' + blank, blank]}]
        };
        const patchStr = '@@ -1,2 +1,2 @@' + newline + '-old' + newline
          + '+new' + newline + newline;

        for (const [representation, input] of [['string', patchStr], ['structured', patch]]) {
          it(`should apply and enforce ${label} blank context in a ${representation} patch`, function() {
            expect(applyPatch('old' + newline + newline, input)).to.equal('new' + newline + newline);
            expect(applyPatch('old' + newline + 'not blank' + newline, input)).to.equal(false);
            expect(applyPatch('old' + newline, input)).to.equal(false);
            expect(applyPatch('old' + newline + 'not blank' + newline, input, {fuzzFactor: 1})).to.equal(false);
          });
        }

        it(`should pass ${label} blank context and its operation to compareLine`, function() {
          const comparisons = [];
          const result = applyPatch('old' + newline + newline, patch, {
            autoConvertLineEndings: false,
            compareLine(lineNumber, line, operation, patchContent) {
              comparisons.push([lineNumber, line, operation, patchContent]);
              return line === patchContent;
            }
          });
          expect(result).to.equal('new' + newline + newline);
          expect(comparisons).to.eql([[1, 'old' + blank, '-', 'old' + blank], [2, blank, ' ', blank]]);
        });
      }

      const consecutiveBlankPatch = {
        hunks: [{oldStart: 1, oldLines: 3, newStart: 1, newLines: 3,
          lines: ['\r', '\r', '-old\r', '+new\r']}]
      };
      const consecutiveBlankPatchStr = '@@ -1,3 +1,3 @@\r\n\r\n\r\n-old\r\n+new\r\n';
      for (const [representation, input] of [['string', consecutiveBlankPatchStr], ['structured', consecutiveBlankPatch]]) {
        it(`should consume consecutive CRLF blank context lines before a change in a ${representation} patch`, function() {
          expect(applyPatch('\r\n\r\nold\r\n', input)).to.equal('\r\n\r\nnew\r\n');
          expect(applyPatch('\r\nnot blank\r\nold\r\n', input)).to.equal(false);
        });
      }

      it('should enforce LF blank context after automatically converting the patch to CRLF', function() {
        const patch = '@@ -1,2 +1,2 @@\n-old\n+new\n\n';
        expect(applyPatch('old\r\n\r\n', patch)).to.equal('new\r\n\r\n');
        expect(applyPatch('old\r\nnot blank\r\n', patch)).to.equal(false);
        expect(applyPatch('old\r\n\r\n', patch, {autoConvertLineEndings: false})).to.equal(false);
      });

      it('should convert CRLF blank context to LF for a Unix source', function() {
        const patch = '@@ -1,2 +1,2 @@\r\n-old\r\n+new\r\n\r\n';
        expect(applyPatch('old\n\n', patch)).to.equal('new\n\n');
        expect(applyPatch('old\nnot blank\n', patch)).to.equal(false);
        expect(applyPatch('old\n\n', patch, {autoConvertLineEndings: false})).to.equal(false);
      });

      for (const [label, oldLine, blankLine] of [
        ['LF blank', 'old\r\n', '\n'],
        ['CRLF blank', 'old\n', '\r\n']
      ]) {
        it(`should match ${label} context in a mixed-ending patch without conversion`, function() {
          const patch = '@@ -1,2 +1,2 @@\n-' + oldLine + '+' + oldLine.replace('old', 'new')
            + blankLine + '\n';
          expect(applyPatch(oldLine + blankLine, patch)).to.equal(oldLine.replace('old', 'new') + blankLine);
          expect(applyPatch(oldLine + 'not blank' + blankLine, patch)).to.equal(false);
        });
      }

      const noNewlinePatch = {
        hunks: [{oldStart: 1, oldLines: 2, newStart: 1, newLines: 2,
          lines: ['-old\r', '+new\r', '\r', '\\ No newline at end of file']}]
      };
      const noNewlinePatchStr = '@@ -1,2 +1,2 @@\r\n-old\r\n+new\r\n\r\n\\ No newline at end of file\n';
      for (const [representation, input] of [['string', noNewlinePatchStr], ['structured', noNewlinePatch]]) {
        it(`should treat a CR before a no-newline marker as literal EOF context in a ${representation} patch`, function() {
          expect(applyPatch('old\r\n\r', input)).to.equal('new\r\n\r');
          expect(applyPatch('old\r\nnot blank', input)).to.equal(false);
          expect(applyPatch('old\r\n\r\n', input)).to.equal(false);
          expect(applyPatch('old\r\n\r\nmore', input)).to.equal(false);
        });
      }
    });

    // Regression test based on bug https://github.com/kpdecker/jsdiff/issues/177
    it('should correctly apply a patch that truncates an entire file', function() {
      const patch = parsePatch(
        '===================================================================\n'
        + '--- index.js\n'
        + '+++ index.js\n'
        + '@@ -1,3 +1,0 @@\n'
        + '-this\n'
        + '-\n'
        + '-tos\n'
        + '\\ No newline at end of file\n'
      );
      const fileContents = 'this\n\ntos';

      expect(applyPatch(fileContents, patch))
        .to.equal('');
    });

    it('should correctly apply a Unix patch whose final added line ends with a literal \\r (no newline at EOF) to a Windows file', () => {
      // Regression test for bug fixed in https://github.com/kpdecker/jsdiff/pull/701
      // The patch is Unix-style (no \\r\\n line endings), but the added line's content ends with a
      // literal '\\r' because the new file has no trailing newline. autoConvertLineEndings must
      // recognise the patch as Unix (not Windows), convert it to match the CRLF source, and apply
      // it correctly — without dropping the literal '\\r'. Previously, isUnix() returned false for
      // such a patch, so no conversion was attempted and applyPatch returned false.
      const oldFileUnix = 'line1\nline2\n';
      const newFileUnix = 'line1\nline3\r'; // final line has literal CR and no trailing newline
      const patch = structuredPatch('test', 'test', oldFileUnix, newFileUnix, undefined, undefined, {context: 0});
      const oldFileWin = 'line1\r\nline2\r\n';
      expect(applyPatch(oldFileWin, patch)).to.equal('line1\r\nline3\r');
    });

    it('should automatically convert a patch with Unix file endings to Windows when patching a Windows file', () => {
      const oldFile = 'foo\r\nbar\r\nbaz\r\nqux\r\n';
      const diffFile =
        'Index: testFileName\n'
        + '===================================================================\n'
        + '--- testFileName\tOld Header\n'
        + '+++ testFileName\tNew Header\n'
        + '@@ -2,2 +2,3 @@\n'
        + '-bar\n'
        + '-baz\n'
        + '+new\n'
        + '+two\n'
        + '+three\n';

      expect(applyPatch(oldFile, diffFile)).to.equal('foo\r\nnew\r\ntwo\r\nthree\r\nqux\r\n');
    });

    it('should automatically convert a patch with Windows file endings to Unix when patching a Unix file', () => {
      const oldFile = 'foo\nbar\nbaz\nqux\n';
      const diffFile =
        'Index: testFileName\r\n'
        + '===================================================================\r\n'
        + '--- testFileName\tOld Header\r\n'
        + '+++ testFileName\tNew Header\r\n'
        + '@@ -2,2 +2,3 @@\r\n'
        + '-bar\r\n'
        + '-baz\r\n'
        + '+new\r\n'
        + '+two\r\n'
        + '+three\r\n';

      expect(applyPatch(oldFile, diffFile)).to.equal('foo\nnew\ntwo\nthree\nqux\n');
    });

    it('should leave line endings in the patch alone if the target file has mixed file endings, even if this means the patch does not apply', () => {
      const oldFile1 = 'foo\r\nbar\nbaz\nqux\n';
      const oldFile2 = 'foo\nbar\r\nbaz\r\nqux\n';
      const diffFile =
        'Index: testFileName\r\n'
        + '===================================================================\r\n'
        + '--- testFileName\tOld Header\r\n'
        + '+++ testFileName\tNew Header\r\n'
        + '@@ -2,2 +2,3 @@\r\n'
        + '-bar\r\n'
        + '-baz\r\n'
        + '+new\r\n'
        + '+two\r\n'
        + '+three\r\n';

      expect(applyPatch(oldFile1, diffFile)).to.equal(false);
      expect(applyPatch(oldFile2, diffFile)).to.equal('foo\nnew\r\ntwo\r\nthree\r\nqux\n');
    });

    it('should not strip a literal carriage return from a no-newline-at-EOF line when patching a Unix file', () => {
      // Regression test for bug fixed in https://github.com/kpdecker/jsdiff/pull/701
      // The final line's content ends with a literal '\r' and has no trailing newline. This '\r' is
      // not a Windows line ending (those are '\r\n'), so autoConvertLineEndings must not strip it -
      // doing so previously corrupted the output, losing the carriage return.
      const oldFile = 'line1\nline2\n';
      const newFile = 'line1\nline2\nline3\r';
      const patch = structuredPatch('test', 'test', oldFile, newFile, undefined, undefined, {context: 0});
      expect(applyPatch(oldFile, patch)).to.equal(newFile);
    });

    it('should leave patch file endings alone if autoConvertLineEndings=false', () => {
      const oldFile = 'foo\r\nbar\r\nbaz\r\nqux\r\n';
      const diffFile =
        'Index: testFileName\n'
        + '===================================================================\n'
        + '--- testFileName\tOld Header\n'
        + '+++ testFileName\tNew Header\n'
        + '@@ -2,2 +2,3 @@\n'
        + '-bar\n'
        + '-baz\n'
        + '+new\n'
        + '+two\n'
        + '+three\n';

      expect(applyPatch(oldFile, diffFile, {autoConvertLineEndings: false})).to.equal(false);
    });

    it('fails if asked to remove a non-existent trailing newline with fuzzFactor 0', () => {
      const oldFile = 'foo\nbar\nbaz\nqux';
      const diffFile =
        'Index: bla\n'
        + '===================================================================\n'
        + '--- bla\tOld Header\n'
        + '+++ bla\tNew Header\n'
        + '@@ -4,1 +4,1 @@\n'
        + '-qux\n'
        + '+qux\n'
        + '\\ No newline at end of file\n';

      expect(applyPatch(oldFile, diffFile)).to.equal(false);
    });

    it('fails if asked to add an EOF newline, with fuzzFactor 0, when one already exists', () => {
      const oldFile = 'foo\nbar\nbaz\nqux\n';
      const diffFile =
        'Index: bla\n'
        + '===================================================================\n'
        + '--- bla\tOld Header\n'
        + '+++ bla\tNew Header\n'
        + '@@ -4,1 +4,1 @@\n'
        + '-qux\n'
        + '\\ No newline at end of file\n'
        + '+qux\n';

      expect(applyPatch(oldFile, diffFile)).to.equal(false);
    });

    it('ignores being asked to remove a non-existent trailing newline if fuzzFactor >0', () => {
      const oldFile = 'foo\nbar\nbaz\nqux';
      const diffFile =
        'Index: bla\n'
        + '===================================================================\n'
        + '--- bla\tOld Header\n'
        + '+++ bla\tNew Header\n'
        + '@@ -4,1 +4,1 @@\n'
        + '-qux\n'
        + '+qux\n'
        + '\\ No newline at end of file\n';

      expect(applyPatch(oldFile, diffFile, {fuzzFactor: 1})).to.equal(oldFile);
    });

    it('ignores being asked to add an EOF newline when one already exists if fuzzFactor>0', () => {
      const oldFile = 'foo\nbar\nbaz\nqux\n';
      const diffFile =
        'Index: bla\n'
        + '===================================================================\n'
        + '--- bla\tOld Header\n'
        + '+++ bla\tNew Header\n'
        + '@@ -4,1 +4,1 @@\n'
        + '-qux\n'
        + '\\ No newline at end of file\n'
        + '+qux\n';

      expect(applyPatch(oldFile, diffFile, {fuzzFactor: 1})).to.equal(oldFile);
    });

    describe('when a no-newline marker follows an unchanged context line', () => {
      const patch = createPatch('f', 'a', 'b\na');

      it('applies when the context line is the actual final line', () => {
        expect(applyPatch('a', patch, {fuzzFactor: 0})).to.equal('b\na');
        expect(applyPatch('x\na', patch, {fuzzFactor: 0})).to.equal('x\nb\na');
      });

      it('rejects a non-final context line with fuzzFactor 0 (which is the default)', () => {
        expect(applyPatch('a\nx', patch, {fuzzFactor: 0})).to.equal(false);
        expect(applyPatch('a\nx', patch)).to.equal(false);
      });

      it('continues searching for a later context match at EOF with fuzzFactor 0', () => {
        expect(applyPatch('a\nx\na', patch, {fuzzFactor: 0})).to.equal('a\nx\nb\na');
      });

      it('rejects an unexpected trailing newline with fuzzFactor 0', () => {
        expect(applyPatch('a\n', patch, {fuzzFactor: 0})).to.equal(false);
      });

      it('permits EOF mismatches with a positive fuzzFactor', () => {
        expect(applyPatch('a\nx', patch, {fuzzFactor: 1})).to.equal('b\na\nx');
        expect(applyPatch('a\n', patch, {fuzzFactor: 1})).to.equal('b\na\n');
      });
    });

    describe('when the last line is changed but both old & new version have no trailing newline...', () => {
      const diffFile = 'Index: file.txt\n' +
        '===================================================================\n' +
        '--- file.txt\n' +
        '+++ file.txt\n' +
        '@@ -1,4 +1,4 @@\n' +
        ' foo\n' +
        ' bar\n' +
        ' baz\n' +
        '-banana\n' +
        '\\ No newline at end of file\n' +
        '+babaco\n' +
        '\\ No newline at end of file\n';

      it('correctly applies the patch to the original source file', () => {
        const oldFile = 'foo\nbar\nbaz\nbanana';
        expect(applyPatch(oldFile, diffFile)).to.equal('foo\nbar\nbaz\nbabaco');
      });

      it('fails if fuzzFactor=0 and the source file has an unexpected trailing newline', () => {
        const oldFile = 'foo\nbar\nbaz\nbanana\n';
        expect(applyPatch(oldFile, diffFile)).to.equal(false);
      });

      it('ignores an unexpected trailing newline if fuzzFactor > 0', () => {
        const oldFile = 'foo\nbar\nbaz\nbanana\n';
        expect(applyPatch(oldFile, diffFile, {fuzzFactor: 1})).to.equal('foo\nbar\nbaz\nbabaco\n');
      });

      it("ignores extra lines, even with fuzzFactor = 0, as long as there's no newline at EOF", () => {
        const oldFile = 'foo\nbar\nbaz\nbanana\nqux';
        expect(applyPatch(oldFile, diffFile)).to.equal('foo\nbar\nbaz\nbabaco\nqux');
      });
    });

    it('rejects negative or non-integer fuzz factors', () => {
      expect(() => {
        applyPatch(
          'line2\n'
          + 'line3\n'
          + 'line5\n',

          'Index: test\n'
          + '===================================================================\n'
          + '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' line2\n'
          + ' line3\n'
          + '+line4\n'
          + ' line5\n',

          {fuzzFactor: -1}
        );
      }).to['throw']('fuzzFactor must be a non-negative integer');

      expect(() => {
        applyPatch(
          'line2\n'
          + 'line3\n'
          + 'line5\n',

          'Index: test\n'
          + '===================================================================\n'
          + '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' line2\n'
          + ' line3\n'
          + '+line4\n'
          + ' line5\n',

          {fuzzFactor: 1.5}
        );
      }).to['throw']('fuzzFactor must be a non-negative integer');
    });
  });

  describe('#applyPatches', function() {
    it('should not load files when applying an empty multi-file patch', function() {
      let completed = 0;
      applyPatches('', {
        loadFile() { throw new Error('No file should be loaded'); },
        patched() { throw new Error('No file should be patched'); },
        complete(error) {
          expect(error).to.equal(undefined);
          completed++;
        }
      });
      expect(completed).to.equal(1);
    });


    const patch =
          'Index: test\n'
          + '===================================================================\n'
          + '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' line2\n'
          + ' line3\n'
          + '+line4\n'
          + ' line5\n'
          + 'Index: test2\n'
          + '===================================================================\n'
          + '--- test\theader1\n'
          + '+++ test\theader2\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' foo2\n'
          + ' foo3\n'
          + '+foo4\n'
          + ' foo5\n';
    const contents = {
      test:
          'line2\n'
          + 'line3\n'
          + 'line5\n',
      test2:
          'foo2\n'
          + 'foo3\n'
          + 'foo5\n'
    };
    const expected = {
      test:
          'line2\n'
          + 'line3\n'
          + 'line4\n'
          + 'line5\n',
      test2:
          'foo2\n'
          + 'foo3\n'
          + 'foo4\n'
          + 'foo5\n'
    };

    it('should handle errors on complete', function(done) {
      const expected = new Error();

      applyPatches(patch, {
        loadFile(index, callback) {
          callback(undefined, contents[index.index]);
        },
        patched(index, content, callback) {
          callback(expected);
        },
        complete(err) {
          expect(err)
              .to.equal(expected)
              .to.not.be.undefined;

          done();
        }
      });
    });

    it('should handle multiple files', function(done) {
      applyPatches(patch, {
        loadFile(index, callback) {
          callback(undefined, contents[index.index]);
        },
        patched(index, content, callback) {
          expect(content)
              .to.equal(expected[index.index])
              .to.not.be.undefined;

          callback();
        },
        complete: done
      });
    });
    it('should handle parsed patches', function(done) {
      applyPatches(parsePatch(patch), {
        loadFile(index, callback) {
          callback(undefined, contents[index.index]);
        },
        patched(index, content, callback) {
          expect(content)
              .to.equal(expected[index.index])
              .to.not.be.undefined;

          callback();
        },
        complete: done
      });
    });
    it('should propagate errors', function(done) {
      applyPatches(patch, {
        loadFile(index, callback) {
          callback(new Error('foo'));
        },
        complete(err) {
          expect(err).to.match(/foo/);
          done();
        }
      });
    });
    it('should handle patches without Index', function(done) {
      const patch =
            '===================================================================\n'
            + '--- test\theader1\n'
            + '+++ test\theader2\n'
            + '@@ -1,3 +1,4 @@\n'
            + ' line2\n'
            + ' line3\n'
            + '+line4\n'
            + ' line5\n'
            + '===================================================================\n'
            + '--- test2\theader1\n'
            + '+++ test2\theader2\n'
            + '@@ -1,3 +1,4 @@\n'
            + ' foo2\n'
            + ' foo3\n'
            + '+foo4\n'
            + ' foo5\n';

      applyPatches(patch, {
        loadFile(index, callback) {
          callback(undefined, contents[index.oldFileName]);
        },
        patched(index, content, callback) {
          expect(content)
              .to.equal(expected[index.newFileName])
              .to.not.be.undefined;

          callback();
        },
        complete: done
      });
    });

    it('should handle file names containing spaces', done => {
      const patch =
        `===================================================================
--- test file\theader1
+++ test file\theader2
@@ -1,2 +1,3 @@
 line1
+line2
 line3
===================================================================
--- test file 2\theader1
+++ test file 2\theader2
@@ -1,2 +1,3 @@
 foo1
+foo2
 foo3
`;

      const contents = {
        'test file':
          `line1
line3
`,
        'test file 2':
          `foo1
foo3
`
      };

      const expected = {
        'test file':
          `line1
line2
line3
`,
        'test file 2':
          `foo1
foo2
foo3
`
      };

      applyPatches(patch, {
        loadFile(index, callback) {
          callback(undefined, contents[index.oldFileName]);
        },
        patched(index, content, callback) {
          expect(content)
              .to.equal(expected[index.newFileName])
              .to.not.be.undefined;

          callback();
        },
        complete: done
      });
    });

    describe('callback scheduling', function() {
      function makePatches(count) {
        return Array.from({length: count}, (_, i) =>
          structuredPatch(`file${i}.txt`, `file${i}.txt`, 'before\n', 'after\n', 'old header', 'new header')
        );
      }

      it('should synchronously apply thousands of files without overflowing the stack', function() {
        this.timeout(10000);
        const patches = makePatches(5000);
        let loaded = 0, written = 0, completed = 0;
        const loadedObjects = [];
        applyPatches(patches, {
          loadFile(index, callback) {
            expect(index.oldFileName).to.equal(`file${loaded}.txt`);
            expect(index.oldHeader).to.equal('old header');
            loadedObjects.push(index);
            loaded++;
            callback(undefined, 'before\n');
          },
          patched(index, content, callback) {
            expect(index).to.equal(loadedObjects[written]);
            expect(index.newFileName).to.equal(`file${written}.txt`);
            expect(index.newHeader).to.equal('new header');
            expect(content).to.equal('after\n');
            written++;
            callback();
          },
          complete(error) {
            expect(error).to.equal(undefined);
            completed++;
          }
        });
        expect(loaded).to.equal(5000);
        expect(written).to.equal(5000);
        expect(completed).to.equal(1);
      });

      it('should handle patches one at a time even with async callbacks', function(done) {
        const patches = makePatches(3), events = [];
        applyPatches(patches, {
          loadFile(index, callback) {
            events.push(`load ${index.oldFileName}`);
            function respond() { callback(undefined, 'before\n'); }
            // This delay (and similar below) ensure that, if the patches are racing, they will
            // complete out of order. (This shouldn't happen, since they shouldn't be racing.)
            const delay = index.oldFileName == 'file1.txt' ? 200 : 0;
            setTimeout(respond, delay);
          },
          patched(index, content, callback) {
            expect(content).to.equal('after\n');
            events.push(`write ${index.newFileName}`);
            function respond() { callback(); }
            const delay = index.oldFileName == 'file1.txt' ? 200 : 0;
            setTimeout(respond, delay);
          },
          complete(error) {
            expect(events).to.deep.equal([
              'load file0.txt', 'write file0.txt',
              'load file1.txt', 'write file1.txt',
              'load file2.txt', 'write file2.txt'
            ]);
            done(error);
          }
        });
      });

      it('should support mixed synchronous and asynchronous hooks in one batch', function(done) {
        const events = [], expected = [];
        for (let i = 0; i < 12; i++) { expected.push(`load file${i}.txt`, `write file${i}.txt`); }
        let completed = 0;
        applyPatches(makePatches(12), {
          loadFile(index, callback) {
            events.push(`load ${index.oldFileName}`);
            const fileI = Number(index.oldFileName.slice(4, -4)) % 4;
            function respond() { callback(undefined, 'before\n'); }
            if (fileI === 1 || fileI === 3) { setTimeout(respond, 0); } else { respond(); }
          },
          patched(index, content, callback) {
            events.push(`write ${index.newFileName}`);
            expect(content).to.equal('after\n');
            const fileI = Number(index.newFileName.slice(4, -4)) % 4;
            function respond() { callback(); }
            if (fileI === 2 || fileI === 3) { setTimeout(respond, 0); } else { respond(); }
          },
          complete(error) {
            expect(events).to.deep.equal(expected);
            expect(++completed).to.equal(1);
            done(error);
          }
        });
      });

      it('should complete an empty patch array synchronously', function() {
        let completed = 0;
        applyPatches([], {
          loadFile() { throw new Error('No files should load'); },
          patched() { throw new Error('No files should be patched'); },
          complete(error) {
            expect(error).to.equal(undefined);
            completed++;
          }
        });
        expect(completed).to.equal(1);
      });

      it('should leave failed-patch handling to the patched callback', function() {
        const results = [];
        let completed = 0;
        applyPatches(makePatches(2), {
          loadFile(index, callback) {
            callback(undefined, index.oldFileName === 'file0.txt' ? 'different\n' : 'before\n');
          },
          patched(index, content, callback) {
            results.push(content);
            callback();
          },
          complete(error) {
            expect(error).to.equal(undefined);
            completed++;
          }
        });
        expect(results).to.deep.equal([false, 'after\n']);
        expect(completed).to.equal(1);
      });
    });
  });
});
