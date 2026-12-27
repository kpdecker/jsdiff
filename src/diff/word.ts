import Diff from './base.js';
import type { ChangeObject, CallbackOptionAbortable, CallbackOptionNonabortable, DiffCallbackNonabortable, DiffWordsOptionsAbortable, DiffWordsOptionsNonabortable} from '../types.js';
import { longestCommonPrefix, longestCommonSuffix, replacePrefix, replaceSuffix, removePrefix, removeSuffix, maximumOverlap, leadingWs, trailingWs, leadingAndTrailingWs, segment } from '../util/string.js';

// Based on https://en.wikipedia.org/wiki/Latin_script_in_Unicode
//
// Chars/ranges counted as "word" characters by this regex are as follows:
//
// + U+00AD  Soft hyphen
// + 00C0–00FF (letters with diacritics from the Latin-1 Supplement), except:
//   - U+00D7  × Multiplication sign
//   - U+00F7  ÷ Division sign
// + Latin Extended-A, 0100–017F
// + Latin Extended-B, 0180–024F
// + IPA Extensions, 0250–02AF
// + Spacing Modifier Letters, 02B0–02FF, except:
//   - U+02C7  ˇ &#711;  Caron
//   - U+02D8  ˘ &#728;  Breve
//   - U+02D9  ˙ &#729;  Dot Above
//   - U+02DA  ˚ &#730;  Ring Above
//   - U+02DB  ˛ &#731;  Ogonek
//   - U+02DC  ˜ &#732;  Small Tilde
//   - U+02DD  ˝ &#733;  Double Acute Accent
// + Latin Extended Additional, 1E00–1EFF
const extendedWordChars = 'a-zA-Z0-9_\\u{AD}\\u{C0}-\\u{D6}\\u{D8}-\\u{F6}\\u{F8}-\\u{2C6}\\u{2C8}-\\u{2D7}\\u{2DE}-\\u{2FF}\\u{1E00}-\\u{1EFF}';

// Each token is one of the following:
// - A punctuation mark plus the surrounding whitespace
// - A word plus the surrounding whitespace
// - Pure whitespace (but only in the special case where the entire text
//   is just whitespace)
//
// We have to include surrounding whitespace in the tokens because the two
// alternative approaches produce horribly broken results:
// * If we just discard the whitespace, we can't fully reproduce the original
//   text from the sequence of tokens and any attempt to render the diff will
//   get the whitespace wrong.
// * If we have separate tokens for whitespace, then in a typical text every
//   second token will be a single space character. But this often results in
//   the optimal diff between two texts being a perverse one that preserves
//   the spaces between words but deletes and reinserts actual common words.
//   See https://github.com/kpdecker/jsdiff/issues/160#issuecomment-1866099640
//   for an example.
//
// Keeping the surrounding whitespace of course has implications for
// .normalizeToken and .join, not just .tokenize.

// This regex does NOT fully implement the tokenization rules described above.
// Instead, it gives runs of whitespace their own "token". The tokenize method
// then handles stitching whitespace tokens onto adjacent word or punctuation
// tokens.
const tokenizeIncludingWhitespace = new RegExp(`[${extendedWordChars}]+|\\s+|[^${extendedWordChars}]`, 'ug');


type WordOptions = DiffWordsOptionsAbortable | DiffWordsOptionsNonabortable;

// An underscore is a word character in the default tokenizer, even at the
// ends of identifiers. Only ignore whole punctuation segments, so e.g. the
// apostrophe in "don't" remains significant if a segmenter keeps it in a word.
function isSeparator(part: string, options: WordOptions): boolean {
  return (/\s/).test(part) || (!!options.ignorePunctuation && (/^[^\P{P}_]+$/u).test(part));
}

