import type {ChangeObject, AllDiffOptions, AbortableDiffOptions, DiffCallbackNonabortable, CallbackOptionAbortable, CallbackOptionNonabortable, DiffCallbackAbortable, TimeoutOption, MaxEditLengthOption} from '../types.js';
import {enqueueTask} from '../util/yield.js';

/**
 * Like a ChangeObject, but with no value. buildValues fills in the values before the components
 * are returned to the caller.
 */
interface DraftChangeObject {
    added: boolean;
    removed: boolean;
    count: number;

    // Only added in buildValues:
    value?: any;
}

/** Marks a diagonal without a path in `bestPath`. (Real values of oldPos are never below -1.) */
const NO_PATH = -2;

/**
 * Records the moves chosen by the main loop: for each edit length (a "row") and each diagonal
 * visited, whether the best path to that diagonal ended with a deletion or with an insertion.
 * Takes one bit per move. Rows are packed into larger blocks, since there can be very many of them.
 */
class MoveLog {
  private blocks: Uint8Array[] = [];
  private starts: number[] = [];
  private minDiagonals: number[] = [];
  private block = new Uint8Array(0);
  private used = 0;

  get rowCount() {
    return this.starts.length;
  }

  addRow(minDiagonal: number, maxDiagonal: number) {
    const size = maxDiagonal < minDiagonal ? 0 : ((maxDiagonal - minDiagonal) >> 4) + 1;
    if (this.used + size > this.block.length) {
      this.block = new Uint8Array(Math.max(4096, size * 4));
      this.used = 0;
    }
    this.blocks.push(this.block);
    this.starts.push(this.used);
    this.minDiagonals.push(minDiagonal);
    this.used += size;
  }

  /** Marks the move to diagonal k in the last row as a deletion. Unmarked moves are insertions. */
  setDeletion(k: number) {
    const row = this.starts.length - 1,
          i = (k - this.minDiagonals[row]) >> 1;
    this.block[this.starts[row] + (i >> 3)] |= 1 << (i & 7);
  }

  isDeletion(row: number, k: number): boolean {
    const i = (k - this.minDiagonals[row]) >> 1;
    return (this.blocks[row][this.starts[row] + (i >> 3)] & (1 << (i & 7))) !== 0;
  }
}

/**
 * Bookkeeping for the "cut the common prefix + discard tokens unique to one side" optimisation
 * (see buildDiscardPlan). The maximal common prefix is cut off first; what remains of each input
 * is its rump. The occurrence scan only ever looks at the rump, and tokens that occur (after
 * normalization) on only one side of the rump can never be matched, so they are dropped and the
 * main Myers algorithm loop runs on the remaining skeleton only. This records the cut and the
 * skeleton plus everything needed to reinstate the dropped tokens afterwards.
 */
interface DiscardPlan<TokenT> {
  /** Length of the maximal common prefix, cut before diffing and reinstated at the front of the
   * output afterwards. The common suffix is deliberately not cut - see the comment at the cut
   * in buildDiscardPlan. */
  prefixLen: number;
  discard: {
    /** Normalized forms of the skeleton tokens; the main loop compares these. */
    oldSkNorm: TokenT[];
    newSkNorm: TokenT[];
    /** For each skeleton token, its index in the input it came from. Strictly
     * increasing. */
    oldSkToOrig: number[];
    newSkToOrig: number[];
    /** How many tokens were dropped from each side's rump. */
    discardedOld: number;
    discardedNew: number;
  };
}

export default class Diff<
  TokenT,
  ValueT extends Iterable<TokenT> = Iterable<TokenT>,
  InputValueT = ValueT
