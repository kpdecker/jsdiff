import distanceIterator from '../../libesm/util/distance-iterator.js';
import {expect} from 'chai';

describe('distanceIterator', function() {
  it('visits only the bounded range in distance order, including the start', function() {
    expect(Array.from(distanceIterator(7, 5, 15))).to.eql([7, 8, 6, 9, 5, 10, 11, 12, 13, 14, 15]);
  });

  it('starts at the boundary even when the old position exceeds safe integer precision', function() {
    for (const start of [1e20, Number.MAX_VALUE]) {
      const forward = distanceIterator(-start, 0, 3);
      const backward = distanceIterator(start, 0, 3);
      expect(Array.from(forward)).to.eql([0, 1, 2, 3]);
      expect(Array.from(backward)).to.eql([3, 2, 1, 0]);
    }
  });
});
