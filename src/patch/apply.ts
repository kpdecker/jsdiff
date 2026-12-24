import {hasOnlyWinLineEndings, hasOnlyUnixLineEndings} from '../util/string.js';
import {isWin, isUnix, unixToWin, winToUnix} from './line-endings.js';
import {parsePatch} from './parse.js';
import distanceIterator from '../util/distance-iterator.js';
import type { StructuredPatch } from '../types.js';

export interface ApplyPatchOptions {
  /**
   * Maximum Levenshtein distance (in lines deleted, added, or subtituted) between the context shown in a patch hunk and the lines found in the file.
   * @default 0
   */
  fuzzFactor?: number,
  /**
   * If `true`, and if the file to be patched consistently uses different line endings to the patch (i.e. either the file always uses Unix line endings while the patch uses Windows ones, or vice versa), then `applyPatch` will behave as if the line endings in the patch were the same as those in the source file.
   * (If `false`, the patch will usually fail to apply in such circumstances since lines deleted in the patch won't be considered to match those in the source file.)
   * @default true
   */
  autoConvertLineEndings?: boolean,
  /**
   * Callback used to compare an existing source line with a patch line to determine whether they match.
   * Defaults to strict equality but may be overridden to provide fuzzier comparison.
   * Should return false if the lines should be rejected.
   */
  compareLine?: (lineNumber: number, line: string, operation: string, patchContent: string) => boolean,
}

interface ApplyHunkReturnType {
  patchedLines: string[];
  oldLineLastI: number;
}

/**
 * attempts to apply a unified diff patch.
 *
 * Hunks are applied first to last.
 * `applyPatch` first tries to apply the first hunk at the line number specified in the hunk header, and with all context lines matching exactly.
 * If that fails, it tries scanning backwards and forwards, one line at a time, to find a place to apply the hunk where the context lines match exactly.
 * If that still fails, and `fuzzFactor` is greater than zero, it increments the maximum number of mismatches (missing, extra, or changed context lines) that there can be between the hunk context and a region where we are trying to apply the patch such that the hunk will still be considered to match.
 * Regardless of `fuzzFactor`, lines to be deleted in the hunk *must* be present for a hunk to match, and the context lines *immediately* before and after an insertion must match exactly.
 *
 * Once a hunk is successfully fitted, the process begins again with the next hunk.
 * Regardless of `fuzzFactor`, later hunks must be applied later in the file than earlier hunks.
 *
 * If a hunk cannot be successfully fitted *anywhere* with fewer than `fuzzFactor` mismatches, `applyPatch` fails and returns `false`.
 *
 * If a hunk is successfully fitted but not at the line number specified by the hunk header, all subsequent hunks have their target line number adjusted accordingly.
 * (e.g. if the first hunk is applied 10 lines below where the hunk header said it should fit, `applyPatch` will *start* looking for somewhere to apply the second hunk 10 lines below where its hunk header says it goes.)
 *
 * If the patch was applied successfully, returns a string containing the patched text.
 * If the patch could not be applied (because some hunks in the patch couldn't be fitted to the text in `source`), `applyPatch` returns false.
 *
 * @param patch a string diff or the output from the `parsePatch` or `structuredPatch` methods.
 */
export function applyPatch(
  source: string,
  patch: string | StructuredPatch | [StructuredPatch],
  options: ApplyPatchOptions = {}
): string | false {
  let patches: StructuredPatch[];
  if (typeof patch === 'string') {
    patches = parsePatch(patch);
  } else if (Array.isArray(patch)) {
    patches = patch;
  } else {
    patches = [patch];
  }

  if (patches.length > 1) {
    throw new Error('applyPatch only works with a single input.');
  }

  // If `patch` was e.g. an empty string output by `diff -u somefile completelyidenticalfile`,
  // then pass a no-hunk patch to `applyStructuredPatch` so it no-ops after validating `options`.
  if (patches.length == 0) {
    patches = [{
      oldFileName: undefined,
      newFileName: undefined,
      oldHeader: undefined,
      newHeader: undefined,
      hunks: []
    }];
  }

  return applyStructuredPatch(source, patches[0], options);
}