function splitParts(value: string, options: WordOptions): string[] {
  let parts;
  if (options.intlSegmenter) {
    const segmenter: Intl.Segmenter = options.intlSegmenter;
    if (segmenter.resolvedOptions().granularity != 'word') {
      throw new Error('The segmenter passed must have a granularity of "word"');
    }
    // We want `parts` to be an array whose elements alternate between being
    // pure whitespace and being pure non-whitespace. This is ALMOST what the
    // segments returned by a word-based Intl.Segmenter already look like,
    // but not quite - see explanation in the docs of our custom segment()
    // function.
    parts = segment(value, segmenter);
  } else {
    parts = value.match(tokenizeIncludingWhitespace) || [];
  }
  return parts;
}

function separators(value: string, options: WordOptions): [string, string] {
  if (!options.ignorePunctuation) {
    return leadingAndTrailingWs(value, options.intlSegmenter);
  }
  // Use the same token boundaries as tokenize(), including the segmenter's
  // treatment of punctuation inside words and diacritics on whitespace.
  const parts = splitParts(value, options);
  let start = 0, end = parts.length;
  while (start < parts.length && isSeparator(parts[start], options)) {
    start++;
  }
  while (end && isSeparator(parts[end - 1], options)) {
    end--;
  }
  return [parts.slice(0, start).join(''), parts.slice(end).join('')];
}

function leadingSeparator(value: string, options: WordOptions): string {
  return options.ignorePunctuation ? separators(value, options)[0] : leadingWs(value, options.intlSegmenter);
}

function trailingSeparator(value: string, options: WordOptions): string {
  return options.ignorePunctuation ? separators(value, options)[1] : trailingWs(value, options.intlSegmenter);
}

class WordDiff extends Diff<string, string> {
  normalizeToken(token: string, options: WordOptions) {
    if (options.ignorePunctuation) {
      const [before, after] = separators(token, options);
      return super.normalizeToken(token.slice(before.length, token.length - after.length), options);
    }
    return super.normalizeToken(token, options).trim();
  }

  tokenize(value: string, options: WordOptions = {}) {
    const parts = splitParts(value, options);
    const tokens: string[] = [];
    // Collect runs of whitespace and ignored punctuation together. A gap
    // belongs to both adjacent tokens until postProcess distributes it.
    let gap = '';
    for (const part of parts) {
      if (isSeparator(part, options)) {
        gap += part;
      } else {
        if (gap && tokens.length) {
          tokens[tokens.length - 1] += gap;
        }
        tokens.push(gap + part);
        gap = '';
      }
    }
    if (gap) {
      if (tokens.length) {
        tokens[tokens.length - 1] += gap;
      } else {
        tokens.push(gap);
      }
    }
    return tokens;
  }

  join(tokens: string[], options: WordOptions = {}) {
    // Tokens being joined here will always have appeared consecutively in the
    // same text, so we can simply strip off the leading separators from all the
    // tokens except the first (and except any separator-only tokens - but such
    // a token will always be the first and only token anyway) and then join them
    // and the whitespace around words and punctuation will end up correct.
    return tokens.map((token, i) => {
      if (i == 0) {
        return token;
      } else if (options.ignorePunctuation) {
        return token.slice(leadingSeparator(token, options).length);
      } else {
        return token.replace((/^\s+/), '');
      }
    }).join('');
  }

