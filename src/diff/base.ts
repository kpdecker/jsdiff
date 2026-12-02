import type {ChangeObject, AllDiffOptions, AbortableDiffOptions, DiffCallbackNonabortable, CallbackOptionAbortable, CallbackOptionNonabortable, DiffCallbackAbortable, TimeoutOption, MaxEditLengthOption} from '../types.js';
import {enqueueTask} from '../util/yield.js';

/**
 * Like a ChangeObject, but with no value and an extra `previousComponent` property.
 * While the diff algorithm runs, components are chained back-to-front via `.previousComponent`
 * (each path through the edit graph owns the tail of such a chain); once a path reaches the end,
 * `done` walks the chain into an array in output order, dropping the links; buildValues then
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

interface Path {
  oldPos: number;
  lastComponent: DraftChangeObject | undefined
}

/**
 * Bookkeeping for the "cut the common prefix + discard tokens unique to one side" optimisation
 * (see buildDiscardPlan). The maximal common prefix is cut off first; what remains of each input
 * is its rump. The occurrence scan only ever looks at the rump, and tokens that occur (after
 * normalization) on only one side of the rump can never be matched, so they are dropped and the
 * main Myers algorithm loop runs on the remaining skeleton only. This records the cut and the
 * skeleton plus everything needed to reinstate the dropped tokens afterwards. All token values in
 * here are strings - see the string-only guard in buildDiscardPlan.
 */