function applyStructuredPatch(
  source: string,
  patch: StructuredPatch,
  options: ApplyPatchOptions = {}
): string | false {
  if (options.autoConvertLineEndings || options.autoConvertLineEndings == null) {
    if (hasOnlyWinLineEndings(source) && isUnix(patch)) {
      patch = unixToWin(patch);
    } else if (hasOnlyUnixLineEndings(source) && isWin(patch)) {
      patch = winToUnix(patch);
    }
  }

  // Apply the diff to the input
  const lines = source.split('\n'),
    hunks = patch.hunks,
    compareLine = options.compareLine || ((lineNumber, line, operation, patchContent) => line === patchContent),
    fuzzFactor = options.fuzzFactor || 0;
  let minLine = 0;

  if (fuzzFactor < 0 || !Number.isInteger(fuzzFactor)) {
    throw new Error('fuzzFactor must be a non-negative integer');
  }

  // Special case for empty patch.
  if (!hunks.length) {
    return source;
  }

  let prevLine = '',
    newNoNlAtEof = false,
    oldNoNlAtEof = false;

  // Parse "No newline at end of file" lines
  for (let i = 0; i < hunks[hunks.length - 1].lines.length; i++) {
    const line = hunks[hunks.length - 1].lines[i];
    if (line[0] == '\\') {
      if (prevLine[0] == '+') {
        newNoNlAtEof = true;
      } else if (prevLine[0] == '-') {
        oldNoNlAtEof = true;
      } else {
        // The marker follows a context line, which belongs to both files. It only tells us
        // the new file has no newline at EOF if that context line is also the new file's
        // final line - which it isn't when additions (and no further old-file lines) follow
        // it in the hunk, since then it is merely the old file's final line and the new
        // file continues past it.
        oldNoNlAtEof = true;
        const remainingLines = hunks[hunks.length - 1].lines.slice(i + 1);
        const additionsFollow = remainingLines.some(l => l[0] == '+');
        const oldLinesFollow = remainingLines.some(l => l[0] == '-' || l[0] == ' ' || l.length == 0);
        if (!additionsFollow || oldLinesFollow) {
          newNoNlAtEof = true;
        }
      }
    }
    prevLine = line;
  }

  const sourceHadNlAtEof = lines[lines.length - 1] == '';
  // Validation - if we have NO fuzz factor, and...
  if (!fuzzFactor) {
    // ... the patch says source has no newline at EOF while source actually has one, then fail:
    if (oldNoNlAtEof && sourceHadNlAtEof) {
      return false;
    }
    // ... patch tells us to remove the newline at EOF, but `source` doesn't have one, then fail:
    if (!oldNoNlAtEof && newNoNlAtEof && !sourceHadNlAtEof) {
      return false;
    }
    // Note that there is no scenario where the patch definitively tells us that the old and new
    // files both have a newline at EOF, because this is indistinguishable from a patch where no
    // hunk ever reaches the end of the file. That is why the case immediately above is limited
    // only to patches that tell us to REMOVE a trailing NL that doesn't exist. One might expect
    // to also encounter patches that explicitly tell us that a trailing NL was present without
    // telling us to remove it, but actually, such a patch cannot exist.
  }

  // Before doing insertions or deletions, remove the trailing empty string from `lines`.
  // It isn't really a line; it just indicated that there was a NL at EOF.
  if (sourceHadNlAtEof) {
    lines.pop();
  }

  // Record whether, at the end of the patching process, we need to append a newline at EOF.
  // We might do this either
  // 1. to insert a NL the patch tells us to OR
  // 2. to preserve a NL already present in `source`, if the patch doesn't tell us to remove it
  // (If BOTH conditions 1 and 2 are true - i.e. we're in fuzzy mode being told to add a trailing
  // newline to a source that already has one) we'll still only add one trailing NL, not two.)
  const addNewlineAtEofAfterFinishingHunks =
    // Condition 1: Patch tells us to add a NL at EOF
    (oldNoNlAtEof && !newNoNlAtEof) ||
    // Condition 2: We had a NL at EOF already, and no reason to remove it
    (sourceHadNlAtEof && (oldNoNlAtEof == newNoNlAtEof));

  // Used for memoisation in applyHunk; see the implementation.
  let failedHunkMatches: Map<string, number>;

  /**
   * Checks if the hunk can be made to fit at the provided location with at most `maxErrors`
   * insertions, substitutions, or deletions, while ensuring also that:
   * - lines deleted in the hunk match exactly, and
   * - wherever an insertion operation or block of insertion operations appears in the hunk, the
   *   immediately preceding and following lines of context match exactly
   *
   * `toPos` should be set such that lines[toPos] is meant to match hunkLines[0].
   *
   * If the hunk can be applied, returns an object with properties `oldLineLastI` and
   * `replacementLines`. Otherwise, returns null.
   */
  function applyHunk(
    hunkLines: string[],
    toPos: number,
    maxErrors: number,
    hunkLinesI: number = 0,
    lastContextLineMatched: boolean = true,
    patchedLines: string[] = [],
    patchedLinesLength: number = 0
  ): ApplyHunkReturnType | null {
    // Note that the implementation here is just a wrapper around _applyHunk that memoises the
    // results so that, when the chain of recursive calls reaches a state that has been explored
    // before, it can terminate immediately. If you were to call _applyHunk instead of applyHunk,
    // you'd get the same output but with no memoisation (and thus worse performance).

    // If, in a previous call to applyHunk, we've already tested this exact combo of
    // (toPos, hunkLinesI, lastContextLineMatched),
    // with a maxErrors value at least equal to that of our current call, and we failed, then we
    // know we're going to fail again now and can skip the attempt.
    const stateKey = `${toPos},${hunkLinesI},${lastContextLineMatched}`,
        failureMaxErrors = failedHunkMatches.get(stateKey);
    if (failureMaxErrors !== undefined && failureMaxErrors >= maxErrors) {
      return null;
    }

    const result = _applyHunk(
      hunkLines, toPos, maxErrors, hunkLinesI, lastContextLineMatched,
      patchedLines, patchedLinesLength
    );
    if (!result) {
      failedHunkMatches.set(stateKey, maxErrors);
    }
    return result;
  }

  // See comment on applyHunk above
  function _applyHunk(
    hunkLines: string[],
    toPos: number,
    maxErrors: number,
    hunkLinesI: number,
    lastContextLineMatched: boolean,
    patchedLines: string[],
    patchedLinesLength: number
  ): ApplyHunkReturnType | null {
    let nConsecutiveOldContextLines = 0;
    let nextContextLineMustMatch = false;
    for (; hunkLinesI < hunkLines.length; hunkLinesI++) {
      // A blank context line whose leading space was stripped is '' (or '\r' in a Windows patch),
      // and its whole value is the content of the blank line.
      const hunkLine = hunkLines[hunkLinesI],
          isUnprefixedBlankLine = hunkLine === '' || hunkLine === '\r',
          operation = isUnprefixedBlankLine ? ' ' : hunkLine[0],
          content = isUnprefixedBlankLine ? hunkLine : hunkLine.substr(1),
          sourceLine = lines[toPos];

      if (operation === '-') {
        if (sourceLine !== undefined && compareLine(toPos + 1, sourceLine, operation, content)) {
          toPos++;
          nConsecutiveOldContextLines = 0;
        } else {
          if (!maxErrors || sourceLine === undefined) {
            return null;
          }
          patchedLines[patchedLinesLength] = sourceLine;
          return applyHunk(
            hunkLines,
            toPos + 1,
            maxErrors - 1,
            hunkLinesI,
            false,
            patchedLines,
            patchedLinesLength + 1
          );
        }
      }

      if (operation === '+') {
        if (!lastContextLineMatched) {
          return null;
        }
        patchedLines[patchedLinesLength] = content;
        patchedLinesLength++;
        nConsecutiveOldContextLines = 0;
        nextContextLineMustMatch = true;
      }

      if (operation === ' ') {
        nConsecutiveOldContextLines++;
        patchedLines[patchedLinesLength] = sourceLine;
        if (sourceLine !== undefined && compareLine(toPos + 1, sourceLine, operation, content)) {
          // Only if we've got no fuzz factor, strictly enforce that a context line the patch says
          // is the non-newline-terminated last line of the file really is precisely that:
          if (!fuzzFactor && hunkLines[hunkLinesI + 1]?.[0] === '\\' && toPos !== lines.length - 1) {
            return null;
          }
          patchedLinesLength++;
          lastContextLineMatched = true;
          nextContextLineMustMatch = false;
          toPos++;
        } else {
          if (nextContextLineMustMatch || !maxErrors) {
            return null;
          }

          // Consider 3 possibilities in sequence:
          // 1. lines contains a *substitution* not included in the patch context, or
          // 2. lines contains an *insertion* not included in the patch context, or
          // 3. lines contains a *deletion* not included in the patch context
          // The first two options are of course only possible if the line from lines is non-null -
          // i.e. only option 3 is possible if we've overrun the end of the old file.
          return (
            sourceLine !== undefined && (
              applyHunk(
                hunkLines,
                toPos + 1,
                maxErrors - 1,
                hunkLinesI + 1,
                false,
                patchedLines,
                patchedLinesLength + 1
              ) || applyHunk(
                hunkLines,
                toPos + 1,
                maxErrors - 1,
                hunkLinesI,
                false,
                patchedLines,
                patchedLinesLength + 1
              )
            ) || applyHunk(
              hunkLines,
              toPos,
              maxErrors - 1,
              hunkLinesI + 1,
              false,
              patchedLines,
              patchedLinesLength
            )
          );
        }
      }
    }

    // Before returning, trim any unmodified context lines off the end of patchedLines and reduce
    // toPos (and thus oldLineLastI) accordingly. This allows later hunks to be applied to a region
    // that starts in this hunk's trailing context.
    patchedLinesLength -= nConsecutiveOldContextLines;
    toPos -= nConsecutiveOldContextLines;
    patchedLines.length = patchedLinesLength;
    return {
      patchedLines,
      oldLineLastI: toPos - 1
    };
  }

  const resultLines: string[] = [];

  // Search best fit offsets for each hunk based on the previous ones
  let prevHunkOffset = 0;
  for (let i = 0; i < hunks.length; i++) {
    const hunk = hunks[i];
    failedHunkMatches = new Map();
    let hunkResult;
    const maxLine = lines.length - hunk.oldLines + fuzzFactor;
    let toPos: number | undefined;
    for (let maxErrors = 0; maxErrors <= fuzzFactor; maxErrors++) {
      // If e.g. the previous hunk was fit 20 lines later than where the patch said it should fit,
      // then start trying to fit THIS hunk 20 lines later than where the patch says, too...
      let fitStart = hunk.oldStart + prevHunkOffset - 1;

      // ... except, if that start point would make the hunk spill over past the end of the file,
      // adjust the start point for our search to look at the last place it could possibly fit
      // with no fuzzing:
      fitStart = Math.min(fitStart, lines.length - hunk.oldLines);

      for (toPos of distanceIterator(fitStart, minLine, maxLine)) {
        hunkResult = applyHunk(hunk.lines, toPos, maxErrors);
        if (hunkResult) {
          break;
        }
      }
      if (hunkResult) {
        break;
      }
    }

    if (!hunkResult) {
      return false;
    }

    // Copy everything from the end of where we applied the last hunk to the start of this hunk
    for (let i = minLine; i < toPos!; i++) {
      resultLines.push(lines[i]);
    }

    // Add the lines produced by applying the hunk:
    for (let i = 0; i < hunkResult.patchedLines.length; i++) {
      const line = hunkResult.patchedLines[i];
      resultLines.push(line);
    }

    // Set lower text limit to end of the current hunk, so next ones don't try
    // to fit over already patched text
    minLine = hunkResult.oldLineLastI + 1;

    // Note the offset between where the patch said the hunk should've applied and where we
    // applied it, so we can adjust future hunks accordingly:
    prevHunkOffset = toPos! + 1 - hunk.oldStart;
  }

  // Copy over the rest of the lines from the old text
  for (let i = minLine; i < lines.length; i++) {
    resultLines.push(lines[i]);
  }

  if (addNewlineAtEofAfterFinishingHunks) {
    resultLines.push('');
  }

  return resultLines.join('\n');
}