  postProcess(changes: ChangeObject<string>[], options: any): ChangeObject<string>[] {
    if (!changes.length) {
      return changes;
    }

    if (!options.oneChangePerToken) {
      dedupeWhitespaceInDiff(changes, options);
      return changes;
    }

    // Now the messier path, where oneChangePerToken is true (and the `changes`
    // array already has one change object per token).
    // dedupeWhitespaceInDiff depends on runs of kept/inserted/deleted
    // changes being grouped into a single change object - i.e. the very
    // behaviour that oneChangePerToken turns off. So, although it's a bit
    // clumsy, we manually group them here, then run the whitespace deduping,
    // then split them into single-token change objects again.
    const groupedChanges: ChangeObject<string>[] = [];
    let currentGroup: ChangeObject<string>[] = [changes.shift()!];
    for (const change of changes) {
      if (change.added == currentGroup[0].added && change.removed == currentGroup[0].removed) {
        currentGroup.push(change);
      } else {
        groupedChanges.push({
          added: currentGroup[0].added,
          removed: currentGroup[0].removed,
          value: this.join(currentGroup.map(change => change.value), options),
          count: currentGroup.length
        });
        currentGroup = [change];
      }
    }
    groupedChanges.push({
      added: currentGroup[0].added,
      removed: currentGroup[0].removed,
      value: this.join(currentGroup.map(change => change.value), options),
      count: currentGroup.length
    });

    // Run the same whitespace deduping that would've happened in the non-oneChangePerToken case
    dedupeWhitespaceInDiff(groupedChanges, options);

    // And now split everything up into single-token change objects again!
    const result: ChangeObject<string>[] = [];
    for (const change of groupedChanges) {
      for (const [i, token] of this.tokenize(change.value, options).entries()) {
        result.push({
          added: change.added,
          removed: change.removed,
          value: i == 0 ? token : token.substring(leadingSeparator(token, options).length),
          count: 1
        });
      }
    }
    return result;
  }
}

export const wordDiff = new WordDiff();

/**
 * diffs two blocks of text, treating each word and each punctuation mark as a token.
 * Whitespace is ignored when computing the diff (but preserved as far as possible in the final change objects).
 *
 * @returns a list of change objects.
 */
export function diffWords(
  oldStr: string,
  newStr: string,
  options: DiffCallbackNonabortable<string>
): undefined;
export function diffWords(
  oldStr: string,
  newStr: string,
  options: DiffWordsOptionsAbortable & CallbackOptionAbortable<string>
): undefined
export function diffWords(
  oldStr: string,
  newStr: string,
  options: DiffWordsOptionsNonabortable & CallbackOptionNonabortable<string>
): undefined
export function diffWords(
  oldStr: string,
  newStr: string,
  options: DiffWordsOptionsAbortable
): ChangeObject<string>[] | undefined
export function diffWords(
  oldStr: string,
  newStr: string,
  options?: DiffWordsOptionsNonabortable
): ChangeObject<string>[]
export function diffWords(oldStr: string, newStr: string, options?: any): undefined | ChangeObject<string>[] {
  // This option has never been documented and never will be (it's clearer to
  // just call `diffWordsWithSpace` directly if you need that behavior), but
  // has existed in jsdiff for a long time, so we retain support for it here
  // for the sake of backwards compatibility.
  if (options?.ignoreWhitespace != null && !options.ignoreWhitespace) {
    return diffWordsWithSpace(oldStr, newStr, options);
  }

  return wordDiff.diff(oldStr, newStr, options);
}

function dedupeWhitespaceInDiff(
  changes: ChangeObject<string>[],
  options: WordOptions
): void {
  let lastKeep: ChangeObject<string> | null = null;
  // Change objects representing any insertion or deletion since the last
  // "keep" change object. There can be at most one of each.
  let insertion: ChangeObject<string> | null = null;
  let deletion: ChangeObject<string> | null = null;
  changes.forEach(change => {
    if (change.added) {
      insertion = change;
    } else if (change.removed) {
      deletion = change;
    } else {
      if (insertion || deletion) { // May be false at start of text
        dedupeWhitespaceInChangeObjects(lastKeep, deletion, insertion, change, options);
      }
      lastKeep = change;
      insertion = null;
      deletion = null;
    }
  });
  if (insertion || deletion) {
    dedupeWhitespaceInChangeObjects(lastKeep, deletion, insertion, null, options);
  }
}

