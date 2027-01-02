import Diff from './base.js';
import type { ChangeObject, CallbackOptionAbortable, CallbackOptionNonabortable, DiffCallbackNonabortable, DiffLinesOptionsAbortable, DiffLinesOptionsNonabortable} from '../types.js';
import {generateOptions} from '../util/params.js';

class LineDiff extends Diff<string, string> {
  tokenize = tokenize;

  normalizeToken(token: string, options: DiffLinesOptionsAbortable | DiffLinesOptionsNonabortable) {
    // Casing is normalized in super
    token = super.normalizeToken(token, options);
    // If we're ignoring whitespace, we need to normalise lines by stripping
    // whitespace before checking equality. (This has an annoying interaction
    // with newlineIsToken that requires special handling: if newlines get their
    // own token, then we DON'T want to trim the *newline* tokens down to empty
    // strings, since this would cause us to treat whitespace-only line content
    // as equal to a separator between lines, which would be weird and
    // inconsistent with the documented behavior of the options.)
    if (options.ignoreWhitespace) {
      if (!options.newlineIsToken || !token.includes('\n')) {
        token = token.trim();
      }
    } else if (options.ignoreNewlineAtEof && !options.newlineIsToken) {
      if (token.endsWith('\n')) {
        token = token.slice(0, -1);
      }
    }
    return token;
  }

  /**
   * Gives the same result as diff(), but without tokenizing the lines at the start and the end that
   * are the same in both texts. Doesn't support all options: see diffLines().
   * @internal
   */
  diffChangedLines(
    oldStr: string,
    newStr: string,
    options: DiffLinesOptionsAbortable
  ): ChangeObject<string>[] | undefined {
    const prefixLen = commonPrefixLength(oldStr, newStr);
    let suffixLen = commonSuffixLength(oldStr, newStr, prefixLen);

    let changes = suffixLen ? this.diffWithoutEnds(oldStr, newStr, prefixLen, suffixLen, options) : null;
    if (changes === null) {
      // We can always skip the common prefix, but not always the suffix: see diffWithOptionsObj
      suffixLen = 0;
      changes = this.diffWithoutEnds(oldStr, newStr, prefixLen, suffixLen, options);
    }
    if (!changes) {
      return undefined;
    }

    if (prefixLen) {
      const value = newStr.slice(0, prefixLen), count = countLines(value), first = changes[0];
      if (!first || first.added || first.removed) {
        changes.unshift({added: false, removed: false, count, value});
      } else {
        first.count += count;
        first.value = value + first.value;
      }
    }
    if (suffixLen) {
      // The unchanged lines that commonSuffixLength leaves in mean there's always one to extend
      const value = newStr.slice(-suffixLen), last = changes[changes.length - 1];
      last.count += countLines(value);
      last.value += value;
    }
    return changes;
  }

  private diffWithoutEnds(
    oldStr: string,
    newStr: string,
    prefixLen: number,
    suffixLen: number,
    options: DiffLinesOptionsAbortable
  ) {
    return this.diffWithOptionsObj(
      this.tokenize(oldStr.slice(prefixLen, oldStr.length - suffixLen), options),
      this.tokenize(newStr.slice(prefixLen, newStr.length - suffixLen), options),
      options,
      undefined,
      suffixLen > 0
    );
  }
}

/** The length of the longest common prefix that consists of complete lines. */
function commonPrefixLength(oldStr: string, newStr: string): number {
  const maxLen = Math.min(oldStr.length, newStr.length);
  let len = 0;
  // Comparing slices is many times faster than comparing one character at a time
  for (let step = 1 << 16; step >= 1; step >>= 1) {
    while (len + step <= maxLen && oldStr.slice(len, len + step) === newStr.slice(len, len + step)) {
      len += step;
    }
  }
  return len && oldStr.lastIndexOf('\n', len - 1) + 1;
}

/**
 * The length of a common suffix that consists of complete lines, doesn't overlap the common prefix,
 * and leaves a few more unchanged lines before it. The more we leave, the rarer it gets that
 * diffWithOptionsObj can't tell whether it's OK to skip the suffix.
 */