interface DiscardPlan {
  /** Length of the maximal common prefix (in normalized terms), cut before diffing and
   * reinstated at the front of the output afterwards. The common suffix is deliberately not
   * cut - see the comment at the cut in buildDiscardPlan. */
  prefixLen: number;
  discard: {
    /** Normalized forms of the skeleton tokens; the main loop compares these. */
    oldSkNorm: string[];
    newSkNorm: string[];
    /** For each skeleton token, its index in the (normalized) input it came from. Strictly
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
    const done = (lastComponent: DraftChangeObject | undefined) => {
      // The main Myers algorithm loop (implemented below via repeated calls to execEditLength)
      // produces components for the skeleton of the rump only (the rump being each input minus
      // its cut common prefix, and the skeleton the rump minus its dropped tokens), as a
      // back-to-front linked list. Walk it into an array in output order (detaching the links as
      // we go, so the components end up as plain objects), then reinstate the dropped tokens and
      // the cut prefix at the array level, before buildValues (which slices the *original* token
      // arrays by component count). Here and below, "the main loop" refers to that loop.
      let components: DraftChangeObject[] = [];
      for (let component = lastComponent; component;) {
        const previous = component.previousComponent;
        delete component.previousComponent;
        components.push(component);
        component = previous;
      }
      components.reverse();

      if (plan) {
        components = this.expandDiscarded(components, plan, options);
      }

      // Reinstate the cut prefix in front of the output. When the first component is an equal
      // run, the prefix merges into it, because the unoptimised algorithm's very first
      // extractCommon call consumes the prefix together with any matched tokens immediately
      // following it as one maximal equal run. (With oneChangePerToken every token is its own
      // component, so there is nothing to merge.)
      if (prefixLen > 0) {
        const first = components[0];
        if (first && !options.oneChangePerToken && !first.added && !first.removed) {
          first.count += prefixLen;
        } else {
          // No spread call: the prefix can be arbitrarily long, past the engine's spread-call
          // argument limit.
          const prefixComponents = options.oneChangePerToken
            ? Array.from({length: prefixLen}, () => ({added: false, removed: false, count: 1}))
            : [{added: false, removed: false, count: prefixLen}];
          components = prefixComponents.concat(components);
        }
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
    // The default limit is the total token count of the *full* inputs (not of the skeleton the
    // main loop ends up running on, whose length is only known later) - it must stay loose
    // enough that no diff can hit it.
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

    // The main loop runs on the skeleton, or on the full normalized arrays when the guards rule
    // the optimisation out and no plan was built; all lengths from here on are main-loop
    // lengths. The skeleton's normalized tokens are recorded as strings in the plan (see the
    // string-only guard in buildDiscardPlan), but the main loop consumes them as TokenT like any
    // other normalized array.
    const prefixLen = plan ? plan.prefixLen : 0;
    const oldNormalized = plan
      ? (plan.discard.oldSkNorm as unknown as TokenT[])
      : oldNormalizedAll;
    const newNormalized = plan
      ? (plan.discard.newSkNorm as unknown as TokenT[])
      : newNormalizedAll;
    const newLen = newNormalized.length, oldLen = oldNormalized.length;

    // The dropped tokens cost one edit each regardless of what the main loop finds, so lowering
    // maxEditLength by their count keeps the abort meaning "the full edit distance exceeds the
    // limit" - and if they alone exceed it, no edit script within the limit exists and the diff
    // aborts right here. If no tokens were dropped, leave the seed path to handle identical inputs
    // even when maxEditLength is negative, as the unoptimised algorithm historically did.
    if (plan) {
      const discardedCount = plan.discard.discardedOld + plan.discard.discardedNew;
      maxEditLength -= discardedCount;
      if (discardedCount > 0 && maxEditLength < 0) {
        if (callback) {
          enqueueTask(function() { (callback as DiffCallbackAbortable<ValueT>)(undefined); });
        }
        return undefined;
      }
    }

    // Seed editLength = 0, i.e. the content starts with the same values
    const initialPath: Path = { oldPos: -1, lastComponent: undefined };
    let newPos = this.extractCommon(initialPath, newNormalized, oldNormalized, 0, options);
    if (initialPath.oldPos + 1 >= oldLen && newPos + 1 >= newLen) {
      // The main loop's inputs are unchanged; the full inputs differ only by dropped tokens.
      return done(initialPath.lastComponent);
    }

    // bestPath[offset + k] holds the furthest-reaching path on diagonal k = oldPos - newPos.
    // Positions range over -1 <= oldPos < oldLen and -1 <= newPos < newLen, so the edit graph has
    // the oldLen + newLen + 1 diagonals -newLen..oldLen, and the loop below never leaves them: a
    // path that reaches an edge of the graph stops the exploration beyond it (see
    // minDiagonalToConsider and maxDiagonalToConsider). The loop also reads k - 1 and k + 1, hence
    // one spare slot on each side. Diagonals go negative, and JavaScript engines store negative
    // array indices as ordinary named properties rather than as array elements, which would make
    // every lookup in the loop a slow dictionary access; the offset keeps every index within
    // [0, oldLen + newLen + 2].
    const offset = newLen + 1;
    const bestPath: Path[] = new Array(oldLen + newLen + 3);
    bestPath[offset] = initialPath;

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
    if (initialPath.oldPos + 1 >= oldLen) {
      maxDiagonalToConsider = -1;
    }
    if (newPos + 1 >= newLen) {
      minDiagonalToConsider = 1;
    }

    // Main worker method. checks all permutations of a given edit length for acceptance.
    const execEditLength = () => {
      // k here represents the number of a diagonal in the edit graph
      // (The variable name k is chosen to match the Myers diff paper)
      for (
        let k = Math.max(minDiagonalToConsider, -editLength);
        k <= Math.min(maxDiagonalToConsider, editLength);
        k += 2
      ) {
        let basePath;
        const removePath = bestPath[offset + k - 1],
              addPath = bestPath[offset + k + 1];
        if (removePath) {
          // No one else is going to attempt to use this value, clear it
          // @ts-expect-error - perf optimisation. This type-violating value will never be read.
          bestPath[offset + k - 1] = undefined;
        }

        const canAdd = addPath && addPath.oldPos - k < newLen;
        const canRemove = removePath && removePath.oldPos + 1 < oldLen;
        if (!canAdd && !canRemove) {
          // If this path is a terminal then prune
          // @ts-expect-error - perf optimisation. This type-violating value will never be read.
          bestPath[offset + k] = undefined;
          continue;
        }

        // Select the diagonal that we want to branch from. We select the prior
        // path whose position in the old string is the farthest from the origin
        // and does not pass the bounds of the diff graph
        if (!canRemove || (canAdd && removePath.oldPos < addPath.oldPos)) {
          basePath = this.addToPath(addPath, true, false, 0, options);
        } else {
          basePath = this.addToPath(removePath, false, true, 1, options);
        }

        newPos = this.extractCommon(basePath, newNormalized, oldNormalized, k, options);

        if (basePath.oldPos + 1 >= oldLen && newPos + 1 >= newLen) {
          // If we have hit the end of both strings, then we are done
          return done(basePath.lastComponent) || true;
        } else {
          bestPath[offset + k] = basePath;
          if (basePath.oldPos + 1 >= oldLen) {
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

  private addToPath(
    path: Path,
    added: boolean,
    removed: boolean,
    oldPosInc: number,
    options: AllDiffOptions
  ): Path {
    const last = path.lastComponent;
    if (last && !options.oneChangePerToken && last.added === added && last.removed === removed) {
      return {
        oldPos: path.oldPos + oldPosInc,
        lastComponent: {count: last.count + 1, added: added, removed: removed, previousComponent: last.previousComponent }
      };
    } else {
      return {
        oldPos: path.oldPos + oldPosInc,
        lastComponent: {count: 1, added: added, removed: removed, previousComponent: last }
      };
    }
  }

  private extractCommon(
    basePath: Path,
    newTokens: TokenT[],
    oldTokens: TokenT[],
    k: number,
    options: AllDiffOptions
  ): number {
    const newLen = newTokens.length,
          oldLen = oldTokens.length;
    let oldPos = basePath.oldPos,
        newPos = oldPos - k,
        commonCount = 0;

    while (newPos + 1 < newLen && oldPos + 1 < oldLen && this.equals(oldTokens[oldPos + 1], newTokens[newPos + 1], options)) {
      newPos++;
      oldPos++;
      commonCount++;
      if (options.oneChangePerToken) {
        basePath.lastComponent = {count: 1, previousComponent: basePath.lastComponent, added: false, removed: false};
      }
    }

    if (commonCount && !options.oneChangePerToken) {
      basePath.lastComponent = {count: commonCount, previousComponent: basePath.lastComponent, added: false, removed: false};
    }

    basePath.oldPos = oldPos;
    return newPos;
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
   * does not occur on the other side. Returns undefined - and leaves the caller running the
   * plain, unoptimised algorithm - whenever the optimisation cannot safely be applied:
   *
   * - a custom `comparator` was passed, or `equals` is overridden by a subclass: either way the
   *   loop may consider two tokens equal that have different normalized values, which the
   *   value-based scan would then wrongly drop;
   * - any normalized token is not a string: a Set would treat NaN as occurring on both sides,
   *   unlike the `===` that `equals` uses.
   */
  private buildDiscardPlan(
    oldTokens: TokenT[],
    newTokens: TokenT[],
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
    for (let i = 0; i < oldNormalized.length; i++) {
      if (typeof oldNormalized[i] !== 'string') {
        return undefined;
      }
    }
    for (let i = 0; i < newNormalized.length; i++) {
      if (typeof newNormalized[i] !== 'string') {
        return undefined;
      }
    }
    const oldNorm = oldNormalized as string[];
    const newNorm = newNormalized as string[];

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
    const minLen = Math.min(oldNorm.length, newNorm.length);
    let prefixLen = 0;
    while (prefixLen < minLen && oldNorm[prefixLen] === newNorm[prefixLen]) {
      prefixLen++;
    }

    // The values occurring anywhere in each side's rump; a rump token whose value is absent from
    // the other side's set is dropped.
    const oldValues = new Set<string>();
    for (let i = prefixLen; i < oldNorm.length; i++) {
      oldValues.add(oldNorm[i]);
    }
    const newValues = new Set<string>();
    for (let i = prefixLen; i < newNorm.length; i++) {
      newValues.add(newNorm[i]);
    }

    // The skeleton keeps each rump token whose value occurs on the other side, and remembers
    // where it sat in its input.
    function buildSkeleton(norm: string[], otherValues: Set<string>) {
      const skNorm: string[] = [];
      const skToOrig: number[] = [];
      for (let i = prefixLen; i < norm.length; i++) {
        if (otherValues.has(norm[i])) {
          skNorm.push(norm[i]);
          skToOrig.push(i);
        }
      }
      return {skNorm, skToOrig};
    }
    const oldS = buildSkeleton(oldNorm, newValues);
    const newS = buildSkeleton(newNorm, oldValues);
    return {
      prefixLen,
      discard: {
        oldSkNorm: oldS.skNorm,
        newSkNorm: newS.skNorm,
        oldSkToOrig: oldS.skToOrig,
        newSkToOrig: newS.skToOrig,
        discardedOld: oldNorm.length - prefixLen - oldS.skNorm.length,
        discardedNew: newNorm.length - prefixLen - newS.skNorm.length
      }
    };
  }

  /**
   * Reinstates the tokens dropped by buildDiscardPlan into the main loop's finished skeleton
   * components, transforming them into the components the unoptimised algorithm produces for the
   * full (prefix-cut) inputs. Both `components` and the return value are in output order.
   *
   * Components come in two kinds: equal components, and runs of edits (removals/insertions)
   * between them. Two facts make the reinstatement simple:
   *
   * - Within one run of edits, the unoptimised algorithm always emits all removals before all
   *   insertions, merged into at most one removal and one insertion component (addToPath merges
   *   consecutive edits of the same kind, and the main loop's tie-breaking never places an
   *   insertion before a removal within a run - the output contract the diff functions have had
   *   since #439). A run is therefore fully described by two counts: how many old and how many
   *   new tokens it consumes.
   * - Every run of edits corresponds to one contiguous slice of the old token array and one of
   *   the new token array (the equal components and the runs partition both arrays in order), so
   *   buildValues can reconstruct the values from the counts alone.
   *
   * The skeleton's own edit runs (and the dropped tokens that belong to them, plus dropped tokens
   * wedged *inside* a skeleton equal component's span, which split it) therefore just accumulate
   * into the counts of the run they fall in.
   */
  private expandDiscarded(
    components: DraftChangeObject[],
    plan: DiscardPlan,
    options: AllDiffOptions
  ): DraftChangeObject[] {
    const {prefixLen, discard} = plan;
    // Index one past the last token of each side's rump, i.e. of its input.
    const endOld = prefixLen + discard.discardedOld + discard.oldSkNorm.length;
    const endNew = prefixLen + discard.discardedNew + discard.newSkNorm.length;
    const out: DraftChangeObject[] = [];
    const oneChangePerToken = !!options.oneChangePerToken;
    function pushEqual(count: number) {
      if (oneChangePerToken) {
        for (let i = 0; i < count; i++) {
          out.push({added: false, removed: false, count: 1});
        }
      } else {
        out.push({added: false, removed: false, count});
      }
    }
    // Counts of old/new tokens consumed by the gap (run of edits) since the last equal
    // component.
    let gapRemoved = 0;
    let gapAdded = 0;
    function flushGap() {
      if (oneChangePerToken) {
        for (let i = 0; i < gapRemoved; i++) {
          out.push({added: false, removed: true, count: 1});
        }
        for (let i = 0; i < gapAdded; i++) {
          out.push({added: true, removed: false, count: 1});
        }
      } else {
        if (gapRemoved) {
          out.push({added: false, removed: true, count: gapRemoved});
        }
        if (gapAdded) {
          out.push({added: true, removed: false, count: gapAdded});
        }
      }
      gapRemoved = 0;
      gapAdded = 0;
    }

    let skOld = 0, skNew = 0; // Next skeleton index unconsumed on each side.
    let oldPtr = prefixLen, newPtr = prefixLen; // Next input index not yet consumed.
    for (const component of components) {
      if (component.added) {
        // The whole slice of the new array this run of insertions covers - leading dropped tokens,
        // the inserted skeleton tokens, and dropped tokens wedged between them - is one insertion
        // run in the output (the unoptimised algorithm, too, deletes/inserts whole slices).
        const last = discard.newSkToOrig[skNew + component.count - 1];
        gapAdded += last + 1 - newPtr;
        newPtr = last + 1;
        skNew += component.count;
      } else if (component.removed) {
        const last = discard.oldSkToOrig[skOld + component.count - 1];
        gapRemoved += last + 1 - oldPtr;
        oldPtr = last + 1;
        skOld += component.count;
      } else {
        // Equal component. Dropped tokens before it belong to the run that is now over; dropped
        // tokens wedged between its own skeleton tokens split it, each split ending a run.
        const enterOld = discard.oldSkToOrig[skOld];
        if (enterOld > oldPtr) {
          gapRemoved += enterOld - oldPtr;
        }
        const enterNew = discard.newSkToOrig[skNew];
        if (enterNew > newPtr) {
          gapAdded += enterNew - newPtr;
        }
        flushGap();
        // Walk the component's tokens (offset j from its start on each side), splitting at every
        // point where either side's input indices are not contiguous - i.e. where dropped tokens
        // are wedged between two matched tokens.
        let segmentStart = 0;
        for (let j = 1; j <= component.count; j++) {
          const atEnd = j === component.count;
          const oldGap = !atEnd
            && discard.oldSkToOrig[skOld + j] > discard.oldSkToOrig[skOld + j - 1] + 1;
          const newGap = !atEnd
            && discard.newSkToOrig[skNew + j] > discard.newSkToOrig[skNew + j - 1] + 1;
          if (atEnd || oldGap || newGap) {
            pushEqual(j - segmentStart);
            if (!atEnd) {
              if (oldGap) {
                gapRemoved += discard.oldSkToOrig[skOld + j]
                  - discard.oldSkToOrig[skOld + j - 1] - 1;
              }
              if (newGap) {
                gapAdded += discard.newSkToOrig[skNew + j]
                  - discard.newSkToOrig[skNew + j - 1] - 1;
              }
              flushGap();
              segmentStart = j;
            }
          }
        }
        oldPtr = discard.oldSkToOrig[skOld + component.count - 1] + 1;
        newPtr = discard.newSkToOrig[skNew + component.count - 1] + 1;
        skOld += component.count;
        skNew += component.count;
      }
    }
    // Trailing dropped tokens form the final run.
    gapRemoved += endOld - oldPtr;
    gapAdded += endNew - newPtr;
    flushGap();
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
