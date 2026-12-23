import {longestCommonPrefix, longestCommonSuffix, replacePrefix, replaceSuffix, removePrefix, removeSuffix, maximumOverlap, leadingWs, trailingWs, segment} from '../../libesm/util/string.js';
import {expect} from 'chai';

describe('#longestCommonPrefix', function() {
  it('finds the longest common prefix', function() {
    expect(longestCommonPrefix('food', 'foolish')).to.equal('foo');
    expect(longestCommonPrefix('foolish', 'food')).to.equal('foo');
    expect(longestCommonPrefix('foolish', 'foo')).to.equal('foo');
    expect(longestCommonPrefix('foo', 'foolish')).to.equal('foo');
    expect(longestCommonPrefix('foo', '')).to.equal('');
    expect(longestCommonPrefix('', 'foo')).to.equal('');
    expect(longestCommonPrefix('', '')).to.equal('');
    expect(longestCommonPrefix('foo', 'bar')).to.equal('');
  });
});

describe('#longestCommonSuffix', function() {
  it('finds the longest common suffix', function() {
    expect(longestCommonSuffix('bumpy', 'grumpy')).to.equal('umpy');
    expect(longestCommonSuffix('grumpy', 'bumpy')).to.equal('umpy');
    expect(longestCommonSuffix('grumpy', 'umpy')).to.equal('umpy');
    expect(longestCommonSuffix('umpy', 'grumpy')).to.equal('umpy');
    expect(longestCommonSuffix('foo', '')).to.equal('');
    expect(longestCommonSuffix('', 'foo')).to.equal('');
    expect(longestCommonSuffix('', '')).to.equal('');
    expect(longestCommonSuffix('foo', 'bar')).to.equal('');
  });
});

describe('#replacePrefix', function() {
  it('replaces a prefix on a string with a different prefix', function() {
    expect((replacePrefix('food', 'foo', 'gla'))).to.equal('glad');
    expect((replacePrefix('food', '', 'good '))).to.equal('good food');
  });

  it("throws if the prefix to remove isn't present", function() {
    // eslint-disable-next-line dot-notation
    expect(() => replacePrefix('food', 'drin', 'goo')).to.throw();
  });
});

describe('#replaceSuffix', function() {
  it('replaces a suffix on a string with a different suffix', function() {
    expect((replaceSuffix('bangle', 'gle', 'jo'))).to.equal('banjo');
    expect((replaceSuffix('bun', '', 'gle'))).to.equal('bungle');
  });

  it("throws if the suffix to remove isn't present", function() {
    // eslint-disable-next-line dot-notation
    expect(() => replaceSuffix('food', 'ool', 'ondle')).to.throw();
  });
});

describe('#removePrefix', function() {
  it('removes a prefix', function() {
    expect(removePrefix('inconceivable', 'in')).to.equal('conceivable');
    expect(removePrefix('inconceivable', '')).to.equal('inconceivable');
    expect(removePrefix('inconceivable', 'inconceivable')).to.equal('');
  });

  it("throws if the prefix to remove isn't present", function() {
    // eslint-disable-next-line dot-notation
    expect(() => removePrefix('food', 'dr')).to.throw();
  });
});

describe('#removeSuffix', function() {
  it('removes a suffix', function() {
    expect(removeSuffix('counterfactual', 'factual')).to.equal('counter');
    expect(removeSuffix('counterfactual', '')).to.equal('counterfactual');
    expect(removeSuffix('counterfactual', 'counterfactual')).to.equal('');
  });

  it("throws if the suffix to remove isn't present", function() {
    // eslint-disable-next-line dot-notation
    expect(() => removeSuffix('food', 'dr')).to.throw();
  });
});

describe('#maximumOverlap', function() {
  it('finds the maximum overlap between the end of one string and the start of the other', function() {
    expect(maximumOverlap('qwertyuiop', 'uiopasdfgh')).to.equal('uiop');
    expect(maximumOverlap('qwertyuiop', 'qwertyuiop')).to.equal('qwertyuiop');
    expect(maximumOverlap('qwertyuiop', 'asdfghjkl')).to.equal('');
    expect(maximumOverlap('qwertyuiop', '')).to.equal('');
    expect(maximumOverlap('uiopasdfgh', 'qwertyuiop')).to.equal('');
    expect(maximumOverlap('x   ', '  x')).to.equal('  ');
    expect(maximumOverlap('', '')).to.equal('');
  });
});

describe('#segment', function() {
  const segmenter = new Intl.Segmenter('en', { granularity: 'word' });

  it('preserves a word containing a BOM between whitespace segments', () => {
    expect(segment('a b\ufeff \u0300İ', segmenter)).to.deep.equal(['a', ' ', 'b\ufeff', ' \u0300', 'İ']);
  });

  it('merges adjacent whitespace including a standalone BOM and marks attached to spaces', () => {
    const spaces = '\ufeff\t\r\n\u00a0\u0300\u0301\u3000';
    expect(segment(spaces + 'a', segmenter)).to.deep.equal([spaces, 'a']);
    expect(leadingWs(spaces + 'a', segmenter)).to.equal(spaces);
    expect(trailingWs('a ' + spaces, segmenter)).to.equal(' ' + spaces);
  });

  it('keeps modifiers attached to a space even when they are not Unicode marks', () => {
    const japanese = new Intl.Segmenter('ja', { granularity: 'word' });
    for (const modifier of ['\uff9e', '\uff9f', '\u{1f3fb}']) {
      const space = ' ' + modifier;
      expect(leadingWs(space + 'b', japanese)).to.equal(space);
      expect(segment('a' + space + ' b', japanese)).to.deep.equal(['a', space + ' ', 'b']);
    }
  });

  it('does not strip a whole word or punctuation just because it contains whitespace', () => {
    for (const part of ['b\ufeff', '!\ufeff', '\u202fabc', '1\u202f234']) {
      expect(leadingWs(part, segmenter)).to.equal('');
      expect(trailingWs(part, segmenter)).to.equal('');
    }
  });
});

describe('leadingWs & trailingWs', function() {
  it('returns leading/trailing whitespace (with diacritics on whitespace considered part of the whitespace iff we are in segmenter mode)', () => {
    const segmenter = new Intl.Segmenter('en', { granularity: 'word' });
    const text = '\t\u0300  foo bar\n baz qux\t \u0300 ';
    expect(leadingWs(text)).to.equal('\t');
    expect(leadingWs(text, segmenter)).to.equal('\t\u0300  ');
    expect(trailingWs(text)).to.equal(' ');
    expect(trailingWs(text, segmenter)).to.equal('\t \u0300 ');
  });
});
