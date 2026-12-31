import {parsePatch} from '../../libesm/patch/parse.js';
import {createPatch} from '../../libesm/patch/create.js';

import {expect} from 'chai';

describe('patch/parse', function() {
  describe('#parse', function() {
    it('should parse an empty patch as an empty array', function() {
      expect(parsePatch('')).to.eql([]);
    });

    it('should parse basic patches', function() {
      expect(parsePatch(
`@@ -1,3 +1,4 @@
 line2
 line3
+line4
 line5`))
        .to.eql([{
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line2',
                ' line3',
                '+line4',
                ' line5'
              ]
            }
          ]
        }]);
    });
    it('should parse a stripped blank context line at the end of the final hunk', function() {
      // GNU diff --suppress-blank-empty omits the space on empty context lines.
      expect(parsePatch('@@ -1,2 +1,2 @@\n-old\n+new\n\n')[0].hunks[0].lines)
        .to.eql(['-old', '+new', '']);
    });
    it('should parse single line hunks', function() {
      expect(parsePatch(
`@@ -1 +1 @@
-line3
+line4`))
        .to.eql([{
          hunks: [
            {
              oldStart: 1, oldLines: 1,
              newStart: 1, newLines: 1,
              lines: [
                '-line3',
                '+line4'
              ]
            }
          ]
        }]);
    });
    it('should parse multiple hunks', function() {
      expect(parsePatch(
`@@ -1,3 +1,4 @@
 line2
 line3
+line4
 line5
@@ -4,4 +1,3 @@
 line2
 line3
-line4
 line5`))
        .to.eql([{
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line2',
                ' line3',
                '+line4',
                ' line5'
              ]
            },
            {
              oldStart: 4, oldLines: 4,
              newStart: 1, newLines: 3,
              lines: [
                ' line2',
                ' line3',
                '-line4',
                ' line5'
              ]
            }
          ]
        }]);
    });
    it('should parse single index patches', function() {
      expect(parsePatch(
`Index: test
===================================================================
--- from\theader1
+++ to\theader2
@@ -1,3 +1,4 @@
 line2
 line3
+line4
 line5`))
        .to.eql([{
          index: 'test',
          oldFileName: 'from',
          oldHeader: 'header1',
          newFileName: 'to',
          newHeader: 'header2',
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line2',
                ' line3',
                '+line4',
                ' line5'
              ]
            }
          ]
        }]);
    });
    it('should parse multiple index files', function() {
      expect(parsePatch(
`Index: test
===================================================================
--- from\theader1
+++ to\theader2
@@ -1,3 +1,4 @@
 line2
 line3
+line4
 line5
Index: test2
===================================================================
--- from\theader1
+++ to\theader2
@@ -1,3 +1,4 @@
 line2
 line3
+line4
 line5`))
        .to.eql([{
          index: 'test',
          oldFileName: 'from',
          oldHeader: 'header1',
          newFileName: 'to',
          newHeader: 'header2',
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line2',
                ' line3',
                '+line4',
                ' line5'
              ]
            }
          ]
        }, {
          index: 'test2',
          oldFileName: 'from',
          oldHeader: 'header1',
          newFileName: 'to',
          newHeader: 'header2',
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line2',
                ' line3',
                '+line4',
                ' line5'
              ]
            }
          ]
        }]);
    });

    it('should parse the header format used by Mercurial', function() {
      // (At least, Mercurial is the only tool I could find that uses this
      // format. Claude was unable to suggest any other tool that would produce
      // this format, and I don't know of any either. See
      // https://claude.ai/share/51e202d0-9da0-4dfa-a4a4-d6c6b476b300.)
      //
      // Support for this got added by Kevin in commit:
      // 0c9dd6d0e622d8a32b441b45baa797a7e86a4c55
      //
      // I find it a bit odd that (at the time of adding this test) our header
      // parsing has special handling for Mercurial's diff format but does not
      // support Git's format (given Git is much more popular). I also find it
      // a bit odd that we discard the information in the header about what
      // revisions are being diffed and preserve only the filename (which is
      // available anyway via the lines below, and exposed by us in the
      // oldFileName and newFileName fields). But for now I am just trying to
      // document and test the current state of things.
      //
      // -- ExplodingCabbage

      // (Patch below was produced by running `hg diff -r 0 -r 1` in the
      // Mercurial repo for Mercurial itself.)
      const patchStr = `diff -r 9117c6561b0b -r 273ce12ad8f1 .hgignore
--- /dev/null	Thu Jan 01 00:00:00 1970 +0000
+++ b/.hgignore	Tue May 03 13:27:13 2005 -0800
@@ -0,0 +1,1 @@
+.*~
diff -r 9117c6561b0b -r 273ce12ad8f1 README
--- a/README	Tue May 03 13:16:10 2005 -0800
+++ b/README	Tue May 03 13:27:13 2005 -0800
@@ -69,6 +69,10 @@

 Network support (highly experimental):

+ # pull the self-hosting hg repo
+ foo$ hg init
+ foo$ hg merge http://selenic.com/hg/
+
  # export your .hg directory as a directory on your webserver
  foo$ ln -s .hg ~/public_html/hg-linux

@@ -76,5 +80,10 @@
  bar$ hg merge http://foo/~user/hg-linux

  This is just a proof of concept of grabbing byte ranges, and is not
- expected to perform well.
+ expected to perform well. Fixing this needs some pipelining to reduce
+ the number of round trips. See zsync for a similar approach.

+ Another approach which does perform well right now is to use rsync.
+ Simply rsync the remote repo to a read-only local copy and then do a
+ local pull.
+
`;

      const patchObj = parsePatch(patchStr);
      expect(patchObj).to.deep.equals([
        {
          // Parsed from line `diff -r 9117c6561b0b -r 273ce12ad8f1 .hgignore`:
          index: '.hgignore',
          // Parsed from line `--- /dev/null	Thu Jan 01 00:00:00 1970 +0000`:
          oldFileName: '/dev/null',
          oldHeader: 'Thu Jan 01 00:00:00 1970 +0000',
          // Parsed from line `+++ b/.hgignore	Tue May 03 13:27:13 2005 -0800`:
          newFileName: 'b/.hgignore',
          newHeader: 'Tue May 03 13:27:13 2005 -0800',
          hunks: [
            {
              oldStart: 1,
              oldLines: 0,
              newStart: 1,
              newLines: 1,
              lines: [
                '+.*~'
              ]
            }
          ]
        },
        {
          index: 'README',
          oldFileName: 'a/README',
          oldHeader: 'Tue May 03 13:16:10 2005 -0800',
          newFileName: 'b/README',
          newHeader: 'Tue May 03 13:27:13 2005 -0800',
          hunks: [
            {
              oldStart: 69,
              oldLines: 6,
              newStart: 69,
              newLines: 10,
              lines: [
                '',
                ' Network support (highly experimental):',
                '',
                '+ # pull the self-hosting hg repo',
                '+ foo$ hg init',
                '+ foo$ hg merge http://selenic.com/hg/',
                '+',
                '  # export your .hg directory as a directory on your webserver',
                '  foo$ ln -s .hg ~/public_html/hg-linux',
                ''
              ]
            },
            {
              oldStart: 76,
              oldLines: 5,
              newStart: 80,
              newLines: 10,
              lines: [
                '  bar$ hg merge http://foo/~user/hg-linux',
                '',
                '  This is just a proof of concept of grabbing byte ranges, and is not',
                '- expected to perform well.',
                '+ expected to perform well. Fixing this needs some pipelining to reduce',
                '+ the number of round trips. See zsync for a similar approach.',
                '',
                '+ Another approach which does perform well right now is to use rsync.',
                '+ Simply rsync the remote repo to a read-only local copy and then do a',
                '+ local pull.',
                '+'
              ]
            }
          ]
        }
      ]);
    });

    it('should parse multi-file output from GNU `diff -u -r`', function() {
      // GNU `diff -u -r` (recursive unified diff) produces a `diff -u -r ...`
      // header before each file.
      expect(parsePatch(
`diff -u -r old/file1.txt new/file1.txt
--- old/file1.txt\t2026-01-01 00:00:00.000000000 +0000
+++ new/file1.txt\t2026-01-01 00:00:00.000000000 +0000
@@ -1,3 +1,4 @@
 alpha
+beta
 gamma
 delta
diff -u -r old/file2.txt new/file2.txt
--- old/file2.txt\t2026-01-01 00:00:00.000000000 +0000
+++ new/file2.txt\t2026-01-01 00:00:00.000000000 +0000
@@ -1,3 +1,3 @@
 one
-two
+TWO
 three`))
        .to.eql([{
          oldFileName: 'old/file1.txt',
          oldHeader: '2026-01-01 00:00:00.000000000 +0000',
          newFileName: 'new/file1.txt',
          newHeader: '2026-01-01 00:00:00.000000000 +0000',
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' alpha',
                '+beta',
                ' gamma',
                ' delta'
              ]
            }
          ]
        }, {
          oldFileName: 'old/file2.txt',
          oldHeader: '2026-01-01 00:00:00.000000000 +0000',
          newFileName: 'new/file2.txt',
          newHeader: '2026-01-01 00:00:00.000000000 +0000',
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 3,
              lines: [
                ' one',
                '-two',
                '+TWO',
                ' three'
              ]
            }
          ]
        }]);
    });

    it('should tolerate `Only in` lines from GNU `diff -r`', function() {
      // When comparing directories, `diff -r` emits `Only in <dir>: <file>`
      // for files that exist on only one side. These appear between file diffs.
      expect(parsePatch(
`diff -u -r old/file1.txt new/file1.txt
--- old/file1.txt\t2026-01-01
+++ new/file1.txt\t2026-01-01
@@ -1,2 +1,3 @@
 alpha
 beta
+gamma
Only in old: removed.txt
Only in new: added.txt
diff -u -r old/file2.txt new/file2.txt
--- old/file2.txt\t2026-01-01
+++ new/file2.txt\t2026-01-01
@@ -1,3 +1,3 @@
 one
-two
+TWO
 three`))
        .to.have.length(2);
    });

    it('should tolerate SVN property change sections between file diffs', function() {
      // `svn diff` can emit `Property changes on:` sections after a file's
      // hunks. These are not part of the unified diff format but appear
      // interspersed with it in SVN output.
      expect(parsePatch(
`Index: file.txt
===================================================================
--- file.txt\t(revision 1)
+++ file.txt\t(working copy)
@@ -1,3 +1,4 @@
 alpha
+beta
 gamma
 delta

Property changes on: file.txt
___________________________________________________________________
Added: svn:eol-style
## -0,0 +1 ##
+native
Index: other.txt
===================================================================
--- other.txt\t(revision 1)
+++ other.txt\t(working copy)
@@ -1 +1 @@
-old
+new`))
        .to.eql([{
          index: 'file.txt',
          oldFileName: 'file.txt',
          oldHeader: '(revision 1)',
          newFileName: 'file.txt',
          newHeader: '(working copy)',
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' alpha',
                '+beta',
                ' gamma',
                ' delta'
              ]
            }
          ]
        }, {
          index: 'other.txt',
          oldFileName: 'other.txt',
          oldHeader: '(revision 1)',
          newFileName: 'other.txt',
          newHeader: '(working copy)',
          hunks: [
            {
              oldStart: 1, oldLines: 1,
              newStart: 1, newLines: 1,
              lines: [
                '-old',
                '+new'
              ]
            }
          ]
        }]);
    });

    it('should tolerate trailing garbage after the last hunk', function() {
      // GNU `patch` ignores trailing content that doesn't look like part of
      // a patch, and so should we.
      expect(parsePatch(
`--- file.txt
+++ file.txt
@@ -1,3 +1,4 @@
 alpha
+beta
 gamma
 delta
This is trailing garbage
More garbage here`))
        .to.eql([{
          oldFileName: 'file.txt',
          oldHeader: '',
          newFileName: 'file.txt',
          newHeader: '',
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' alpha',
                '+beta',
                ' gamma',
                ' delta'
              ]
            }
          ]
        }]);
    });

    it('should ignore the signature after the last hunk of a `git format-patch` email', function() {
      // `git format-patch` ends each email with a `-- ` line followed by a
      // signature (the Git version number, by default).
      expect(parsePatch(
          'From 6e7f6fce09cfc088fe20446ebcfd02fc35541947 Mon Sep 17 00:00:00 2001\n'
          + 'From: A U Thor <author@example.com>\n'
          + 'Date: Fri, 23 Oct 2026 12:56:36 +0300\n'
          + 'Subject: [PATCH] Add line3\n'
          + '\n'
          + '---\n'
          + ' file.txt | 1 +\n'
          + ' 1 file changed, 1 insertion(+)\n'
          + '\n'
          + 'diff --git a/file.txt b/file.txt\n'
          + 'index cc8654b..84275f9 100644\n'
          + '--- a/file.txt\n'
          + '+++ b/file.txt\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' line1\n'
          + ' line2\n'
          + '+line3\n'
          + ' line4\n'
          + '-- \n'
          + '2.50.1\n'
          + '\n'))
        .to.eql([{
          oldFileName: 'a/file.txt',
          oldHeader: '',
          newFileName: 'b/file.txt',
          newHeader: '',
          isGit: true,
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line1',
                ' line2',
                '+line3',
                ' line4'
              ]
            }
          ]
        }]);
    });

    it('should parse a multi-email `git format-patch --stdout` series', function() {
      // The second email deletes a line consisting of `- `, which appears in
      // the hunk as `-- `; inside the hunk's line counts, that is still a
      // deletion.
      expect(parsePatch(
          'From 6e7f6fce09cfc088fe20446ebcfd02fc35541947 Mon Sep 17 00:00:00 2001\n'
          + 'From: A U Thor <author@example.com>\n'
          + 'Date: Fri, 23 Oct 2026 12:56:36 +0300\n'
          + 'Subject: [PATCH 1/2] Add line3\n'
          + '\n'
          + '---\n'
          + ' file.txt | 1 +\n'
          + ' 1 file changed, 1 insertion(+)\n'
          + '\n'
          + 'diff --git a/file.txt b/file.txt\n'
          + 'index cc8654b..84275f9 100644\n'
          + '--- a/file.txt\n'
          + '+++ b/file.txt\n'
          + '@@ -1,3 +1,4 @@\n'
          + ' line1\n'
          + ' line2\n'
          + '+line3\n'
          + ' line4\n'
          + '-- \n'
          + '2.50.1\n'
          + '\n'
          + '\n'
          + 'From 1f2a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c Mon Sep 17 00:00:00 2001\n'
          + 'From: A U Thor <author@example.com>\n'
          + 'Date: Fri, 23 Oct 2026 12:57:10 +0300\n'
          + 'Subject: [PATCH 2/2] Remove the empty bullet\n'
          + '\n'
          + '---\n'
          + ' notes.md | 1 -\n'
          + ' 1 file changed, 1 deletion(-)\n'
          + '\n'
          + 'diff --git a/notes.md b/notes.md\n'
          + 'index 2b1c3d4..5e6f7a8 100644\n'
          + '--- a/notes.md\n'
          + '+++ b/notes.md\n'
          + '@@ -1,3 +1,2 @@\n'
          + ' alpha\n'
          + '-- \n'
          + ' beta\n'
          + '-- \n'
          + '2.50.1\n'
          + '\n'))
        .to.eql([{
          oldFileName: 'a/file.txt',
          oldHeader: '',
          newFileName: 'b/file.txt',
          newHeader: '',
          isGit: true,
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line1',
                ' line2',
                '+line3',
                ' line4'
              ]
            }
          ]
        }, {
          oldFileName: 'a/notes.md',
          oldHeader: '',
          newFileName: 'b/notes.md',
          newHeader: '',
          isGit: true,
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 2,
              lines: [
                ' alpha',
                '-- ',
                ' beta'
              ]
            }
          ]
        }]);
    });

    it('should tolerate garbage between file headers and hunks', function() {
      // GNU `patch` ignores unrecognized lines between the --- / +++ headers
      // and the first @@ hunk header, and so do we.
      expect(parsePatch(
`--- file.txt
+++ file.txt
some garbage here
more garbage
@@ -1,3 +1,4 @@
 alpha
+beta
 gamma
 delta`))
        .to.eql([{
          oldFileName: 'file.txt',
          oldHeader: '',
          newFileName: 'file.txt',
          newHeader: '',
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' alpha',
                '+beta',
                ' gamma',
                ' delta'
              ]
            }
          ]
        }]);
    });

    it('should parse multiple files without the Index line', function() {
      expect(parsePatch(
`--- from\theader1
+++ to\theader2
@@ -1,3 +1,4 @@
 line2
 line3
+line4
 line5
--- from\theader1
+++ to\theader2
@@ -1,3 +1,4 @@
 line2
 line3
+line4
 line5`))
        .to.eql([{
          oldFileName: 'from',
          oldHeader: 'header1',
          newFileName: 'to',
          newHeader: 'header2',
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line2',
                ' line3',
                '+line4',
                ' line5'
              ]
            }
          ]
        }, {
          oldFileName: 'from',
          oldHeader: 'header1',
          newFileName: 'to',
          newHeader: 'header2',
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line2',
                ' line3',
                '+line4',
                ' line5'
              ]
            }
          ]
        }]);
    });

 it('should parse patches with filenames having quotes and back slashes', function() {
      expect(parsePatch(
`Index: test
===================================================================
--- "from\\\\a\\\\file\\\\with\\\\quotes\\\\and\\\\backslash"\theader1
+++ "to\\\\a\\\\file\\\\with\\\\quotes\\\\and\\\\backslash"\theader2
@@ -1,3 +1,4 @@
 line2
 line3
+line4
 line5`))
        .to.eql([{
          index: 'test',
          oldFileName: 'from\\a\\file\\with\\quotes\\and\\backslash',
          oldHeader: 'header1',
          newFileName: 'to\\a\\file\\with\\quotes\\and\\backslash',
          newHeader: 'header2',
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line2',
                ' line3',
                '+line4',
                ' line5'
              ]
            }
          ]
        }]);
    });

    it('should note added EOFNL', function() {
      expect(parsePatch(
`@@ -1,1 +0,0 @@
-line5
\\ No newline at end of file`))
        .to.eql([{
          hunks: [
            {
              oldStart: 1, oldLines: 1,
              newStart: 1, newLines: 0,
              lines: [
                '-line5',
                '\\ No newline at end of file'
              ]
            }
          ]
        }]);
    });
    it('should note removed EOFNL', function() {
      expect(parsePatch(
`@@ -0,0 +1 @@
+line5
\\ No newline at end of file`))
        .to.eql([{
          hunks: [
            {
              oldStart: 1, oldLines: 0,
              newStart: 1, newLines: 1,
              lines: [
                '+line5',
                '\\ No newline at end of file'
              ]
            }
          ]
        }]);
    });
    it('should ignore context no EOFNL', function() {
      expect(parsePatch(
`@@ -1 +1,2 @@
+line4
 line5
\\ No newline at end of file`))
        .to.eql([{
          hunks: [
            {
              oldStart: 1, oldLines: 1,
              newStart: 1, newLines: 2,
              lines: [
                '+line4',
                ' line5',
                '\\ No newline at end of file'
              ]
            }
          ]
        }]);
    });

    it('should throw if --- and +++ file headers are not paired', function() {
      expect(function() {
        parsePatch('Index: foo\n+++ bar\nblah');
      }).to['throw']('Missing "--- ..." file header for bar');
      expect(function() {
        parsePatch('--- bar\n@@ -1 +1 @@\n-old\n+new');
      }).to['throw']('Missing "+++ ..." file header for bar');
    });

    it('should perform sanity checks on line numbers', function() {
      parsePatch('@@ -1 +1 @@');

      expect(function() {
        parsePatch('@@ -1 +1,4 @@');
      }).to['throw']('New line count did not match for hunk at line 1; expected 4 but got 0');
      expect(function() {
        parsePatch('@@ -1,4 +1 @@');
      }).to['throw']('Old line count did not match for hunk at line 1; expected 4 but got 0');
    });



    it('should handle OOM case', function() {
      parsePatch('Index: \n===================================================================\n--- \n+++ \n@@ -1,1 +1,2 @@\n-1\n\\ No newline at end of file\n+1\n+2\n');
    });

    it('should treat vertical tabs like ordinary characters', function() {
      // Patch below was generated as follows:
      // 1. From Node, run:
      //      fs.writeFileSync("foo", "foo\nbar\vbar\nbaz\nqux")
      //      fs.writeFileSync("bar", "foo\nbarry\vbarry\nbaz\nqux")
      // 2. From shell, run:
      //      diff -u foo bar > diff.txt
      // 3. From Node, run
      //      fs.readFileSync("diff.txt")
      //    and copy the string literal you get.
      // This patch illustrates how the Unix `diff` and `patch` tools handle
      // characters like vertical tabs - namely, they simply treat them as
      // ordinary characters, NOT as line breaks. JsDiff used to treat them as
      // line breaks but this breaks its parsing of patches like this one; this
      // test was added to demonstrate the brokenness and prevent us from
      // reintroducing it.
      const patch = '--- foo\t2023-12-20 16:11:20.908225554 +0000\n' +
      '+++ bar\t2023-12-20 16:11:34.391473579 +0000\n' +
      '@@ -1,4 +1,4 @@\n' +
      ' foo\n' +
      '-bar\x0Bbar\n' +
      '+barry\x0Bbarry\n' +
      ' baz\n' +
      ' qux\n' +
      '\\ No newline at end of file\n';

      expect(parsePatch(patch)).to.eql([
        {
          oldFileName: 'foo',
          oldHeader: '2023-12-20 16:11:20.908225554 +0000',
          newFileName: 'bar',
          newHeader: '2023-12-20 16:11:34.391473579 +0000',
          hunks: [
            {
              oldStart: 1,
              oldLines: 4,
              newStart: 1,
              newLines: 4,
              lines: [
                ' foo',
                '-bar\x0Bbar',
                '+barry\x0Bbarry',
                ' baz',
                ' qux',
                '\\ No newline at end of file'
              ]
            }
          ]
        }
      ]);
    });

    it('should treat vertical tabs in a way consistent with createPatch', function() {
      // This is basically the same as the test above, but this time we create
      // the patch USING JsDiff instead of testing one created with Unix diff
      const patch = createPatch('foo', 'foo\nbar\vbar\nbaz\nqux', 'foo\nbarry\vbarry\nbaz\nqux');

      expect(parsePatch(patch)).to.eql([
        {
          oldFileName: 'foo',
          oldHeader: '',
          newFileName: 'foo',
          newHeader: '',
          index: 'foo',
          hunks: [
            {
              oldStart: 1,
              oldLines: 4,
              newStart: 1,
              newLines: 4,
              lines: [
                ' foo',
                '-bar\x0Bbar',
                '+barry\x0Bbarry',
                ' baz',
                ' qux',
                '\\ No newline at end of file'
              ]
            }
          ]
        }
      ]);
    });

    it('should treat non-ASCII line break characters \\u2028 and \\u2029 like ordinary characters', () => {
      // Regression test for nasty denial-of-service vulnerability fixed by
      // https://github.com/kpdecker/jsdiff/pull/649
      const patch = 'Index: t\u2028e\u2028s\u2028t\n' +
      '--- f\u2028o\u2028o\t2023-12-20\u202816:11:20.908225554\u2028+0000\u2028\n' +
      '+++ b\u2028a\u2028r\t2023-12-20\u202816:11:34.391473579\u2028+0000\u2028\n' +
      '@@ -1,4 +1,4 @@\n' +
      ' foo\n' +
      '-bar\u2028bar\n' +
      '+barry\u2028barry\n' +
      ' baz\n' +
      ' qux\n' +
      '\\ No newline at end of file\n';
      expect(parsePatch(patch)).to.eql([
        {
          oldFileName: 'f\u2028o\u2028o',
          oldHeader: '2023-12-20\u202816:11:20.908225554\u2028+0000',
          newFileName: 'b\u2028a\u2028r',
          newHeader: '2023-12-20\u202816:11:34.391473579\u2028+0000',
          index: 't\u2028e\u2028s\u2028t',
          hunks: [
            {
              oldStart: 1,
              oldLines: 4,
              newStart: 1,
              newLines: 4,
              lines: [
                ' foo',
                '-bar\u2028bar',
                '+barry\u2028barry',
                ' baz',
                ' qux',
                '\\ No newline at end of file'
              ]
            }
          ]
        }
      ]);
    });

    it('should tolerate patches with extra trailing newlines after hunks', () => {
      // Regression test for https://github.com/kpdecker/jsdiff/issues/524
      // Not only are these considered valid by GNU patch, but jsdiff's own formatPatch method
      // emits patches like this, which jsdiff used to then be unable to parse!
      const patchStr = `--- foo\t2024-06-14 22:16:31.444276792 +0100
+++ bar\t2024-06-14 22:17:14.910611219 +0100
@@ -1,7 +1,7 @@
 first
 second
 third
-fourth
-fifth
+vierte
+fünfte
 sixth
 seventh

`;
      expect(parsePatch(patchStr)).to.eql([{
        oldFileName: 'foo',
        oldHeader: '2024-06-14 22:16:31.444276792 +0100',
        newFileName: 'bar',
        newHeader: '2024-06-14 22:17:14.910611219 +0100',
        hunks: [
          {
            oldStart: 1,
            oldLines: 7,
            newStart: 1,
            newLines: 7,
            lines: [
              ' first',
              ' second',
              ' third',
              '-fourth',
              '-fifth',
              '+vierte',
              '+fünfte',
              ' sixth',
              ' seventh'
            ]
          }
        ]
      }]);
    });

    it("shouldn't be caught out by removal/addition of lines starting with -- or ++", () => {
      // The patch below is a valid patch generated by diffing this file, foo:

      // first
      // second
      // third
      // -- bla
      // fifth
      // sixth

      // against this file, bar:

      // first
      // second
      // third
      // ++ bla
      // fifth
      // sixth
      // seventh

      // with the command `diff -u0 foo bar`. (All lines in `foo` and `bar` have no leading
      // whitespace and a trailing LF.)

      // This is effectively an adversarial example meant to catch out a parser that tries to
      // detect the end of a file in a multi-file diff by looking for lines starting with '---',
      // '+++', and then '@@'. jsdiff used to do this. However, as this example illustrates, it is
      // unsound, since the '---' and '+++' lines might actually just represent the deletion and
      // insertion of lines starting with '--' and '++'. The only way to disambiguate these
      // interpretations is to heed the line counts in the @@ hunk headers; you *cannot* reliably
      // determine where a hunk or file ends in a unified diff patch without heeding those line
      // counts.

      const patchStr = `--- foo\t2024-06-14 21:57:04.341065736 +0100
+++ bar\t2024-06-14 22:00:57.988080321 +0100
@@ -4 +4 @@
--- bla
+++ bla
@@ -6,0 +7 @@
+seventh
`;

      expect(parsePatch(patchStr)).to.eql([{
        oldFileName: 'foo',
        oldHeader: '2024-06-14 21:57:04.341065736 +0100',
        newFileName: 'bar',
        newHeader: '2024-06-14 22:00:57.988080321 +0100',
        hunks: [
          { oldStart: 4, oldLines: 1, newStart: 4, newLines: 1, lines: ['--- bla', '+++ bla'] },
          { oldStart: 7, oldLines: 0, newStart: 7, newLines: 1, lines: ['+seventh'] }
        ]
      }]);
    });

    it('should emit an error if a hunk has wrong line counts causing extra hunk-body lines to spill out', () => {
      // The hunk declares oldLines=2, newLines=2, so the parser consumes
      // ' a', '-b', '+B' and then stops. The next line ' c' starts with
      // a space (context line) immediately after the hunk ended, which
      // indicates the line counts were wrong.
      const patchStr = `--- file.txt
+++ file.txt
@@ -1,2 +1,2 @@
 a
-b
+B
 c
 d
 e`;

      // eslint-disable-next-line dot-notation
      expect(() => {parsePatch(patchStr);}).to.throw(/Hunk at line 3 has more lines than expected/);
    });

    it('should still emit an error if a deletion line spills out of a hunk before a `-- ` signature line', () => {
      // Only the `-- ` line itself is allowed to follow a hunk; the '-c' line
      // before it means the line counts were wrong.
      const patchStr =
        '--- file.txt\n'
        + '+++ file.txt\n'
        + '@@ -1,2 +1,2 @@\n'
        + ' a\n'
        + '-b\n'
        + '+B\n'
        + '-c\n'
        + '-- \n'
        + '2.50.1\n';

      // eslint-disable-next-line dot-notation
      expect(() => {parsePatch(patchStr);}).to.throw(/Hunk at line 3 has more lines than expected/);
    });

    it('should emit an error if a hunk contains an invalid line', () => {
      // Within a hunk, every line must either start with '+' (insertion), '-' (deletion),
      // ' ' (context line, i.e. not deleted nor inserted) or a backslash (for
      // '\\ No newline at end of file' lines). Seeing anything else before the end of the hunk is
      // an error.

      const patchStr = `Index: test
===================================================================
--- from\theader1
+++ to\theader2
@@ -1,3 +1,4 @@
 line2
line3
+line4
 line5`;

      // eslint-disable-next-line dot-notation
      expect(() => {parsePatch(patchStr);}).to.throw('Hunk at line 5 contained invalid line line3');
    });

    it('should accept a blank context line stripped to \\r in a patch with Windows line endings', () => {
      // The blank context line has had its leading space stripped, e.g. by an editor trimming
      // trailing whitespace, leaving just the \r of the Windows line ending.
      const patchStr =
        '--- test\r\n'
        + '+++ test\r\n'
        + '@@ -1,3 +1,3 @@\r\n'
        + ' line1\r\n'
        + '\r\n'
        + '-line3\r\n'
        + '+line3b\r\n';

      expect(parsePatch(patchStr)[0].hunks[0].lines).to.deep.equal([
        ' line1\r',
        '\r',
        '-line3\r',
        '+line3b\r'
      ]);
    });

    it('should not accept a line of just \\r as a context line in a patch without Windows line endings', () => {
      const patchStr =
        '--- test\n'
        + '+++ test\n'
        + '@@ -1,3 +1,3 @@\n'
        + ' line1\n'
        + '\r\n'
        + '-line3\n'
        + '+line3b\n';

      expect(() => {parsePatch(patchStr);}).to['throw']('Hunk at line 3 contained invalid line \r');
    });

    it('should emit a useful error message if the final hunk of the patch file ends prematurely', () => {
      const patchStr = `Index: test
===================================================================
--- from\theader1
+++ to\theader2
@@ -1,4 +1,5 @@
 line2
 line3
+line4
 line5`;
      const patchStr2 = patchStr + '\n';

      // eslint-disable-next-line dot-notation
      expect(() => { parsePatch(patchStr); }).to.throw(
        'New line count did not match for hunk at line 5; expected 5 but got 4'
      );

      // eslint-disable-next-line dot-notation
      expect(() => { parsePatch(patchStr2); }).to.throw(
        'New line count did not match for hunk at line 5; expected 5 but got 4'
      );
    });

    it('should parse a single-file `diff --git` patch', function() {
      expect(parsePatch(
`diff --git a/file.txt b/file.txt
index abc1234..def5678 100644
--- a/file.txt
+++ b/file.txt
@@ -1,3 +1,4 @@
 line1
 line2
+line3
 line4`))
        .to.eql([{
          oldFileName: 'a/file.txt',
          oldHeader: '',
          newFileName: 'b/file.txt',
          newHeader: '',
          isGit: true,
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line1',
                ' line2',
                '+line3',
                ' line4'
              ]
            }
          ]
        }]);
    });

    it('should parse a multi-file `diff --git` patch', function() {
      expect(parsePatch(
`diff --git a/file1.txt b/file1.txt
index abc1234..def5678 100644
--- a/file1.txt
+++ b/file1.txt
@@ -1,3 +1,4 @@
 line1
 line2
+line3
 line4
diff --git a/file2.txt b/file2.txt
index 1234567..abcdef0 100644
--- a/file2.txt
+++ b/file2.txt
@@ -1,3 +1,4 @@
 lineA
 lineB
+lineC
 lineD`))
        .to.eql([{
          oldFileName: 'a/file1.txt',
          oldHeader: '',
          newFileName: 'b/file1.txt',
          newHeader: '',
          isGit: true,
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line1',
                ' line2',
                '+line3',
                ' line4'
              ]
            }
          ]
        }, {
          oldFileName: 'a/file2.txt',
          oldHeader: '',
          newFileName: 'b/file2.txt',
          newHeader: '',
          isGit: true,
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' lineA',
                ' lineB',
                '+lineC',
                ' lineD'
              ]
            }
          ]
        }]);
    });

    it('should parse a `diff --git` rename with no content change', function() {
      expect(parsePatch(
`diff --git a/README.md b/README-2.md
similarity index 100%
rename from README.md
rename to README-2.md`))
        .to.eql([{
          oldFileName: 'a/README.md',
          newFileName: 'b/README-2.md',
          isGit: true,
          hunks: [],
          isRename: true
        }]);
    });

    it('should parse a `diff --git` rename with content change', function() {
      expect(parsePatch(
`diff --git a/old-name.txt b/new-name.txt
similarity index 85%
rename from old-name.txt
rename to new-name.txt
index abc1234..def5678 100644
--- a/old-name.txt
+++ b/new-name.txt
@@ -1,3 +1,4 @@
 line1
 line2
+line3
 line4`))
        .to.eql([{
          oldFileName: 'a/old-name.txt',
          oldHeader: '',
          newFileName: 'b/new-name.txt',
          newHeader: '',
          isGit: true,
          isRename: true,
          hunks: [
            {
              oldStart: 1, oldLines: 3,
              newStart: 1, newLines: 4,
              lines: [
                ' line1',
                ' line2',
                '+line3',
                ' line4'
              ]
            }
          ]
        }]);
    });

    it('should parse a `diff --git` mode-only change', function() {
      expect(parsePatch(
`diff --git a/script.sh b/script.sh
old mode 100644
new mode 100755`))
        .to.eql([{
          oldFileName: 'a/script.sh',
          newFileName: 'b/script.sh',
          isGit: true,
          oldMode: '100644',
          newMode: '100755',
          hunks: []
        }]);
    });

    it('should parse a `diff --git` binary file change', function() {
      expect(parsePatch(
`diff --git a/image.png b/image.png
index abc1234..def5678 100644
Binary files a/image.png and b/image.png differ`))
        .to.eql([{
          oldFileName: 'a/image.png',
          newFileName: 'b/image.png',
          isGit: true,
          isBinary: true,
          hunks: []
        }]);
    });

    it('should not lose files when a hunkless `diff --git` file is followed by one with hunks', function() {
      expect(parsePatch(
`diff --git a/file1.txt b/file1.txt
--- a/file1.txt
+++ b/file1.txt
@@ -1 +1 @@
-old
+new
diff --git a/image.png b/image.png
Binary files a/image.png and b/image.png differ
diff --git a/file3.txt b/file3.txt
--- a/file3.txt
+++ b/file3.txt
@@ -1 +1 @@
-foo
+bar`))
        .to.eql([{
          oldFileName: 'a/file1.txt',
          oldHeader: '',
          newFileName: 'b/file1.txt',
          newHeader: '',
          isGit: true,
          hunks: [
            {
              oldStart: 1, oldLines: 1,
              newStart: 1, newLines: 1,
              lines: ['-old', '+new']
            }
          ]
        }, {
          oldFileName: 'a/image.png',
          newFileName: 'b/image.png',
          isGit: true,
          isBinary: true,
          hunks: []
        }, {
          oldFileName: 'a/file3.txt',
          oldHeader: '',
          newFileName: 'b/file3.txt',
          newHeader: '',
          isGit: true,
          hunks: [
            {
              oldStart: 1, oldLines: 1,
              newStart: 1, newLines: 1,
              lines: ['-foo', '+bar']
            }
          ]
        }]);
    });

    it('should parse a `diff --git` copy', function() {
      expect(parsePatch(
`diff --git a/original.txt b/copy.txt
similarity index 100%
copy from original.txt
copy to copy.txt`))
        .to.eql([{
          oldFileName: 'a/original.txt',
          newFileName: 'b/copy.txt',
          isGit: true,
          hunks: [],
          isCopy: true
        }]);
    });

    it('should parse a `diff --git` new file', function() {
      expect(parsePatch(
`diff --git a/newfile.txt b/newfile.txt
new file mode 100644
index 0000000..abc1234
--- /dev/null
+++ b/newfile.txt
@@ -0,0 +1,2 @@
+hello
+world`))
        .to.eql([{
          oldFileName: '/dev/null',
          oldHeader: '',
          newFileName: 'b/newfile.txt',
          newHeader: '',
          isGit: true,
          isCreate: true,
          newMode: '100644',
          hunks: [
            {
              oldStart: 1, oldLines: 0,
              newStart: 1, newLines: 2,
              lines: ['+hello', '+world']
            }
          ]
        }]);
    });

    it('should parse a `diff --git` deleted file', function() {
      expect(parsePatch(
`diff --git a/old.txt b/old.txt
deleted file mode 100644
index ce01362..0000000
--- a/old.txt
+++ /dev/null
@@ -1 +0,0 @@
-goodbye`))
        .to.eql([{
          oldFileName: 'a/old.txt',
          oldHeader: '',
          newFileName: '/dev/null',
          newHeader: '',
          isGit: true,
          isDelete: true,
          oldMode: '100644',
          hunks: [
            {
              oldStart: 1, oldLines: 1,
              newStart: 1, newLines: 0,
              lines: ['-goodbye']
            }
          ]
        }]);
    });

    it('should parse a `diff --git` empty file creation (no --- / +++ or hunks)', function() {
      expect(parsePatch(
`diff --git a/empty.txt b/empty.txt
new file mode 100644
index 0000000..e69de29`))
        .to.eql([{
          oldFileName: 'a/empty.txt',
          newFileName: 'b/empty.txt',
          isGit: true,
          isCreate: true,
          newMode: '100644',
          hunks: []
        }]);
    });

    it('should parse a `diff --git` empty file deletion (no --- / +++ or hunks)', function() {
      expect(parsePatch(
`diff --git a/empty.txt b/empty.txt
deleted file mode 100644
index e69de29..0000000`))
        .to.eql([{
          oldFileName: 'a/empty.txt',
          newFileName: 'b/empty.txt',
          isGit: true,
          isDelete: true,
          oldMode: '100644',
          hunks: []
        }]);
    });

    describe('`svn diff --git` patches', function() {
      // Subversion writes both an `Index:` line and a `diff --git` line for each file
      const underline = '===================================================================';

      it('should parse a file with both an `Index:` and a `diff --git` line as one file', function() {
        // This is the output of `svn diff --git wc`, where `wc` is a checkout of `trunk`. The
        // `Index:` path is a local path; the `diff --git` paths are relative to the repository root
        const patch =
`Index: wc/foo.txt
${underline}
diff --git a/trunk/foo.txt b/trunk/foo.txt
--- a/trunk/foo.txt\t(revision 1)
+++ b/trunk/foo.txt\t(working copy)
@@ -1 +1 @@
-a
+b
`;
        const expected = {
          index: 'wc/foo.txt',
          isGit: true,
          oldFileName: 'a/trunk/foo.txt',
          oldHeader: '(revision 1)',
          newFileName: 'b/trunk/foo.txt',
          newHeader: '(working copy)',
          hunks: [
            {
              oldStart: 1, oldLines: 1,
              newStart: 1, newLines: 1,
              lines: ['-a', '+b']
            }
          ]
        };
        expect(parsePatch(patch)).to.eql([expected]);

        expected.hunks[0].lines = ['-a\r', '+b\r'];
        expect(parsePatch(patch.replaceAll('\n', '\r\n'))).to.eql([expected]);
      });

      it('should parse multiple files, including ones with no hunks', function() {
        expect(parsePatch(
`Index: empty.txt
${underline}
diff --git a/empty.txt b/empty.txt
new file mode 100644
Index: dir/copy.txt
${underline}
diff --git a/dir/original.txt b/dir/copy.txt
copy from dir/original.txt
copy to dir/copy.txt
Index: old.txt
${underline}
diff --git a/old.txt b/old.txt
deleted file mode 100644
--- a/old.txt\t(revision 1)
+++ b/old.txt\t(nonexistent)
@@ -1 +0,0 @@
-goodbye
`))
          .to.eql([{
            index: 'empty.txt',
            isGit: true,
            isCreate: true,
            newMode: '100644',
            oldFileName: 'a/empty.txt',
            newFileName: 'b/empty.txt',
            hunks: []
          }, {
            index: 'dir/copy.txt',
            isGit: true,
            isCopy: true,
            oldFileName: 'a/dir/original.txt',
            newFileName: 'b/dir/copy.txt',
            hunks: []
          }, {
            index: 'old.txt',
            isGit: true,
            isDelete: true,
            oldMode: '100644',
            oldFileName: 'a/old.txt',
            oldHeader: '(revision 1)',
            newFileName: 'b/old.txt',
            newHeader: '(nonexistent)',
            hunks: [
              {
                oldStart: 1, oldLines: 1,
                newStart: 1, newLines: 0,
                lines: ['-goodbye']
              }
            ]
          }]);
      });

      it('should parse a property change on the root of the working copy', function() {
        expect(parsePatch(
`Index: .
${underline}
diff --git a/trunk b/trunk
--- a/trunk\t(revision 1)
+++ b/trunk\t(working copy)

Property changes on: trunk
___________________________________________________________________
Added: svn:ignore
## -0,0 +1 ##
+dist
`))
          .to.eql([{
            index: '.',
            isGit: true,
            oldFileName: 'a/trunk',
            oldHeader: '(revision 1)',
            newFileName: 'b/trunk',
            newHeader: '(working copy)',
            hunks: []
          }]);
      });

      it('should only merge an `Index:` and a `diff --git` line with just an underline between them', function() {
        const gitSection = 'diff --git a/foo.txt b/foo.txt\nnew file mode 100644\n';
        const gitFile = {
          isGit: true,
          isCreate: true,
          newMode: '100644',
          oldFileName: 'a/foo.txt',
          newFileName: 'b/foo.txt',
          hunks: []
        };
        const indexFile = {index: 'foo.txt', hunks: []};

        expect(parsePatch(`Index: foo.txt\n\n${gitSection}`)).to.eql([indexFile, gitFile]);
        expect(parsePatch(`Index: foo.txt\n${underline}\nCannot display: file marked as a binary type.\n${gitSection}`))
          .to.eql([indexFile, gitFile]);
        expect(parsePatch(`${gitSection}${underline}\n${gitSection}`)).to.eql([gitFile, gitFile]);
      });

      it('should not merge an `Index:` section into a following `diff --git` section for another file', function() {
        // This is all that `svn diff` without `--git` writes for a new, empty file
        const patch =
`Index: empty.txt
${underline}
diff --git a/nonempty.txt b/nonempty.txt
old mode 100644
new mode 100755
`;
        expect(parsePatch(patch)).to.eql([{
          index: 'empty.txt',
          hunks: []
        }, {
          isGit: true,
          oldFileName: 'a/nonempty.txt',
          newFileName: 'b/nonempty.txt',
          oldMode: '100644',
          newMode: '100755',
          hunks: []
        }]);
      });
    });

    it('should unquote C-style quoted filenames in rename from/to', function() {
      expect(parsePatch(
`diff --git "a/file\\twith\\ttabs.txt" b/normal.txt
similarity index 100%
rename from "file\\twith\\ttabs.txt"
rename to normal.txt`))
        .to.eql([{
          oldFileName: 'a/file\twith\ttabs.txt',
          newFileName: 'b/normal.txt',
          isGit: true,
          hunks: [],
          isRename: true
        }]);
    });

    it('should handle all Git C-style escape sequences in quoted filenames', function() {
      expect(parsePatch(
`diff --git "a/\\a\\b\\f\\r\\v\\001file.txt" "b/\\a\\b\\f\\r\\v\\001file.txt"
old mode 100644
new mode 100755`))
        .to.eql([{
          oldFileName: 'a/\x07\b\f\r\v\x01file.txt',
          newFileName: 'b/\x07\b\f\r\v\x01file.txt',
          isGit: true,
          oldMode: '100644',
          newMode: '100755',
          hunks: []
        }]);
    });

    it('should handle multi-byte UTF-8 octal escapes in quoted filenames', function() {
      // 🎉 is U+1F389, UTF-8 bytes F0 9F 8E 89 = octal 360 237 216 211
      expect(parsePatch(
`diff --git "a/caf\\303\\251-file\\360\\237\\216\\211.txt" "b/caf\\303\\251-file\\360\\237\\216\\211.txt"
new file mode 100644
index 0000000..ce01362
--- /dev/null
+++ "b/caf\\303\\251-file\\360\\237\\216\\211.txt"
@@ -0,0 +1 @@
+hello`))
        .to.eql([{
          oldFileName: '/dev/null',
          oldHeader: '',
          newFileName: 'b/café-file🎉.txt',
          newHeader: '',
          isGit: true,
          isCreate: true,
          newMode: '100644',
          hunks: [
            {
              oldStart: 1, oldLines: 0,
              newStart: 1, newLines: 1,
              lines: ['+hello']
            }
          ]
        }]);
    });

    it('should preserve a U+FEFF character in quoted filenames', function() {
      for (const fileName of ['\uFEFFnote.txt', 'a\uFEFFnote.txt', 'a/\uFEFFnote.txt', 'a\uFEFF\uFEFFnote.txt']) {
        const [patch] = parsePatch(createPatch(fileName, 'old\n', 'new\n'));
        expect(patch.oldFileName).to.equal(fileName);
        expect(patch.newFileName).to.equal(fileName);
        expect(patch.index).to.equal(fileName);
      }
    });

    it('should parse `diff --git` with unquoted filenames containing spaces (same old and new)', function() {
      expect(parsePatch(
`diff --git a/file with spaces.txt b/file with spaces.txt
old mode 100644
new mode 100755`))
        .to.eql([{
          oldFileName: 'a/file with spaces.txt',
          newFileName: 'b/file with spaces.txt',
          isGit: true,
          oldMode: '100644',
          newMode: '100755',
          hunks: []
        }]);
    });

    it('should parse `diff --git` rename with unquoted filenames containing spaces', function() {
      // Typical, easy case where the `diff --git` line is unambiguous.
      // See a later test for the pathological case.
      expect(parsePatch(
`diff --git a/file with spaces.txt b/another file with spaces.txt
similarity index 100%
rename from file with spaces.txt
rename to another file with spaces.txt`))
        .to.eql([{
          oldFileName: 'a/file with spaces.txt',
          newFileName: 'b/another file with spaces.txt',
          isGit: true,
          hunks: [],
          isRename: true
        }]);
    });

    it('should handle `diff --git` with a filename containing " b/"', function() {
      // The filename literally contains " b/" which is also the separator
      // between the old and new paths. Since old === new, the parser can
      // find the unique split where both halves match.
      expect(parsePatch(
`diff --git a/x b/y.txt b/x b/y.txt
old mode 100644
new mode 100755`))
        .to.eql([{
          oldFileName: 'a/x b/y.txt',
          newFileName: 'b/x b/y.txt',
          isGit: true,
          oldMode: '100644',
          newMode: '100755',
          hunks: []
        }]);
    });

    it('should handle `diff --git` rename where filenames contain " b/"', function() {
      // The diff --git line "diff --git a/x b/y b/z" is ambiguous: it
      // could be split as old="a/x" new="b/y b/z" or old="a/x b/y"
      // new="b/z". We parse two patches with the SAME diff --git line
      // but different rename from/rename to headers to prove the
      // extended headers win and correctly disambiguate the split.

      // Split interpretation 1: old="a/x", new="b/y b/z"
      expect(parsePatch(
`diff --git a/x b/y b/z
similarity index 100%
rename from x
rename to y b/z`))
        .to.eql([{
          oldFileName: 'a/x',
          newFileName: 'b/y b/z',
          isGit: true,
          hunks: [],
          isRename: true
        }]);

      // Split interpretation 2: old="a/x b/y", new="b/z"
      expect(parsePatch(
`diff --git a/x b/y b/z
similarity index 100%
rename from x b/y
rename to z`))
        .to.eql([{
          oldFileName: 'a/x b/y',
          newFileName: 'b/z',
          isGit: true,
          hunks: [],
          isRename: true
        }]);
    });

    it('should handle `diff --git` rename where filenames contain " b/", without rename from/to', function() {
      // Same ambiguous `diff --git` line as previous test, but here
      // disambiguated by the ---/+++ headers.

      // Split interpretation 1: old="a/x", new="b/y b/z"
      expect(parsePatch(
`diff --git a/x b/y b/z
--- a/x
+++ b/y b/z
@@ -1 +1 @@
-hello
+world`))
        .to.eql([{
          oldFileName: 'a/x',
          oldHeader: '',
          newFileName: 'b/y b/z',
          newHeader: '',
          isGit: true,
          hunks: [
            {
              oldStart: 1, oldLines: 1,
              newStart: 1, newLines: 1,
              lines: ['-hello', '+world']
            }
          ]
        }]);

      // Split interpretation 2: old="a/x b/y", new="b/z"
      expect(parsePatch(
`diff --git a/x b/y b/z
--- a/x b/y
+++ b/z
@@ -1 +1 @@
-hello
+world`))
        .to.eql([{
          oldFileName: 'a/x b/y',
          oldHeader: '',
          newFileName: 'b/z',
          newHeader: '',
          isGit: true,
          hunks: [
            {
              oldStart: 1, oldLines: 1,
              newStart: 1, newLines: 1,
              lines: ['-hello', '+world']
            }
          ]
        }]);
    });

    describe('unparseable `diff --git headers', function() {
      // So far as we know, Git never actually produces diff --git headers that
      // can't be parsed (e.g. with unterminated quotes or missing a/b prefixes).
      // But we test these cases to confirm parsePatch doesn't crash and instead
      // gracefully falls back to getting filenames from --- / +++ lines.
      it('should handle an unparseable `diff --git` header with unterminated quote', function() {
        expect(parsePatch(
        `diff --git "a/unterminated
--- a/file.txt
+++ b/file.txt
@@ -1 +1 @@
-old
+new`))
          .to.eql([{
            oldFileName: 'a/file.txt',
            oldHeader: '',
            newFileName: 'b/file.txt',
            newHeader: '',
            isGit: true,
            hunks: [
              {
                oldStart: 1, oldLines: 1,
                newStart: 1, newLines: 1,
                lines: ['-old', '+new']
              }
            ]
          }]);
      });

      it('should handle an unparseable `diff --git` header with no a/b prefixes', function() {
        expect(parsePatch(
        `diff --git file.txt file.txt
--- a/file.txt
+++ b/file.txt
@@ -1 +1 @@
-old
+new`))
          .to.eql([{
            oldFileName: 'a/file.txt',
            oldHeader: '',
            newFileName: 'b/file.txt',
            newHeader: '',
            isGit: true,
            hunks: [
              {
                oldStart: 1, oldLines: 1,
                newStart: 1, newLines: 1,
                lines: ['-old', '+new']
              }
            ]
          }]);
      });


      it('should handle an incomplete octal escape in a quoted `diff --git` filename', function() {
        // The quoted filename has a truncated octal escape (\36 instead of \360).
        // parseQuotedFileName should return null, so parseGitDiffHeader returns
        // null and we fall back to --- / +++ lines for filenames.
        expect(parsePatch(
        `diff --git "a/file\\36" "b/file\\36"
--- a/file.txt
+++ b/file.txt
@@ -1 +1 @@
-old
+new`))
          .to.eql([{
            oldFileName: 'a/file.txt',
            oldHeader: '',
            newFileName: 'b/file.txt',
            newHeader: '',
            isGit: true,
            hunks: [
              {
                oldStart: 1, oldLines: 1,
                newStart: 1, newLines: 1,
                lines: ['-old', '+new']
              }
            ]
          }]);
      });

      it('should handle an unparseable `diff --git` header with no --- or +++ fallback', function() {
        // When both the `diff --git` header is unparseable AND there are no
        // --- / +++ lines, filenames remain undefined.
        expect(parsePatch(
        `diff --git file.txt file.txt
old mode 100644
new mode 100755`))
          .to.eql([{
            isGit: true,
            oldMode: '100644',
            newMode: '100755',
            hunks: []
          }]);
      });
    });
  });
});