function commonSuffixLength(oldStr: string, newStr: string, prefixLen: number): number {
  const maxLen = Math.min(oldStr.length, newStr.length) - prefixLen;
  let len = 0;
  for (let step = 1 << 16; step >= 1; step >>= 1) {
    while (
      len + step <= maxLen
      && oldStr.slice(oldStr.length - len - step, oldStr.length - len)
        === newStr.slice(newStr.length - len - step, newStr.length - len)
    ) {
      len += step;
    }
  }
  // The first line of the common suffix may be incomplete, hence one more
  let start = oldStr.length - len;
  for (let i = 0; i < UNCHANGED_LINES_TO_KEEP + 1; i++) {
    start = oldStr.indexOf('\n', start) + 1;
    if (!start) {
      return 0;
    }
  }
  const suffixLen = oldStr.length - start;
  // Skipping a small part of what's left saves little, but may cost us a second diff
  return suffixLen * 2 >= Math.max(oldStr.length, newStr.length) - prefixLen ? suffixLen : 0;
}

const UNCHANGED_LINES_TO_KEEP = 10;

function countLines(str: string): number {
  let count = 0;
  for (let pos = 0; pos < str.length; count++) {
    pos = str.indexOf('\n', pos) + 1 || str.length;
  }
  return count;
}

export const lineDiff = new LineDiff();

/**
 * diffs two blocks of text, treating each line as a token.
 * @returns a list of change objects.
 */
export function diffLines(
  oldStr: string,
  newStr: string,
  options: DiffCallbackNonabortable<string>
): undefined;
export function diffLines(
  oldStr: string,
  newStr: string,
  options: DiffLinesOptionsAbortable & CallbackOptionAbortable<string>
): undefined
export function diffLines(
  oldStr: string,
  newStr: string,
  options: DiffLinesOptionsNonabortable & CallbackOptionNonabortable<string>
): undefined
export function diffLines(
  oldStr: string,
  newStr: string,
  options: DiffLinesOptionsAbortable
): ChangeObject<string>[] | undefined
export function diffLines(
  oldStr: string,
  newStr: string,
  options?: DiffLinesOptionsNonabortable
): ChangeObject<string>[]
export function diffLines(oldStr: string, newStr: string, options?: any): undefined | ChangeObject<string>[] {
  // These options either split the text into something other than lines, need a change object for
  // every line, call back into the user's code, or limit the time that diffing may take
  if (
    typeof options !== 'function'
    && !options?.callback
    && !options?.comparator
    && !options?.newlineIsToken
    && !options?.oneChangePerToken
    && !options?.stripTrailingCr
    && options?.timeout == null
  ) {
    return lineDiff.diffChangedLines(oldStr, newStr, options ?? {});
  }
  return lineDiff.diff(oldStr, newStr, options);
}

// Kept for backwards compatibility. This is a rather arbitrary wrapper method
// that just calls `diffLines` with `ignoreWhitespace: true`. It's confusing to
// have two ways to do exactly the same thing in the API, so we no longer
// document this one (library users should explicitly use `diffLines` with
// `ignoreWhitespace: true` instead) but we keep it around to maintain
// compatibility with code that used old versions.
export function diffTrimmedLines(
  oldStr: string,
  newStr: string,
  options: DiffCallbackNonabortable<string>
): undefined;
export function diffTrimmedLines(
  oldStr: string,
  newStr: string,
  options: DiffLinesOptionsAbortable & CallbackOptionAbortable<string>
): undefined
export function diffTrimmedLines(
  oldStr: string,
  newStr: string,
  options: DiffLinesOptionsNonabortable & CallbackOptionNonabortable<string>
): undefined
export function diffTrimmedLines(
  oldStr: string,
  newStr: string,
  options: DiffLinesOptionsAbortable
): ChangeObject<string>[] | undefined
export function diffTrimmedLines(
  oldStr: string,
  newStr: string,
  options?: DiffLinesOptionsNonabortable
): ChangeObject<string>[]
export function diffTrimmedLines(oldStr: string, newStr: string, options?: any): undefined | ChangeObject<string>[] {
  options = generateOptions(options, {ignoreWhitespace: true});
  return diffLines(oldStr, newStr, options);
}

// Exported standalone so it can be used from jsonDiff too.
export function tokenize(value: string, options: DiffLinesOptionsAbortable | DiffLinesOptionsNonabortable) {
  if(options.stripTrailingCr) {
    // remove one \r before \n to match GNU diff's --strip-trailing-cr behavior
    value = value.replace(/\r\n/g, '\n');
  }

  if (options.newlineIsToken) {
    const tokens = value.split(/(\n|\r\n)/);
    // Ignore the final empty token that occurs if the string ends with a new line
    if (!tokens[tokens.length - 1]) {
      tokens.pop();
    }
    return tokens;
  }

  return value.match(/.*?\n|.+$/gs) || [];
}
