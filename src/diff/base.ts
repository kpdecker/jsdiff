import type {ChangeObject, AllDiffOptions, AbortableDiffOptions, DiffCallbackNonabortable, CallbackOptionAbortable, CallbackOptionNonabortable, DiffCallbackAbortable, TimeoutOption, MaxEditLengthOption} from '../types.js';
import {enqueueTask} from '../util/yield.js';
import {longestCommonSubsequence, type MatchRun} from '../util/lcs.js';

/**
 * Like a ChangeObject, but with no value and an extra `previousComponent` property.
 * While the diff algorithm runs, components are chained back-to-front via `.previousComponent`
 * (each path through the edit graph owns the tail of such a chain); once a path reaches the end,
 * `done` converts the chain into an array in output order, dropping the links; buildValues then
 * fills in the values before the components are returned to the caller.
 */
interface DraftChangeObject {
    added: boolean;
    removed: boolean;
    count: number;
    previousComponent?: DraftChangeObject;

    // Only added in buildValues:
    value?: any;
}

/**
 * Bookkeeping for the "cut the common prefix + discard tokens unique to one side" optimisation
 * (see buildDiscardPlan). The maximal common prefix is cut off first; what remains of each input
 * is its rump. The occurrence scan only ever looks at the rump, and tokens that occur (after
 * normalization) on only one side of the rump can never be matched, so they are dropped and the
 * main Myers algorithm loop runs on the remaining skeleton only. This records the cut and the
 * skeleton plus everything needed to reinstate the dropped tokens afterwards.
 */
interface DiscardPlan {
  /** Length of the maximal common prefix, cut before diffing and reinstated at the front of the
   * output afterwards. The common suffix is deliberately not cut - see the comment at the cut
   * in buildDiscardPlan. */
  prefixLen: number;
  /** The skeletons, with each token replaced by an integer in [0, idCount). Two tokens have the same
   * id if and only if their normalized forms are equal. The main loop compares these. */
  oldIds: number[];
  newIds: number[];
  idCount: number;
  /** For each skeleton token, its index in the input it came from. Strictly increasing. */
  oldSkToOrig: number[];
  newSkToOrig: number[];
}