> {
  diff(
    oldStr: InputValueT,
    newStr: InputValueT,
    options: DiffCallbackNonabortable<ValueT>
  ): undefined;
  diff(
    oldStr: InputValueT,
    newStr: InputValueT,
    options: AllDiffOptions & AbortableDiffOptions & CallbackOptionAbortable<ValueT>
  ): undefined
  diff(
    oldStr: InputValueT,
    newStr: InputValueT,
    options: AllDiffOptions & CallbackOptionNonabortable<ValueT>
  ): undefined
  diff(
    oldStr: InputValueT,
    newStr: InputValueT,
    options: AllDiffOptions & AbortableDiffOptions
  ): ChangeObject<ValueT>[] | undefined
  diff(
    oldStr: InputValueT,
    newStr: InputValueT,
    options?: AllDiffOptions
  ): ChangeObject<ValueT>[]
  diff(
    oldStr: InputValueT,
    newStr: InputValueT,
    // Type below is not accurate/complete - see above for full possibilities - but it compiles
    options: DiffCallbackNonabortable<ValueT> | AllDiffOptions & Partial<CallbackOptionNonabortable<ValueT>> = {}
  ): ChangeObject<ValueT>[] | undefined {
    let callback: DiffCallbackAbortable<ValueT> | DiffCallbackNonabortable<ValueT> | undefined;
    if (typeof options === 'function') {
      callback = options;
      options = {};
    } else if ('callback' in options) {
      callback = options.callback;
    }
    // Allow subclasses to massage the input prior to running
    const oldString = this.castInput(oldStr, options);
    const newString = this.castInput(newStr, options);

    const oldTokens = this.removeEmpty(this.tokenize(oldString, options));
    const newTokens = this.removeEmpty(this.tokenize(newString, options));

    return this.diffWithOptionsObj(oldTokens, newTokens, options, callback);
  }

  private diffWithOptionsObj(
    oldTokens: TokenT[],
    newTokens: TokenT[],
    options: AllDiffOptions & Partial<TimeoutOption> & Partial<MaxEditLengthOption>,
    callback: DiffCallbackAbortable<ValueT> | DiffCallbackNonabortable<ValueT> | undefined
  ): ChangeObject<ValueT>[] | undefined {
    const done = (components: DraftChangeObject[]) => {
      // The main Myers algorithm loop (henceforth "the main loop", implemented below via repeated
      // calls to execEditLength) produced components for the skeleton of the rump only (the rump
      // being each input minus its cut common prefix, and the skeleton the rump minus its dropped
      // tokens). Reinstate the dropped tokens and the cut prefix with expandDiscarded, before
      // buildValues (which slices the *original* token arrays by component count).
      if (plan) {
        components = this.expandDiscarded(components, plan, options);
      }


      let value = this.buildValues(components, newTokens, oldTokens);
      value = this.postProcess(value, options);
      if (callback) {
        enqueueTask(function() { callback(value); });
        return undefined;
      } else {
        return value;
      }
    };

    let editLength = 1;
    let maxEditLength = oldTokens.length + newTokens.length;
    if(options.maxEditLength != null) {
      maxEditLength = Math.min(maxEditLength, options.maxEditLength);
    }
    const maxExecutionTime = options.timeout ?? Infinity;
    const abortAfterTimestamp = Date.now() + maxExecutionTime;

    // Tokens are compared in normalized form, but the returned change objects are built from the
    // original tokens.
    const oldNormalizedAll = oldTokens.map(token => this.normalizeToken(token, options)),
          newNormalizedAll = newTokens.map(token => this.normalizeToken(token, options));

    // A token that occurs (post-normalization) on only one side must be an insertion or a
    // deletion: no common subsequence can contain it, since every token of a common
    // subsequence occurs on both sides. Dropping such tokens before diffing therefore leaves
    // every possible match intact while shrinking the N and the D of the O(ND) main loop; the
    // dropped tokens are reinstated afterwards. The maximal common prefix is cut first so that
    // the occurrence scan only has to look at the part that changed - the unoptimised algorithm
    // consumes a common prefix in linear time anyway, so cutting it is not itself a speedup.
    // The common suffix is deliberately left in place - see the comment at the cut in
    // buildDiscardPlan.
    const plan = this.buildDiscardPlan(
      oldTokens, newTokens, oldNormalizedAll, newNormalizedAll, options);

    // So long as we were able to generate a `plan`, the main loop then runs on the skeleton.
    // All lengths from here on are skeleton lengths.
    const oldNormalized = plan
      ? (plan.discard.oldSkNorm)
      : oldNormalizedAll;
    const newNormalized = plan
      ? (plan.discard.newSkNorm)
      : newNormalizedAll;
    const newLen = newNormalized.length, oldLen = oldNormalized.length;

    if (plan) {
      // The dropped tokens (representing guaranteed insertions or deletions) cost one edit each:
      maxEditLength -= plan.discard.discardedOld + plan.discard.discardedNew;
    }

    // If the discard step has ALREADY used our full quota of edits - or if the maxEditLength
    // provided by the caller was negative, for some reason - then abort immediately:
    if (maxEditLength < 0) {
      if (callback) {
        enqueueTask(function() { (callback as DiffCallbackAbortable<ValueT>)(undefined); });
      }
      return undefined;
    }

    // With custom equality, matchEnds remembers how far each match went, so that rebuilding the
    // path in buildComponents never calls the user's comparator again. (It could be slow, or could
    // even give a different answer.) No two paths start matching at the same pair of positions, so
    // that pair identifies the match.
    const matchEnds = new Map<number, number>();
    function matchKey(oldPos: number, k: number) {
      return (oldPos + 1) * (newLen + 1) + oldPos - k + 1;
    }

    // Follows diagonal k from oldPos for as long as the tokens match, and returns the oldPos reached
    const skipCommon = (oldPos: number, k: number): number => {
      const start = oldPos,
            oldEnd = Math.min(oldLen, newLen + k);
      while (oldPos + 1 < oldEnd && this.equals(oldNormalized[oldPos + 1], newNormalized[oldPos + 1 - k], options)) {
        oldPos++;
      }
      if (!plan && oldPos > start) {
        matchEnds.set(matchKey(start, k), oldPos);
      }
      return oldPos;
    };
    const replayCommon = plan
      ? skipCommon
      : (oldPos: number, k: number) => matchEnds.get(matchKey(oldPos, k)) ?? oldPos;

    const moves = new MoveLog();

    // Seed editLength = 0, i.e. the content starts with the same values
    const seedOldPos = skipCommon(-1, 0);
    if (seedOldPos + 1 >= oldLen && seedOldPos + 1 >= newLen) {
      // The main loop's inputs are unchanged; the full inputs differ only by dropped tokens.
      return done(this.buildComponents(moves, 0, replayCommon, options));
    }

    // bestPath[offset + k] holds the oldPos reached by the furthest-reaching path on diagonal
    // k = oldPos - newPos, or NO_PATH. How each path got there is recorded separately, in
    // moves, at a cost of one bit per step; this keeps the loop free of object allocations.
    // Positions range over -1 <= oldPos < oldLen and -1 <= newPos < newLen, so the edit graph has
    // the oldLen + newLen + 1 diagonals -newLen..oldLen, and the loop below never leaves them: a
    // path that reaches an edge of the graph stops the exploration beyond it (see
    // minDiagonalToConsider and maxDiagonalToConsider). The loop also reads k - 1 and k + 1, hence
    // one spare slot on each side. Diagonals go negative, and JavaScript engines store negative
    // array indices as ordinary named properties rather than as array elements, which would make
    // every lookup in the loop a slow dictionary access; the offset keeps every index within
    // [0, oldLen + newLen + 2].
    const offset = newLen + 1;
    const bestPath = new Int32Array(oldLen + newLen + 3).fill(NO_PATH);
    bestPath[offset] = seedOldPos;

    // Once we hit the right edge of the edit graph on some diagonal k, we can
    // definitely reach the end of the edit graph in no more than k edits, so
    // there's no point in considering any moves to diagonal k+1 any more (from
    // which we're guaranteed to need at least k+1 more edits).
    // Similarly, once we've reached the bottom of the edit graph, there's no
    // point considering moves to lower diagonals.
    // We record this fact by setting minDiagonalToConsider and
    // maxDiagonalToConsider to some finite value once we've hit the edge of
    // the edit graph.
    // This optimization is not faithful to the original algorithm presented in
    // Myers's paper, which instead pointlessly extends D-paths off the end of
    // the edit graph - see page 7 of Myers's paper which notes this point
    // explicitly and illustrates it with a diagram. This has major performance
    // implications for some common scenarios. For instance, to compute a diff
    // where the new text simply appends d characters on the end of the
    // original text of length n, the true Myers algorithm will take O(n+d^2)
    // time while this optimization needs only O(n+d) time.
    let minDiagonalToConsider = -Infinity, maxDiagonalToConsider = Infinity;

    // The seed path may already sit on an edge of the graph (one text empty, or a prefix of the
    // other). Apply the same rule as the loop below; otherwise the first iteration would read one
    // slot before the start of bestPath when the new text is empty.
    if (seedOldPos + 1 >= oldLen) {
      maxDiagonalToConsider = -1;
    }
    if (seedOldPos + 1 >= newLen) {
      minDiagonalToConsider = 1;
    }

    // Main worker method. checks all permutations of a given edit length for acceptance.
    const execEditLength = () => {
      // k here represents the number of a diagonal in the edit graph
      // (The variable name k is chosen to match the Myers diff paper)
      const minK = Math.max(minDiagonalToConsider, -editLength),
            maxK = Math.min(maxDiagonalToConsider, editLength);
      moves.addRow(minK, maxK);

      for (let k = minK; k <= Math.min(maxDiagonalToConsider, editLength); k += 2) {
        const removeOldPos = bestPath[offset + k - 1],
              addOldPos = bestPath[offset + k + 1];
        // No one else is going to attempt to use this value, clear it
        bestPath[offset + k - 1] = NO_PATH;

        const canAdd = addOldPos !== NO_PATH && addOldPos - k < newLen;
        const canRemove = removeOldPos !== NO_PATH && removeOldPos + 1 < oldLen;
        if (!canAdd && !canRemove) {
          // If this path is a terminal then prune
          bestPath[offset + k] = NO_PATH;
          continue;
        }

        // Select the diagonal that we want to branch from. We select the prior
        // path whose position in the old string is the farthest from the origin
        // and does not pass the bounds of the diff graph
        let oldPos;
        if (!canRemove || (canAdd && removeOldPos < addOldPos)) {
          oldPos = addOldPos;
        } else {
          oldPos = removeOldPos + 1;
          moves.setDeletion(k);
        }

        oldPos = skipCommon(oldPos, k);
        const newPos = oldPos - k;

        if (oldPos + 1 >= oldLen && newPos + 1 >= newLen) {
          // If we have hit the end of both strings, then we are done
          return done(this.buildComponents(moves, k, replayCommon, options)) || true;
        } else {
          bestPath[offset + k] = oldPos;
          if (oldPos + 1 >= oldLen) {
            maxDiagonalToConsider = Math.min(maxDiagonalToConsider, k - 1);
          }
          if (newPos + 1 >= newLen) {
            minDiagonalToConsider = Math.max(minDiagonalToConsider, k + 1);
          }
        }
      }

      editLength++;
    };

    // Performs the length of edit iteration. Is a bit fugly as this has to support the
    // sync and async mode which is never fun. Loops over execEditLength until a value
    // is produced, or until the edit length exceeds options.maxEditLength (if given),
    // in which case it will return undefined.
    if (callback) {
      (function exec() {
        enqueueTask(function() {
          if (editLength > maxEditLength || Date.now() > abortAfterTimestamp) {
            return (callback as DiffCallbackAbortable<ValueT>)(undefined);
          }

          if (!execEditLength()) {
            exec();
          }
        });
      }());
    } else {
      while (editLength <= maxEditLength && Date.now() <= abortAfterTimestamp) {
        const ret = execEditLength();
        if (ret) {
          return ret as ChangeObject<ValueT>[];
        }
      }
    }
  }

  /**
   * Reconstructs the path that ends on diagonal k in the last row of `moves`, in output order. The
   * moves are read back to front; then the path is walked from the start. `replayCommon` returns
   * where the match (if any) that started at the given oldPos and diagonal ended.
   */
  private buildComponents(
    moves: MoveLog,
    k: number,
    replayCommon: (oldPos: number, k: number) => number,
    options: AllDiffOptions
  ): DraftChangeObject[] {
    const deletions: boolean[] = new Array(moves.rowCount);
    for (let row = moves.rowCount - 1; row >= 0; row--) {
      deletions[row] = moves.isDeletion(row, k);
      k += deletions[row] ? -1 : 1;
    }

    const components: DraftChangeObject[] = [];
    function emit(count: number, added: boolean, removed: boolean) {
      const last = components[components.length - 1];
      if (options.oneChangePerToken) {
        for (let i = 0; i < count; i++) {
          components.push({count: 1, added, removed});
        }
      } else if (last && last.added === added && last.removed === removed) {
        last.count += count;
      } else if (count) {
        components.push({count, added, removed});
      }
    }

    // k is now 0, the diagonal that every path starts on.
    let oldPos = replayCommon(-1, k);
    emit(oldPos + 1, false, false);
    for (const deletion of deletions) {
      emit(1, !deletion, deletion);
      k += deletion ? 1 : -1;
      const start = oldPos + (deletion ? 1 : 0);
      oldPos = replayCommon(start, k);
      emit(oldPos - start, false, false);
    }
    return components;
  }

  // Receives tokens that have already been through normalizeToken().
  equals(left: TokenT, right: TokenT, options: AllDiffOptions): boolean {
    if (options.comparator) {
      return options.comparator(left, right);
    } else {
      return left === right;
    }
  }

  // Maps a token to the form it should be compared in (e.g. lowercased). Called once per token up
  // front, rather than on every call to equals(), which the diff loop makes many times per token.
  // Subclasses that override this should build on super.normalizeToken() so that ignoreCase keeps
  // working.
  normalizeToken(token: TokenT, options: AllDiffOptions): TokenT {
    // Only strings have a case. Tokens can be any value in diffArrays, which has no ignoreCase
    // option but may still be passed one, so leave other tokens alone rather than throwing.
    if (options.ignoreCase && typeof token === 'string') {
      return token.toLowerCase() as TokenT;
    }
    return token;
  }

  /**
   * Builds a DiscardPlan by first cutting the maximal common prefix, then collecting the distinct
   * (normalized) token values on both sides of the rump and dropping every token whose value
   * does not occur on the other side, unless a custom comparator was passed or equals was
   * overridden. NaN is a special case that is dropped.
   *
   * (Note that our default equals() method just uses `===`, which is ALMOST an equivalence
   * relation except when one operand is NaN, in which case it always returns false, and is also
   * identical to the notion of equality used by `Set`s for all values except NaN. Thus under our
   * default notion of token equality, NaN tokens are never equal to anything, including other NaN
   * tokens, so ALWAYS represent insertions or deletions. Really this is a fairly silly special
   * case that is unlikely to come up, but we handle it just in case somebody calls diffArrays with
   * an array with NaN in it.)
   *
   * Returns undefined - and leaves the caller running the plain, unoptimised algorithm - if a
   * custom `comparator` was passed or `equals` is overridden by a subclass, since then we can't
   * collect each side's items in a Set to determine which items are unique to one side (as the
   * set's notion of equality may differ from the comparator's).
   */
  private buildDiscardPlan(
    oldTokens: TokenT[],
    newTokens: TokenT[],
    oldNormalized: TokenT[],
    newNormalized: TokenT[],
    options: AllDiffOptions
  ): DiscardPlan<TokenT> | undefined {
    if (options.comparator) {
      return undefined;
    }
    if (this.equals !== Diff.prototype.equals) {
      return undefined;
    }

    // Cut the maximal common prefix, so that the occurrence scan below only looks at the part
    // that changed after it. The comparison here is the same one the main loop's seed path uses
    // to consume the prefix, so this cuts exactly the unoptimised algorithm's first equal run.
    // Note that the common *suffix* cannot be cut the same way: the unoptimised algorithm's final
    // equal run is whatever its chosen alignment matches last, which is not necessarily the
    // maximal common suffix (e.g. diffChars('aa', 'ba') produces [insert 'b'][equal 'a']
    // [delete 'a'], matching the old leading 'a' against the new trailing 'a' and deleting the
    // old trailing 'a' - cutting the suffix would force [delete 'a'][insert 'b'][equal 'a']
    // instead), so forcing the suffix to the ends would change which minimal edit script gets
    // picked.
    const minLen = Math.min(oldNormalized.length, newNormalized.length);
    let prefixLen = 0;
    while (prefixLen < minLen && oldNormalized[prefixLen] === newNormalized[prefixLen]) {
      prefixLen++;
    }

    // The values occurring anywhere in each side's rump; a rump token whose value is absent from
    // the other side's set is dropped.
    const oldValues = new Set<TokenT>();
    for (let i = prefixLen; i < oldNormalized.length; i++) {
      oldValues.add(oldNormalized[i]);
    }
    const newValues = new Set<TokenT>();
    for (let i = prefixLen; i < newNormalized.length; i++) {
      newValues.add(newNormalized[i]);
    }

    // Set equality agrees with === except for NaN, which never matches and must be dropped even
    // if it occurs on both sides. Remember where each retained token sat in its input.
    function buildSkeleton(norm: TokenT[], otherValues: Set<TokenT>) {
      const skNorm: TokenT[] = [];
      const skToOrig: number[] = [];
      for (let i = prefixLen; i < norm.length; i++) {
        if (!Number.isNaN(norm[i]) && otherValues.has(norm[i])) {
          skNorm.push(norm[i]);
          skToOrig.push(i);
        }
      }
      return {skNorm, skToOrig};
    }
    const oldS = buildSkeleton(oldNormalized, newValues);
    const newS = buildSkeleton(newNormalized, oldValues);
    return {
      prefixLen,
      discard: {
        oldSkNorm: oldS.skNorm,
        newSkNorm: newS.skNorm,
        oldSkToOrig: oldS.skToOrig,
        newSkToOrig: newS.skToOrig,
        discardedOld: oldNormalized.length - prefixLen - oldS.skNorm.length,
        discardedNew: newNormalized.length - prefixLen - newS.skNorm.length
      }
    };
  }

  /**
   * Reinstates both the common prefix and unique-to-one-side tokens dropped by buildDiscardPlan
   * into the main loop's output. Both `components` and the return value are in output order.
   */
  private expandDiscarded(
    components: DraftChangeObject[],
    plan: DiscardPlan<TokenT>,
    options: AllDiffOptions
  ): DraftChangeObject[] {
    const {prefixLen, discard} = plan;
    const endOld = prefixLen + discard.discardedOld + discard.oldSkNorm.length;
    const endNew = prefixLen + discard.discardedNew + discard.newSkNorm.length;
    const out: DraftChangeObject[] = [];

    function emit(count: number, added: boolean, removed: boolean) {
      if (options.oneChangePerToken) {
        for (let i = 0; i < count; i++) {
          out.push({added, removed, count: 1});
        }
      } else if (count) {
        out.push({added, removed, count});
      }
    }

    emit(prefixLen, false, false);

    // Next skeleton index unconsumed on each side.
    let skOld = 0, skNew = 0;

    // Each "gap" between matches (i.e. conserved/equal/unchanged tokens) begins just after the
    // previous match on each side.
    let oldGapStart = prefixLen, newGapStart = prefixLen;

    for (const component of components) {
      if (component.added) {
        skNew += component.count;
      } else if (component.removed) {
        skOld += component.count;
      } else {
        let equalCount = 0;
        for (let i = 0; i < component.count; i++) {
          const oldGapEnd = discard.oldSkToOrig[skOld++];
          const newGapEnd = discard.newSkToOrig[skNew++];
          if (oldGapEnd !== oldGapStart || newGapEnd !== newGapStart) {
            // Everything since the previous match is an edit, whether it came from the skeleton
            // or was discarded. Emit removals first, as in the unoptimised diff.
            emit(equalCount, false, false);
            equalCount = 0;
            emit(oldGapEnd - oldGapStart, false, true);
            emit(newGapEnd - newGapStart, true, false);
          }
          equalCount++;
          oldGapStart = oldGapEnd + 1;
          newGapStart = newGapEnd + 1;
        }
        emit(equalCount, false, false);
      }
    }
    emit(endOld - oldGapStart, false, true);
    emit(endNew - newGapStart, true, false);
    return out;
  }

  removeEmpty(array: TokenT[]): TokenT[] {
    const ret: TokenT[] = [];
    for (let i = 0; i < array.length; i++) {
      if (array[i]) {
        ret.push(array[i]);
      }
    }
    return ret;
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  castInput(value: InputValueT, options: AllDiffOptions): ValueT {
    return value as unknown as ValueT;
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  tokenize(value: ValueT, options: AllDiffOptions): TokenT[] {
    return Array.from(value);
  }

  join(chars: TokenT[]): ValueT {
    // Assumes ValueT is string, which is the case for most subclasses.
    // When it's false, e.g. in diffArrays, this method needs to be overridden (e.g. with a no-op)
    // Yes, the casts are verbose and ugly, because this pattern - of having the base class SORT OF
    // assume tokens and values are strings, but not completely - is weird and janky.
    return (chars as string[]).join('') as unknown as ValueT;
  }

  postProcess(
    changeObjects: ChangeObject<ValueT>[],
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    options: AllDiffOptions
  ): ChangeObject<ValueT>[] {
    return changeObjects;
  }

  get useLongestToken(): boolean {
    return false;
  }

  private buildValues(
    components: DraftChangeObject[],
    newTokens: TokenT[],
    oldTokens: TokenT[]
  ): ChangeObject<ValueT>[] {
    // The components arrive in output order, covering the full inputs (the dropped tokens and the
    // cut prefix have already been reinstated), so walking them in order walks both token arrays.
    const componentLen = components.length;
    let componentPos = 0,
        newPos = 0,
        oldPos = 0;

    for (; componentPos < componentLen; componentPos++) {
      const component = components[componentPos];
      if (!component.removed) {
        if (!component.added && this.useLongestToken) {
          let value = newTokens.slice(newPos, newPos + component.count);
          value = value.map(function(value, i) {
            const oldValue = oldTokens[oldPos + i];
            return (oldValue as string).length > (value as string).length ? oldValue : value;
          });

          component.value = this.join(value);
        } else {
          component.value = this.join(newTokens.slice(newPos, newPos + component.count));
        }
        newPos += component.count;

        // Common case
        if (!component.added) {
          oldPos += component.count;
        }
      } else {
        component.value = this.join(oldTokens.slice(oldPos, oldPos + component.count));
        oldPos += component.count;
      }
    }

    return components as ChangeObject<ValueT>[];
  }
}