function dedupeWhitespaceInChangeObjects(
  startKeep: ChangeObject<string> | null,
  deletion: ChangeObject<string> | null,
  insertion: ChangeObject<string> | null,
  endKeep: ChangeObject<string> | null,
  options: WordOptions
): void {
  // When ignorePunctuation is set, all references to whitespace below
  // include standalone punctuation.
  // Before returning, we tidy up the leading and trailing whitespace of the
  // change objects to eliminate cases where trailing whitespace in one object
  // is repeated as leading whitespace in the next.
  // Below are examples of the outcomes we want here to explain the code.
  // I=insert, K=keep, D=delete
  // 1. diffing 'foo bar baz' vs 'foo baz'
  //    Prior to cleanup, we have K:'foo ' D:' bar ' K:' baz'
  //    After cleanup, we want:   K:'foo ' D:'bar ' K:'baz'
  //
  // 2. Diffing 'foo bar baz' vs 'foo qux baz'
  //    Prior to cleanup, we have K:'foo ' D:' bar ' I:' qux ' K:' baz'
  //    After cleanup, we want K:'foo ' D:'bar' I:'qux' K:' baz'
  //
  // 3. Diffing 'foo\nbar baz' vs 'foo baz'
  //    Prior to cleanup, we have K:'foo ' D:'\nbar ' K:' baz'
  //    After cleanup, we want K'foo' D:'\nbar' K:' baz'
  //
  // 4. Diffing 'foo baz' vs 'foo\nbar baz'
  //    Prior to cleanup, we have K:'foo\n' I:'\nbar ' K:' baz'
  //    After cleanup, we ideally want K'foo' I:'\nbar' K:' baz'
  //    but don't actually manage this currently (the pre-cleanup change
  //    objects don't contain enough information to make it possible).
  //
  // 5. Diffing 'foo   bar baz' vs 'foo  baz'
  //    Prior to cleanup, we have K:'foo  ' D:'   bar ' K:'  baz'
  //    After cleanup, we want K:'foo  ' D:' bar ' K:'baz'
  //
  // Our handling is unavoidably imperfect in the case where there's a single
  // indel between keeps and the whitespace has changed. For instance, consider
  // diffing 'foo\tbar\nbaz' vs 'foo baz'. Unless we create an extra change
  // object to represent the insertion of the space character (which isn't even
  // a token), we have no way to avoid losing information about the texts'
  // original whitespace in the result we return. Still, we do our best to
  // output something that will look sensible if we e.g. print it with
  // insertions in green and deletions in red.

  // Between two "keep" change objects (or before the first or after the last
  // change object), we can have either:
  // * A "delete" followed by an "insert"
  // * Just an "insert"
  // * Just a "delete"
  // We handle the three cases separately.
  if (deletion && insertion) {
    const [oldWsPrefix, oldWsSuffix] = separators(deletion.value, options);
    const [newWsPrefix, newWsSuffix] = separators(insertion.value, options);

    if (startKeep) {
      const commonWsPrefix = longestCommonPrefix(oldWsPrefix, newWsPrefix);
      startKeep.value = replaceSuffix(startKeep.value, newWsPrefix, commonWsPrefix);
      deletion.value = removePrefix(deletion.value, commonWsPrefix);
      insertion.value = removePrefix(insertion.value, commonWsPrefix);
    }
    if (endKeep) {
      const commonWsSuffix = longestCommonSuffix(oldWsSuffix, newWsSuffix);
      endKeep.value = replacePrefix(endKeep.value, newWsSuffix, commonWsSuffix);
      deletion.value = removeSuffix(deletion.value, commonWsSuffix);
      insertion.value = removeSuffix(insertion.value, commonWsSuffix);
    }
  } else if (insertion) {
    // The whitespaces all reflect what was in the new text rather than
    // the old, so we essentially have no information about whitespace
    // insertion or deletion. We just want to dedupe the whitespace.
    // We do that by having each change object keep its trailing
    // whitespace and deleting duplicate leading whitespace where
    // present.
    if (startKeep) {
      const ws = leadingSeparator(insertion.value, options);
      insertion.value = insertion.value.substring(ws.length);
    }
    if (endKeep) {
      const ws = leadingSeparator(endKeep.value, options);
      endKeep.value = endKeep.value.substring(ws.length);
    }
  // otherwise we've got a deletion and no insertion
  } else if (startKeep && endKeep) {
    const newWsFull = leadingSeparator(endKeep.value, options),
        [delWsStart, delWsEnd] = separators(deletion!.value, options);

    // Any whitespace that comes straight after startKeep in both the old and
    // new texts, assign to startKeep and remove from the deletion.
    const newWsStart = longestCommonPrefix(newWsFull, delWsStart);
    deletion!.value = removePrefix(deletion!.value, newWsStart);

    // Any whitespace that comes straight before endKeep in both the old and
    // new texts, and hasn't already been assigned to startKeep, assign to
    // endKeep and remove from the deletion.
    const newWsEnd = longestCommonSuffix(
      removePrefix(newWsFull, newWsStart),
      delWsEnd
    );
    deletion!.value = removeSuffix(deletion!.value, newWsEnd);
    endKeep.value = replacePrefix(endKeep.value, newWsFull, newWsEnd);

    // If there's any whitespace from the new text that HASN'T already been
    // assigned, assign it to the start:
    startKeep.value = replaceSuffix(
      startKeep.value,
      newWsFull,
      newWsFull.slice(0, newWsFull.length - newWsEnd.length)
    );
  } else if (endKeep) {
    // We are at the start of the text. Preserve all the whitespace on
    // endKeep, and just remove whitespace from the end of deletion to the
    // extent that it overlaps with the start of endKeep.
    const endKeepWsPrefix = leadingSeparator(endKeep.value, options);
    const deletionWsSuffix = trailingSeparator(deletion!.value, options);
    const overlap = maximumOverlap(deletionWsSuffix, endKeepWsPrefix);
    deletion!.value = removeSuffix(deletion!.value, overlap);
  } else if (startKeep) {
    // We are at the END of the text. Preserve all the whitespace on
    // startKeep, and just remove whitespace from the start of deletion to
    // the extent that it overlaps with the end of startKeep.
    const startKeepWsSuffix = trailingSeparator(startKeep.value, options);
    const deletionWsPrefix = leadingSeparator(deletion!.value, options);
    const overlap = maximumOverlap(startKeepWsSuffix, deletionWsPrefix);
    deletion!.value = removePrefix(deletion!.value, overlap);
  }
}


