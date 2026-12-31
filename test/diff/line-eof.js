import {expect} from 'chai';
import {diffLines} from '../../libesm/diff/line.js';

describe('diffLines ignoreNewlineAtEof with CRLF', function() {
  it('ignores a missing final CRLF', function() {
    expect(diffLines('a\r\nb\r\n', 'a\r\nb', {ignoreNewlineAtEof: true})).to.eql([
      {count: 2, added: false, removed: false, value: 'a\r\nb'}
    ]);
  });

  it('ignores an added final CRLF while preserving the new text', function() {
    expect(diffLines('a\r\nb', 'a\r\nb\r\n', {ignoreNewlineAtEof: true})).to.eql([
      {count: 2, added: false, removed: false, value: 'a\r\nb\r\n'}
    ]);
  });

  it('matches an unterminated final line against an earlier CRLF line', function() {
    expect(diffLines('a\r\nb\r\nc', 'a\r\nb', {ignoreNewlineAtEof: true})).to.eql([
      {count: 2, added: false, removed: false, value: 'a\r\nb'},
      {count: 1, added: false, removed: true, value: 'c'}
    ]);
  });

  it('preserves a literal CR before the final CRLF', function() {
    expect(diffLines('a\r\r\n', 'a\r', {ignoreNewlineAtEof: true})).to.eql([
      {count: 1, added: false, removed: false, value: 'a\r'}
    ]);
  });

  it('does not confuse a literal final CR with a CRLF terminator', function() {
    expect(diffLines('a\r', 'a\r\n', {ignoreNewlineAtEof: true})).to.eql([
      {count: 1, added: false, removed: true, value: 'a\r'},
      {count: 1, added: true, removed: false, value: 'a\r\n'}
    ]);
  });

  it('continues to report a missing final CRLF by default', function() {
    expect(diffLines('a\r\n', 'a')).to.eql([
      {count: 1, added: false, removed: true, value: 'a\r\n'},
      {count: 1, added: true, removed: false, value: 'a'}
    ]);
  });

  it('normalizes both LF and CRLF terminators when ignoring newlines', function() {
    expect(diffLines('a\n', 'a\r\n', {ignoreNewlineAtEof: true})).to.eql([
      {count: 1, added: false, removed: false, value: 'a\r\n'}
    ]);
  });

  it('compares internal LF and CRLF endings equally only when requested', function() {
    const oldText = 'a\r\nb';
    const newText = 'a\nb';
    expect(diffLines(oldText, newText, {ignoreNewlineAtEof: true})).to.eql([
      {count: 2, added: false, removed: false, value: newText}
    ]);
    expect(diffLines(oldText, newText)).to.eql([
      {count: 1, added: false, removed: true, value: 'a\r\n'},
      {count: 1, added: true, removed: false, value: 'a\n'},
      {count: 1, added: false, removed: false, value: 'b'}
    ]);
  });

  it('leaves separate newline tokens significant', function() {
    expect(diffLines('a', 'a\r\n', {ignoreNewlineAtEof: true, newlineIsToken: true})).to.eql([
      {count: 1, added: false, removed: false, value: 'a'},
      {count: 1, added: true, removed: false, value: '\r\n'}
    ]);
  });
});