/** The edit length up to which it's not worth considering longestCommonSubsequence. */
const MIN_SWITCH_EDIT_LENGTH = 32;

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
    const plan = this.buildDiscardPlan(oldNormalizedAll, newNormalizedAll, options);

    // So long as we were able to generate a `plan`, the main loop then runs on the skeleton.
    // All lengths from here on are skeleton lengths.
    const oldLen = plan ? plan.oldIds.length : oldTokens.length,
          newLen = plan ? plan.newIds.length : newTokens.length;

    if (plan) {
      // The dropped tokens (representing guaranteed insertions or deletions) cost one edit each:
      maxEditLength -= oldTokens.length - plan.prefixLen - oldLen;
      maxEditLength -= newTokens.length - plan.prefixLen - newLen;
    }

    // If the discard step has ALREADY used our full quota of edits - or if the maxEditLength
    // provided by the caller was negative, for some reason - then abort immediately:
    if (maxEditLength < 0) {
      if (callback) {
        enqueueTask(function() { (callback as DiffCallbackAbortable<ValueT>)(undefined); });
      }
      return undefined;
    }

    // Whether the tokens at oldPos and newPos match, when there is no plan.
    const equalsAt = (oldPos: number, newPos: number) =>
      this.equals(oldNormalizedAll[oldPos], newNormalizedAll[newPos], options);

    // What we need to remember about a path to be able to output it, as a chain with the last item
    // first. With a plan, that is only the matches, since expandDiscarded works out the edits from
    // them. Without one, it is every component, since the edits must come out in path order.
    type Trail = MatchRun | DraftChangeObject | undefined;
    const finish = (trail: Trail) => done(plan
      ? this.expandDiscarded(trail as MatchRun | undefined, plan, oldTokens.length, newTokens.length, options)
      : this.unchain(trail as DraftChangeObject | undefined));
    const addMatches = (trail: Trail, oldEnd: number, newEnd: number, count: number): Trail => plan
      ? {oldEnd, newEnd, count, previous: trail as MatchRun | undefined}
      : this.addToPath(trail as DraftChangeObject | undefined, false, false, count, options);

    // Seed editLength = 0, i.e. the content starts with the same values
    let seedCount = 0;
    while (seedCount < oldLen && seedCount < newLen && (plan
      ? plan.oldIds[seedCount] === plan.newIds[seedCount]
      : equalsAt(seedCount, seedCount))) {
      seedCount++;
    }
    const seedTrail = seedCount ? addMatches(undefined, seedCount, seedCount, seedCount) : undefined;
    if (seedCount >= oldLen && seedCount >= newLen) {
      // The main loop's inputs are unchanged; the full inputs differ only by dropped tokens.
      return finish(seedTrail);
    }

    // bestPos[offset + k] is how many old tokens the furthest-reaching path on diagonal
    // k = oldPos - newPos has consumed, or -1 if there is no such path, and trails[offset + k] is
    // that path's trail. (They are two arrays, rather than one array of objects, because allocating
    // an object for every step of every path would take most of the running time.)
    // Positions range over 0 <= oldPos <= oldLen and 0 <= newPos <= newLen, so the edit graph has
    // the oldLen + newLen + 1 diagonals -newLen..oldLen, and the loop below never leaves them: a
    // path that reaches an edge of the graph stops the exploration beyond it (see
    // minDiagonalToConsider and maxDiagonalToConsider). The loop also reads k - 1 and k + 1, hence
    // one spare slot on each side. Diagonals go negative, and JavaScript engines store negative
    // array indices as ordinary named properties rather than as array elements, which would make
    // every lookup in the loop a slow dictionary access; the offset keeps every index within
    // [0, oldLen + newLen + 2].
    const offset = newLen + 1;
    const bestPos: number[] = new Array(oldLen + newLen + 3).fill(-1);
    const trails: Trail[] = new Array(oldLen + newLen + 3);
    bestPos[offset] = seedCount;
    trails[offset] = seedTrail;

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
    // slot before the start of bestPos when the new text is empty.
    if (seedCount >= oldLen) {
      maxDiagonalToConsider = -1;
    }
    if (seedCount >= newLen) {
      minDiagonalToConsider = 1;
    }

    // The main loop's running time grows with the square of the edit length. Once it has spent about
    // as long as we estimate longestCommonSubsequence would need for the whole job, switch over to
    // that. This way we don't waste much time on whichever of the two is slower for these inputs.
    let switchEditLength = Infinity;
    let lcsSearch: ReturnType<typeof longestCommonSubsequence> | undefined;

    function execLcsSearch() {
      lcsSearch ??= longestCommonSubsequence(plan!.oldIds, plan!.newIds, plan!.idCount);
      const result = lcsSearch.next();
      if (!result.done) {
        return;
      }
      // Now that we know the edit length, jump straight to it. If it's over the limit, our caller
      // will give up, just as if we had got there one step at a time.
      editLength = oldLen + newLen;
      for (let run = result.value; run; run = run.previous) {
        editLength -= 2 * run.count;
      }
      // (Written like this to agree with our caller even if maxEditLength is NaN.)
      if (!(editLength > maxEditLength)) {
        return finish(result.value) || true;
      }
    }

    // Main worker method. checks all permutations of a given edit length for acceptance.
    const execEditLength = () => {
      if (plan && editLength === MIN_SWITCH_EDIT_LENGTH) {
        switchEditLength = this.getSwitchEditLength(plan);
      }
      if (editLength >= switchEditLength) {
        return execLcsSearch();
      }

      const {oldIds, newIds} = plan ?? {oldIds: [], newIds: []};

      // k here represents the number of a diagonal in the edit graph
      // (The variable name k is chosen to match the Myers diff paper)
      for (
        let k = Math.max(minDiagonalToConsider, -editLength);
        k <= Math.min(maxDiagonalToConsider, editLength);
        k += 2
      ) {
        const i = offset + k,
              removePos = bestPos[i - 1],
              addPos = bestPos[i + 1];
        // No one else is going to attempt to use this path, clear it
        bestPos[i - 1] = -1;

        const canAdd = addPos >= 0 && addPos - k <= newLen;
        const canRemove = removePos >= 0 && removePos < oldLen;
        if (!canAdd && !canRemove) {
          // If this path is a terminal then prune
          bestPos[i] = -1;
          continue;
        }

        // Select the diagonal that we want to branch from. We select the prior
        // path whose position in the old string is the farthest from the origin
        // and does not pass the bounds of the diff graph
        const added = !canRemove || (canAdd && removePos < addPos);
        let oldPos = added ? addPos : removePos + 1;
        let trail = trails[added ? i + 1 : i - 1];
        if (!plan) {
          trail = this.addToPath(trail as DraftChangeObject | undefined, added, !added, 1, options);
        }

        const commonStart = oldPos;
        if (plan) {
          while (oldPos < oldLen && oldPos - k < newLen && oldIds[oldPos] === newIds[oldPos - k]) {
            oldPos++;
          }
        } else {
          while (oldPos < oldLen && oldPos - k < newLen && equalsAt(oldPos, oldPos - k)) {
            oldPos++;
          }
        }
        if (oldPos > commonStart) {
          trail = addMatches(trail, oldPos, oldPos - k, oldPos - commonStart);
        }

        if (oldPos >= oldLen && oldPos - k >= newLen) {
          // If we have hit the end of both strings, then we are done
          return finish(trail) || true;
        }

        bestPos[i] = oldPos;
        trails[i] = trail;
        if (oldPos >= oldLen) {
          maxDiagonalToConsider = Math.min(maxDiagonalToConsider, k - 1);
        }
        if (oldPos - k >= newLen) {
          minDiagonalToConsider = Math.max(minDiagonalToConsider, k + 1);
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

  /** Returns `last` with `count` more tokens of the given kind added at the end. */
  private addToPath(
    last: DraftChangeObject | undefined,
    added: boolean,
    removed: boolean,
    count: number,
    options: AllDiffOptions
  ): DraftChangeObject {
    if (options.oneChangePerToken) {
      for (; count > 1; count--) {
        last = {count: 1, added, removed, previousComponent: last};
      }
    } else if (last && last.added === added && last.removed === removed) {
      return {count: last.count + count, added, removed, previousComponent: last.previousComponent};
    }
    return {count, added, removed, previousComponent: last};
  }

  /**
   * Turns a back-to-front chain of components into an array in output order, detaching the links as
   * we go, so the components end up as plain objects.
   */
  private unchain(lastComponent: DraftChangeObject | undefined): DraftChangeObject[] {
    const components: DraftChangeObject[] = [];
    for (let component = lastComponent; component;) {
      const previous = component.previousComponent;
      delete component.previousComponent;
      components.push(component);
      component = previous;
    }
    return components.reverse();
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
   * Builds a DiscardPlan by first cutting the maximal common prefix, then numbering the distinct
   * (normalized) token values in the rump and dropping every token whose value does not occur on
   * the other side, unless a custom comparator was passed or equals was
   * overridden. NaN is a special case that is dropped.
   *
   * (Note that our default equals() method just uses `===`, which is ALMOST an equivalence
   * relation except when one operand is NaN, in which case it always returns false, and is also
   * identical to the notion of equality used by `Map`s for all values except NaN. Thus under our
   * default notion of token equality, NaN tokens are never equal to anything, including other NaN
   * tokens, so ALWAYS represent insertions or deletions. Really this is a fairly silly special
   * case that is unlikely to come up, but we handle it just in case somebody calls diffArrays with
   * an array with NaN in it.)
   *
   * Returns undefined - and leaves the caller running the plain, unoptimised algorithm - if a
   * custom `comparator` was passed or `equals` is overridden by a subclass, since then we can't
   * use a Map to determine which items are equal and which are unique to one side (as the map's
   * notion of equality may differ from the comparator's).
   */
  private buildDiscardPlan(
    oldNormalized: TokenT[],
    newNormalized: TokenT[],
    options: AllDiffOptions
  ): DiscardPlan | undefined {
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

    // Number the distinct values in the old rump, and look up the values in the new rump, noting
    // which of them occur there.
    const ids = new Map<TokenT, number>();
    const oldIds: number[] = [];
    for (let i = prefixLen; i < oldNormalized.length; i++) {
      const token = oldNormalized[i];
      let id = ids.get(token);
      if (id === undefined) {
        id = ids.size;
        ids.set(token, id);
      }
      oldIds.push(id);
    }
    const occursInNew: boolean[] = new Array(ids.size).fill(false);
    const newIds: number[] = [];
    for (let i = prefixLen; i < newNormalized.length; i++) {
      const token = newNormalized[i];
      const id = ids.get(token);
      // Map equality agrees with === except for NaN, which never matches and must be dropped even
      // if it occurs on both sides.
      if (id === undefined || Number.isNaN(token)) {
        newIds.push(-1);
      } else {
        newIds.push(id);
        occursInNew[id] = true;
      }
    }

    // Drop the values that aren't on the other side, remembering where each retained token sat in
    // its input.
    function buildSkeleton(rumpIds: number[]) {
      const skIds: number[] = [];
      const skToOrig: number[] = [];
      for (let i = 0; i < rumpIds.length; i++) {
        if (occursInNew[rumpIds[i]]) {
          skIds.push(rumpIds[i]);
          skToOrig.push(prefixLen + i);
        }
      }
      return {skIds, skToOrig};
    }
    const oldS = buildSkeleton(oldIds);
    const newS = buildSkeleton(newIds);
    return {
      prefixLen,
      oldIds: oldS.skIds,
      newIds: newS.skIds,
      idCount: ids.size,
      oldSkToOrig: oldS.skToOrig,
      newSkToOrig: newS.skToOrig
    };
  }

  /** Returns the edit length at which the main loop should hand over to longestCommonSubsequence. */
  private getSwitchEditLength({oldIds, newIds, idCount}: DiscardPlan): number {
    const newCounts = new Int32Array(idCount);
    for (let i = 0; i < newIds.length; i++) {
      newCounts[newIds[i]]++;
    }
    // For each old token, longestCommonSubsequence visits at most the 32-token words that contain its
    // matches. Everything else it does takes, by measurement, about as long as 40 such visits for
    // each token on either side. This is only an estimate, but it can't affect the result, just how
    // soon we get it.
    const wordCount = Math.ceil(newIds.length / 32);
    let steps = 40 * (oldIds.length + newIds.length);
    for (let i = 0; i < oldIds.length; i++) {
      steps += Math.min(newCounts[oldIds[i]], wordCount);
    }
    // The main loop visits about editLength ** 2 / 2 paths to get to a given edit length. In
    // practice one of those takes about as long as 8 steps, most of which turn out to be avoidable.
    const switchEditLength = Math.ceil(Math.sqrt(2 * steps / 8));

    // If a value occurs more often on one side than on the other, the surplus has to be edited away.
    // If that alone takes us to the switch, there's no point in starting the main loop at all.
    for (let i = 0; i < oldIds.length; i++) {
      newCounts[oldIds[i]]--;
    }
    const minEditLength = newCounts.reduce((sum, count) => sum + Math.abs(count), 0);
    return minEditLength >= switchEditLength ? 0 : switchEditLength;
  }

  /**
   * Reinstates both the common prefix and unique-to-one-side tokens dropped by buildDiscardPlan
   * into the diff of the skeletons, given as its chain of matches. The return value is in output
   * order.
   */
  private expandDiscarded(
    lastRun: MatchRun | undefined,
    plan: DiscardPlan,
    oldTokenCount: number,
    newTokenCount: number,
    options: AllDiffOptions
  ): DraftChangeObject[] {
    const {prefixLen, oldSkToOrig, newSkToOrig} = plan;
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

    // Each "gap" between matches (i.e. conserved/equal/unchanged tokens) begins just after the
    // previous match on each side.
    let oldGapStart = prefixLen, newGapStart = prefixLen;

    const runs: MatchRun[] = [];
    for (let run = lastRun; run; run = run.previous) {
      runs.push(run);
    }
    for (const run of runs.reverse()) {
      let equalCount = 0;
      for (let i = run.count; i > 0; i--) {
        const oldGapEnd = oldSkToOrig[run.oldEnd - i];
        const newGapEnd = newSkToOrig[run.newEnd - i];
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
    emit(oldTokenCount - oldGapStart, false, true);
    emit(newTokenCount - newGapStart, true, false);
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