class WordsWithSpaceDiff extends Diff<string, string> {
  tokenize(value: string) {
    // Slightly different to the tokenizeIncludingWhitespace regex used above in
    // that this one treats each individual newline as a distinct token, rather
    // than merging them into other surrounding whitespace. This was requested
    // in https://github.com/kpdecker/jsdiff/issues/180 &
    //    https://github.com/kpdecker/jsdiff/issues/211
    const regex = new RegExp(`(\\r?\\n)|[${extendedWordChars}]+|[^\\S\\n\\r]+|[^${extendedWordChars}]`, 'ug');
    return value.match(regex) || [];
  }
}

export const wordsWithSpaceDiff = new WordsWithSpaceDiff();

/**
 * diffs two blocks of text, treating each word, punctuation mark, newline, or run of (non-newline) whitespace as a token.
 * @returns a list of change objects
 */
export function diffWordsWithSpace(
  oldStr: string,
  newStr: string,
  options: DiffCallbackNonabortable<string>
): undefined;
export function diffWordsWithSpace(
  oldStr: string,
  newStr: string,
  options: DiffWordsOptionsAbortable & CallbackOptionAbortable<string>
): undefined
export function diffWordsWithSpace(
  oldStr: string,
  newStr: string,
  options: DiffWordsOptionsNonabortable & CallbackOptionNonabortable<string>
): undefined
export function diffWordsWithSpace(
  oldStr: string,
  newStr: string,
  options: DiffWordsOptionsAbortable
): ChangeObject<string>[] | undefined
export function diffWordsWithSpace(
  oldStr: string,
  newStr: string,
  options?: DiffWordsOptionsNonabortable
): ChangeObject<string>[]
export function diffWordsWithSpace(oldStr: string, newStr: string, options?: any): undefined | ChangeObject<string>[] {
  return wordsWithSpaceDiff.diff(oldStr, newStr, options);
}