export interface ApplyPatchesOptions extends ApplyPatchOptions {
  loadFile: (index: StructuredPatch, callback: (err: any, data: string) => void) => void,
  patched: (index: StructuredPatch, content: string | false, callback: (err: any) => void) => void,
  complete: (err?: any) => void,
}

/**
 * applies one or more patches.
 *
 * `patch` may be either an array of structured patch objects, or a string representing a patch in unified diff format (which may patch one or more files).
 *
 * This method will iterate over the contents of the patch and apply to data provided through callbacks. The general flow for each patch index is:
 *
 * - `options.loadFile(index, callback)` is called. The caller should then load the contents of the file and then pass that to the `callback(err, data)` callback. Passing an `err` will terminate further patch execution.
 * - `options.patched(index, content, callback)` is called once the patch has been applied. `content` will be the return value from `applyPatch`. When it's ready, the caller should call `callback(err)` callback. Passing an `err` will terminate further patch execution.
 *
 * Once all patches have been applied or an error occurs, the `options.complete(err)` callback is made.
 */
export function applyPatches(uniDiff: string | StructuredPatch[], options: ApplyPatchesOptions): void {
  const spDiff: StructuredPatch[] = typeof uniDiff === 'string' ? parsePatch(uniDiff) : uniDiff;

  let currentIndex = 0;

  /**
   * Repeatedly feed the next index (i.e. next StructuredPatch object) to options.loadFile and
   * options.patched, waiting for options.patched to call the `callback` we give it as the last
   * argument to signal that we should proceed to the next index.
   *
   * The complication is that we don't know whether `loadFile` and `patched` are sync or async, and
   * need to support both possibilities, without growing the stack indefinitely in the sync case.
   *
   * To handle this, we attempt to use an ordinary loop to loop over the indexes, but check, at the
   * end of each loop, whether the `callback` has been called yet. If it has not, then `patched`
   * must be async, so we break out of the loop instead of continuing - and wait for `callback`
   * call `process` again to resume processing.
   */
  function process(): void {
    while (true) {
      if (currentIndex >= spDiff.length) {
        return options.complete();
      }

      const index = spDiff[currentIndex++];
      let synchronous = true;
      let completedSynchronously = false;
      options.loadFile(index, function(err: any, data: string) {
        if (err) {
          return options.complete(err);
        }

        const updatedContent = applyPatch(data, index, options);
        options.patched(index, updatedContent, function(err: any) {
          if (err) {
            return options.complete(err);
          }

          if (synchronous) {
            completedSynchronously = true;
          } else {
            process();
          }
        });
      });

      if (!completedSynchronously) {
        synchronous = false;
        return;
      }
    }
  }

  process();
}
