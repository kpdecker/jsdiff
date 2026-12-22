import {expectType, expectError} from 'tsd';
import Diff, {ChangeObject} from '../libesm/index.js';

// Comparing arrays of different element types with a custom comparator, as
// reported in https://github.com/kpdecker/jsdiff/issues/741
const result = Diff.diffArrays([1, 2, 3], ['1', '2'], {
  comparator: (oldValue, newValue) => oldValue.toString() === newValue
});

expectError(Diff.diffArrays([1, 2, 3], ['1', '2']));
expectError(Diff.diffArrays([1, 2, 3], ['1', '2'], {}));
expectError(Diff.diffArrays([1, 2, 3], ['1', '2'], {oneChangePerToken: true}));
expectError(Diff.diffArrays([1, 2, 3], ['1', '2'], {comparator: undefined}));
expectError(Diff.diffArrays([1, 2, 3], ['1', '2'], {timeout: 100}));
expectError(Diff.diffArrays([1, 2, 3], ['1', '2'], {callback: () => {}}));
expectError(Diff.diffArrays([1, 2, 3], ['1', '2'], () => {}));

expectType<ChangeObject<(number | string)[]>[]>(result);

// Same-type comparisons keep inferring the element type.
const sameType = Diff.diffArrays([1, 2, 3], [1, 2], {
  comparator: (oldValue, newValue) => oldValue === newValue
});

expectType<ChangeObject<number[]>[]>(sameType);

// The abortable and callback forms also accept mixed types with a comparator.
expectType<ChangeObject<(number | string)[]>[] | undefined>(Diff.diffArrays([1, 2, 3], ['1', '2'], {
  comparator: (oldValue, newValue) => oldValue.toString() === newValue,
  timeout: 100
}));
expectType<undefined>(Diff.diffArrays([1, 2, 3], ['1', '2'], {
  comparator: (oldValue, newValue) => oldValue.toString() === newValue,
  callback: (changes) => {
    expectType<ChangeObject<(number | string)[]>[]>(changes);
  }
}));
expectType<undefined>(Diff.diffArrays([1, 2, 3], ['1', '2'], {
  comparator: (oldValue, newValue) => oldValue.toString() === newValue,
  timeout: 100,
  callback: (changes) => {
    expectType<ChangeObject<(number | string)[]>[] | undefined>(changes);
  }
}));
