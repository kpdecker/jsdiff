import {diffJson, canonicalize} from '../../libesm/diff/json.js';
import {convertChangesToXML} from '../../libesm/convert/xml.js';

import {expect} from 'chai';

describe('diff/json', function() {
  describe('#diffJson', function() {
    it('should serialize arrays with a custom toStringTag as arrays', function() {
      const value = [1, 2];
      value.length = 3;
      Object.defineProperty(value, Symbol.toStringTag, {value: 'List'});
      const serialized = JSON.stringify(value, null, 2);
      expect(diffJson(value, serialized)).to.eql([
        {count: 5, value: serialized, added: false, removed: false}
      ]);
    });

    it('should serialize tagged Array subclasses as arrays', function() {
      class List extends Array {}
      Object.defineProperty(List.prototype, Symbol.toStringTag, {value: 'List'});
      const value = new List(1, 2);
      const serialized = JSON.stringify(value, null, 2);
      expect(diffJson(value, serialized)).to.eql([
        {count: 4, value: serialized, added: false, removed: false}
      ]);
    });

    it('should not serialize objects tagged as Array as arrays', function() {
      const value = {0: 'zero', length: 1, note: 'retained', [Symbol.toStringTag]: 'Array'};
      const serialized = JSON.stringify(value, null, 2);
      expect(diffJson(value, serialized)).to.eql([
        {count: 5, value: serialized, added: false, removed: false}
      ]);
    });

    it('should accept objects', function() {
      expect(diffJson(
        {a: 123, b: 456, c: 789},
        {a: 123, b: 456}
      )).to.eql([
        { count: 3, value: '{\n  "a": 123,\n  "b": 456,\n', removed: false, added: false },
        { count: 1, value: '  "c": 789\n', added: false, removed: true },
        { count: 1, value: '}', removed: false, added: false }
      ]);
    });

    it('should accept objects with different order', function() {
      expect(diffJson(
        {a: 123, b: 456, c: 789},
        {b: 456, a: 123}
      )).to.eql([
        { count: 3, value: '{\n  "a": 123,\n  "b": 456,\n', removed: false, added: false },
        { count: 1, value: '  "c": 789\n', added: false, removed: true },
        { count: 1, value: '}', removed: false, added: false }
      ]);
    });

    it('should accept objects with nested structures', function() {
      expect(diffJson(
        {a: 123, b: 456, c: [1, 2, {foo: 'bar'}, 4]},
        {a: 123, b: 456, c: [1, {foo: 'bar'}, 4]}
      )).to.eql([
        { count: 5, value: '{\n  "a": 123,\n  "b": 456,\n  "c": [\n    1,\n', removed: false, added: false },
        { count: 1, value: '    2,\n', added: false, removed: true },
        { count: 6, value: '    {\n      "foo": "bar"\n    },\n    4\n  ]\n}', removed: false, added: false }
      ]);
    });

    it('should accept dates', function() {
      expect(diffJson(
        {a: new Date(123), b: new Date(456), c: new Date(789)},
        {a: new Date(124), b: new Date(456)}
      )).to.eql([
        { count: 1, value: '{\n', removed: false, added: false },
        { count: 1, value: '  "a": "1970-01-01T00:00:00.123Z",\n', added: false, removed: true },
        { count: 1, value: '  "a": "1970-01-01T00:00:00.124Z",\n', added: true, removed: false },
        { count: 1, value: '  "b": "1970-01-01T00:00:00.456Z",\n', removed: false, added: false },
        { count: 1, value: '  "c": "1970-01-01T00:00:00.789Z"\n', added: false, removed: true },
        { count: 1, value: '}', removed: false, added: false }
      ]);
    });

    it('should accept undefined keys', function() {
      expect(diffJson(
        {a: 123, b: 456, c: null},
        {a: 123, b: 456}
      )).to.eql([
        { count: 3, value: '{\n  "a": 123,\n  "b": 456,\n', removed: false, added: false },
        { count: 1, value: '  "c": null\n', added: false, removed: true },
        { count: 1, value: '}', removed: false, added: false }
      ]);
      expect(diffJson(
        {a: 123, b: 456, c: undefined},
        {a: 123, b: 456}
      )).to.eql([
        { count: 4, value: '{\n  "a": 123,\n  "b": 456\n}', removed: false, added: false }
      ]);
      expect(diffJson(
        {a: 123, b: 456, c: undefined},
        {a: 123, b: 456},
        {undefinedReplacement: null}
      )).to.eql([
        { count: 3, value: '{\n  "a": 123,\n  "b": 456,\n', removed: false, added: false },
        { count: 1, value: '  "c": null\n', added: false, removed: true },
        { count: 1, value: '}', removed: false, added: false }
      ]);
    });

    it('should accept already stringified JSON', function() {
      expect(diffJson(
        JSON.stringify({a: 123, b: 456, c: 789}, undefined, '  '),
        JSON.stringify({a: 123, b: 456}, undefined, '  ')
      )).to.eql([
        { count: 3, value: '{\n  "a": 123,\n  "b": 456,\n', removed: false, added: false },
        { count: 1, value: '  "c": 789\n', added: false, removed: true },
        { count: 1, value: '}', removed: false, added: false }
      ]);
    });

    it('should ignore trailing comma on the previous line when the property has been removed', function() {
      const diffResult = diffJson(
        {a: 123, b: 456, c: 789},
        {a: 123, b: 456});
      expect(convertChangesToXML(diffResult)).to.equal('{\n  &quot;a&quot;: 123,\n  &quot;b&quot;: 456,\n<del>  &quot;c&quot;: 789\n</del>}');
    });

    it('should ignore the missing trailing comma on the last line when a property has been added after it', function() {
      const diffResult = diffJson(
        {a: 123, b: 456},
        {a: 123, b: 456, c: 789});
      expect(convertChangesToXML(diffResult)).to.equal('{\n  &quot;a&quot;: 123,\n  &quot;b&quot;: 456,\n<ins>  &quot;c&quot;: 789\n</ins>}');
    });

    it('should throw an error if one of the objects being diffed has a circular reference', function() {
      const circular = {foo: 123};
      circular.bar = circular;
      expect(function() {
        diffJson(
          circular,
          {foo: 123, bar: {}}
        );
      }).to['throw'](/circular|cyclic/i);
    });

    it('does not silently drop an own __proto__ property', function() {
      // Objects parsed from JSON can carry an own enumerable "__proto__"
      // property. Diffing must reflect a change to it instead of reporting
      // the two objects as identical.
      const oldObj = JSON.parse('{"__proto__": "old"}');
      const newObj = JSON.parse('{"__proto__": "new"}');
      expect(diffJson(oldObj, newObj)).to.eql([
        { count: 1, value: '{\n', removed: false, added: false },
        { count: 1, value: '  "__proto__": "old"\n', added: false, removed: true },
        { count: 1, value: '  "__proto__": "new"\n', added: true, removed: false },
        { count: 1, value: '}', removed: false, added: false }
      ]);
    });

    it('handles custom toJSON methods like JSON.stringify does', function() {
      const x = {
        toJSON: () => 'aaa'
      };
      const y = {
        toJSON: () => 'bbb'
      };

      expect(diffJson({ foo: x }, {foo: y})).to.eql([
        { count: 1, value: '{\n', removed: false, added: false },
        { count: 1, value: '  "foo": "aaa"\n', added: false, removed: true },
        { count: 1, value: '  "foo": "bbb"\n', added: true, removed: false },
        { count: 1, value: '}', removed: false, added: false }
      ]);
    });

    it('preserves arrays returned by toJSON methods', function() {
      const value = {
        toJSON: () => [1, {b: 3, a: 2}]
      };
      const expected = [1, {a: 2, b: 3}];

      expect(diffJson(value, expected)).to.eql([
        { count: 7, value: JSON.stringify(expected, null, '  '), added: false, removed: false }
      ]);
    });

    it('calls toJSON methods on arrays', function() {
      const value = [1, 2];
      value.toJSON = () => ({b: 2, a: 1});
      const expected = {a: 1, b: 2};

      expect(diffJson(value, expected)).to.eql([
        { count: 4, value: JSON.stringify(expected, null, '  '), added: false, removed: false }
      ]);
    });

    it('treats non-callable toJSON properties as normal properties (like JSON.stringify does)', function() {
      const x = {
        toJSON: 'aaa'
      };
      const y = {
        toJSON: 'bbb'
      };

      expect(diffJson(x, y)).to.eql([
        { count: 1, value: '{\n', removed: false, added: false },
        { count: 1, value: '  "toJSON": "aaa"\n', added: false, removed: true },
        { count: 1, value: '  "toJSON": "bbb"\n', added: true, removed: false },
        { count: 1, value: '}', removed: false, added: false }
      ]);
    });
  });

  describe('#canonicalize', function() {
    it('should put the keys in canonical order', function() {
      expect(Object.keys(canonicalize({b: 456, a: 123}))).to.eql(['a', 'b']);
    });

    it('should dive into nested objects', function() {
      const canonicalObj = canonicalize({b: 456, a: {d: 123, c: 456}});
      expect(Object.keys(canonicalObj.a)).to.eql(['c', 'd']);
    });

    it('should dive into nested arrays', function() {
      const canonicalObj = canonicalize({b: 456, a: [789, {d: 123, c: 456}]});
      expect(Object.keys(canonicalObj.a[1])).to.eql(['c', 'd']);
    });

    it('should handle circular references correctly', function() {
      const obj = {b: 456};
      obj.a = obj;
      const canonicalObj = canonicalize(obj);
      expect(Object.keys(canonicalObj)).to.eql(['a', 'b']);
      expect(Object.keys(canonicalObj.a)).to.eql(['a', 'b']);
    });

    it('should accept a custom JSON.stringify() replacer function', function() {
      expect(diffJson(
        {a: 123},
        {a: /foo/}
      )).to.eql([
        { count: 1, value: '{\n', removed: false, added: false },
        { count: 1, value: '  "a": 123\n', added: false, removed: true },
        { count: 1, value: '  "a": {}\n', added: true, removed: false },
        { count: 1, value: '}', removed: false, added: false }
      ]);

      expect(diffJson(
        {a: 123},
        {a: /foo/gi},
        {stringifyReplacer: (k, v) => v instanceof RegExp ? v.toString() : v}
      )).to.eql([
        { count: 1, value: '{\n', removed: false, added: false },
        { count: 1, value: '  "a": 123\n', added: false, removed: true },
        { count: 1, value: '  "a": "/foo/gi"\n', added: true, removed: false },
        { count: 1, value: '}', removed: false, added: false }
      ]);

      expect(diffJson(
        {a: 123},
        {a: new Error('ohaider')},
        {stringifyReplacer: (k, v) => v instanceof Error ? `${v.name}: ${v.message}` : v}
      )).to.eql([
        { count: 1, value: '{\n', removed: false, added: false },
        { count: 1, value: '  "a": 123\n', added: false, removed: true },
        { count: 1, value: '  "a": "Error: ohaider"\n', added: true, removed: false },
        { count: 1, value: '}', removed: false, added: false }
      ]);

      expect(diffJson(
        {a: 123},
        {a: [new Error('ohaider')]},
        {stringifyReplacer: (k, v) => v instanceof Error ? `${v.name}: ${v.message}` : v}
      )).to.eql([
        { count: 1, value: '{\n', removed: false, added: false },
        { count: 1, value: '  "a": 123\n', added: false, removed: true },
        { count: 3, value: '  "a": [\n    "Error: ohaider"\n  ]\n', added: true, removed: false },
        { count: 1, value: '}', removed: false, added: false }
      ]);
    });

    it('should only run each value through stringifyReplacer once', function() {
      expect(
        diffJson(
          {foo: '123ab'},
          {foo: '123xy'},
          {stringifyReplacer: (k, v) => typeof v === 'string' ? v.slice(0, v.length - 1) : v}
        )
      ).to.deep.equal(
        [
          { count: 1, value: '{\n', removed: false, added: false },
          { count: 1, value: '  "foo": "123a"\n', added: false, removed: true },
          { count: 1, value: '  "foo": "123x"\n', added: true, removed: false },
          { count: 1, value: '}', removed: false, added: false }
        ]
      );
    });

    it("should pass the same 'key' values to the replacer as JSON.stringify would", function() {
      const calls = [],
            obj1 = {a: ['q', 'r', 's', {t: []}]},
            obj2 = {a: ['x', 'y', 'z', {bla: []}]};
      diffJson(
        obj1,
        obj2,
        {stringifyReplacer: (k, v) => {
          calls.push([k, v]);
          return v;
        }}
      );

      // We run the same objects through JSON.stringify just to make unambiguous when reading this
      // test that we're checking for the same key/value pairs that JSON.stringify would pass to
      // the replacer.
      const jsonStringifyCalls = [];
      JSON.stringify(
        obj1,
        (k, v) => {
          jsonStringifyCalls.push([k, v]);
          return v;
        }
      );
      JSON.stringify(
        obj2,
        (k, v) => {
          jsonStringifyCalls.push([k, v]);
          return v;
        }
      );

      expect(jsonStringifyCalls).to.deep.equal([
        ['', {a: ['q', 'r', 's', {t: []}]}],
        ['a', ['q', 'r', 's', {t: []}]],
        ['0', 'q'],
        ['1', 'r'],
        ['2', 's'],
        ['3', {t: []}],
        ['t', []],
        ['', {a: ['x', 'y', 'z', {bla: []}]}],
        ['a', ['x', 'y', 'z', {bla: []}]],
        ['0', 'x'],
        ['1', 'y'],
        ['2', 'z'],
        ['3', {bla: []}],
        ['bla', []]
      ]);

      expect(calls).to.deep.equal(jsonStringifyCalls);
    });

    it("doesn't throw on Object.create(null)", function() {
      let diff;
      expect(function() {
        diff = diffJson(
          Object.assign(Object.create(null), {a: 123}),
          {b: 456}
        );
      }).not.to['throw']();
      expect(diff).to.eql([
        { count: 1, value: '{\n', removed: false, added: false },
        { count: 1, value: '  "a": 123\n', removed: true, added: false },
        { count: 1, value: '  "b": 456\n', removed: false, added: true },
        { count: 1, value: '}', removed: false, added: false }
      ]);
    });

    describe('consistency with JSON.stringify in obscure and unlikely scenarios', function() {
      it('preserves raw JSON from the input, replacer and toJSON without losing precision', function() {
        if (typeof JSON.rawJSON !== 'function') {
          this.skip();
        }
        // (Note that evaluating the literal 123456789012345678901 gives 123456789012345680000)
        const input = {
          fromInput: JSON.rawJSON('123456789012345678901'),
          fromReplacer: 'original',
          fromToJSON: { toJSON: () => JSON.rawJSON('123456789012345678901') }
        };
        function replacer(key, value) {
          if (key === 'fromReplacer') {
            return JSON.rawJSON('1e400');
          }
          return key === 'rawJSON' ? 'unexpected' : value;
        }
        const diffResult = diffJson(input, input, { stringifyReplacer: replacer });
        expect(diffResult).to.eql([
          { count: 5, value: '{\n  "fromInput": 123456789012345678901,\n  "fromReplacer": 1e400,\n  "fromToJSON": 123456789012345678901\n}', added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(diffResult[0].value).to.equal(JSON.stringify(input, replacer, '  '));
      });

      it('lets the replacer replace a raw JSON value', function() {
        if (typeof JSON.rawJSON !== 'function') {
          this.skip();
        }
        const input = { foo: JSON.rawJSON('123456789012345678901') };
        function replacer(key, value) {
          return key === 'foo' ? 'replaced' : value;
        }
        const diffResult = diffJson(input, input, { stringifyReplacer: replacer });
        expect(diffResult).to.eql([
          { count: 3, value: '{\n  "foo": "replaced"\n}', added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(diffResult[0].value).to.equal(JSON.stringify(input, replacer, '  '));
      });

      it('does not treat an ordinary object with a rawJSON property as raw JSON', function() {
        const input = { rawJSON: '123' };
        const diffResult = diffJson(input, input);
        expect(diffResult).to.eql([
          { count: 3, value: '{\n  "rawJSON": "123"\n}', added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(diffResult[0].value).to.equal(JSON.stringify(input, null, '  '));
      });

      it('should not call String.prototype.toJSON for primitive strings', function() {
        // JSON.stringify calls toJSON on objects and BigInts, but not on primitive strings.
        let callCount = 0;

        expect(String.prototype.toJSON).to.equal(undefined);

        try {
          // eslint-disable-next-line no-extend-native
          String.prototype.toJSON = function() {
            callCount += 1;
            return 'unexpected';
          };

          const canonicalized = canonicalize('abc');
          expect(canonicalized).to.equal('abc');
          expect(callCount).to.equal(0);

          // Proof this matches JSON.stringify semantics for primitive strings.
          expect(JSON.stringify(canonicalized)).to.equal(JSON.stringify('abc'));
          JSON.stringify('abc');
          expect(callCount).to.equal(0);
        } finally {
          delete String.prototype.toJSON;
        }
      });

      it('should call toJSON before the replacer, like JSON.stringify does', function() {
        const obj = {
          at: new Date('2026-01-02T03:04:05Z'),
          named: { toJSON: (k) => `key: ${k}` }
        };
        const calls = [];
        diffJson(obj, {}, {
          stringifyReplacer: (k, v) => {
            calls.push([k, v]);
            return v;
          }
        });

        const jsonStringifyCalls = [];
        JSON.stringify(obj, (k, v) => {
          jsonStringifyCalls.push([k, v]);
          return v;
        });

        expect(calls.slice(0, 3)).to.deep.equal(jsonStringifyCalls);
        expect(jsonStringifyCalls.slice(1)).to.deep.equal([
          ['at', '2026-01-02T03:04:05.000Z'],
          ['named', 'key: named']
        ]);
      });

      it('calls BigInt.prototype.toJSON on primitive BigInts', function() {
        try {
          // eslint-disable-next-line no-extend-native
          BigInt.prototype.toJSON = function() {
            return this.toString();
          };
          const input = { array: [0n], value: 1n };
          const diffResult = diffJson(input, input);
          expect(diffResult).to.eql([
            { count: 6, value: JSON.stringify({ array: ['0'], value: '1' }, null, '  '), added: false, removed: false }
          ]);
          // Proof that the result above is consistent with JSON.stringify:
          expect(diffResult[0].value).to.equal(JSON.stringify(input, null, '  '));

          expect(canonicalize(0n, null, null, null)).to.equal('0');
          // Proof that the result above is consistent with JSON.stringify:
          expect(JSON.stringify(0n)).to.equal('"0"');
        } finally {
          delete BigInt.prototype.toJSON;
        }
      });

      it('throws when a replacer returns a primitive or boxed BigInt, without calling toJSON', function() {
        let calls = 0;
        try {
          // eslint-disable-next-line no-extend-native
          BigInt.prototype.toJSON = function() {
            calls += 1;
            return 'unexpected';
          };
          const input = { x: 0 };
          const replacements = [1n, Object(1n)];
          for (const replacement of replacements) {
            function replacer(key, value) {
              return key === 'x' ? replacement : value;
            }
            expect(function() {
              diffJson(input, input, { stringifyReplacer: replacer });
            }).to['throw'](TypeError);
            // Proof that the result above is consistent with JSON.stringify:
            expect(function() {
              JSON.stringify(input, replacer);
            }).to['throw'](TypeError);
          }
          expect(calls).to.equal(0);
        } finally {
          delete BigInt.prototype.toJSON;
        }
      });

      it('lets the replacer handle BigInt inputs without a toJSON method', function() {
        const input = { array: [0n], value: 1n };
        function replacer(key, value) {
          return typeof value === 'bigint' ? value.toString() : value;
        }
        const diffResult = diffJson(input, input, { stringifyReplacer: replacer });
        expect(diffResult).to.eql([
          { count: 6, value: JSON.stringify({ array: ['0'], value: '1' }, null, '  '), added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(diffResult[0].value).to.equal(JSON.stringify(input, replacer, '  '));
        expect(function() {
          diffJson(input, input);
        }).to['throw'](TypeError);
        // Proof that this behaviour matches JSON.stringify:
        expect(function() {
          JSON.stringify(input);
        }).to['throw'](TypeError);
      });

      it('lets the replacer handle a BigInt returned by toJSON, otherwise throws', function() {
        let calls = 0;
        try {
          // eslint-disable-next-line no-extend-native
          BigInt.prototype.toJSON = function() {
            calls += 1;
            return 'unexpected';
          };
          const input = { x: { toJSON: () => 1n } };
          function replacer(key, value) {
            return typeof value === 'bigint' ? 'handled' : value;
          }
          const diffResult = diffJson(input, input, { stringifyReplacer: replacer });
          expect(diffResult).to.eql([
            { count: 3, value: '{\n  "x": "handled"\n}', added: false, removed: false }
          ]);
          // Proof that the result above is consistent with JSON.stringify:
          expect(diffResult[0].value).to.equal(JSON.stringify(input, replacer, '  '));
          expect(function() {
            diffJson(input, input);
          }).to['throw'](TypeError);
          // Proof that this behaviour matches JSON.stringify:
          expect(function() {
            JSON.stringify(input);
          }).to['throw'](TypeError);
          expect(calls).to.equal(0);
        } finally {
          delete BigInt.prototype.toJSON;
        }
      });

      it('does not invoke a "toJSON" method of a replacer-returned object', function() {
        // Regression test: previously, if a replacer returned an object with a toJSON method, we'd
        // call the replacer, then pass the resulting object to JSON.stringify, which would call the
        // toJSON method. Thus the result would be inconsistent with what would happen if you just
        // called JSON.stringify. That's undesirable; this test confirms it no longer happens.
        const obj = { x: 'bla' };
        function replacer(k, v) {
          return k === 'x'
            ? { y: 'bla', toJSON() { return 'unexpected'; } }
            : v;
        }
        const diffResult = diffJson(obj, obj, {
          stringifyReplacer: replacer
        });
        expect(diffResult).to.eql([
          { count: 5, value: JSON.stringify({ x: { y: 'bla' } }, null, '  '), added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(diffResult[0].value).to.eql(JSON.stringify(obj, replacer, '  '));
      });

      it('does not invoke "toJSON" on a replacer-returned function (array slots become null; object properties are omitted)', function() {
        // Regression test for both array and object branches in canonicalize(). If the replacer
        // returns a function with an own `toJSON` property, JSON.stringify with that replacer would
        // NOT call that toJSON (because replacer runs after toJSON). It would serialize array elements
        // as null and omit object properties. But if we copy the function through unchanged and then do
        // a final replacer-less JSON.stringify call, that final call would invoke function.toJSON() and
        // produce a string instead. We must pre-resolve unrepresentable values ourselves to avoid this
        // second-pass toJSON call.
        function replacementFunction() { }
        replacementFunction.toJSON = function() {
          return 'unexpected-second-pass-call';
        };

        const arrayObj = ['x', 'y'];
        function arrayReplacer(k, v) {
          return k === '0' ? replacementFunction : v;
        }
        const arrayDiffResult = diffJson(arrayObj, arrayObj, {
          stringifyReplacer: arrayReplacer
        });
        expect(arrayDiffResult).to.eql([
          { count: 4, value: JSON.stringify([null, 'y'], null, '  '), added: false, removed: false }
        ]);
        // Proof that this behaviour matches that of JSON.stringify:
        expect(arrayDiffResult[0].value).to.eql(JSON.stringify(arrayObj, arrayReplacer, '  '));

        const objectObj = { x: 'original' };
        function objectReplacer(k, v) {
          return k === 'x' ? replacementFunction : v;
        }
        const objectDiffResult = diffJson(objectObj, objectObj, {
          stringifyReplacer: objectReplacer
        });
        expect(objectDiffResult).to.eql([
          { count: 1, value: JSON.stringify({}, null, '  '), added: false, removed: false }
        ]);
        // Proof that this behaviour matches that of JSON.stringify:
        expect(objectDiffResult[0].value).to.eql(JSON.stringify(objectObj, objectReplacer, '  '));
      });

      it('unboxes String objects in the original input, ignoring their extra properties', function() {
        // eslint-disable-next-line no-new-wrappers
        const boxed = new String('abc');
        boxed.someKey = 'bla';
        const input = { array: [boxed], object: { x: boxed } };
        const diffResult = diffJson(input, input);

        expect(diffResult).to.eql([
          { count: 8, value: JSON.stringify({ array: ['abc'], object: { x: 'abc' } }, null, '  '), added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(diffResult[0].value).to.equal(JSON.stringify(input, null, '  '));
      });

      it('calls toJSON on String objects in the original input before unboxing', function() {
        // eslint-disable-next-line no-new-wrappers
        const boxed = new String('abc');
        boxed.toJSON = function(key) {
          return `key: ${key}`;
        };
        boxed.someKey = 'bla';
        const input = { array: [boxed], object: { x: boxed } };
        const diffResult = diffJson(input, input);

        expect(diffResult).to.eql([
          { count: 8, value: JSON.stringify({ array: ['key: 0'], object: { x: 'key: x' } }, null, '  '), added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(diffResult[0].value).to.equal(JSON.stringify(input, null, '  '));
      });

      it('unboxes a replacer-returned String object before serialization (array: value kept, object: property kept)', function() {
        // Regression test: when replacer returns a boxed primitive wrapper object (e.g. new String()),
        // JSON.stringify unboxes it after replacer runs. We need to mirror that; if we recurse into the
        // wrapper as a plain object, we'd emit character-index keys instead of the primitive string.
        function makeReplacementStringObject() {
          // eslint-disable-next-line no-new-wrappers
          const replacementStringObject = new String('abc');
          replacementStringObject.toJSON = function() {
            return 'unexpected-second-pass-call';
          };
          replacementStringObject.someKey = 'bla';
          return replacementStringObject;
        }

        const arrayObj = ['orig'];
        function arrayReplacer(k, v) {
          return k === '0' && v === 'orig' ? makeReplacementStringObject() : v;
        }
        const arrayDiffResult = diffJson(arrayObj, arrayObj, {
          stringifyReplacer: arrayReplacer
        });
        expect(arrayDiffResult).to.eql([
          { count: 3, value: JSON.stringify(['abc'], null, '  '), added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(arrayDiffResult[0].value).to.eql(JSON.stringify(arrayObj, arrayReplacer, '  '));

        const objectObj = { x: 'orig' };
        function objectReplacer(k, v) {
          return k === 'x' && v === 'orig' ? makeReplacementStringObject() : v;
        }
        const objectDiffResult = diffJson(objectObj, objectObj, {
          stringifyReplacer: objectReplacer
        });
        expect(objectDiffResult).to.eql([
          { count: 3, value: JSON.stringify({ x: 'abc' }, null, '  '), added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(objectDiffResult[0].value).to.eql(JSON.stringify(objectObj, objectReplacer, '  '));
      });

      it('unboxes a replacer-returned String object even if toJSON is inherited from its prototype', function() {
        // JSON.stringify does not call toJSON on a value returned by the replacer.
        // eslint-disable-next-line no-new-wrappers
        const replacementStringObject = new String('abc');
        let callCount = 0;

        try {
          // eslint-disable-next-line no-extend-native
          String.prototype.toJSON = function() {
            callCount += 1;
            return 'unexpected-second-pass-call';
          };

          const arrayObj = ['orig'];
          function arrayReplacer(k, v) {
            return k === '0' && v === 'orig' ? replacementStringObject : v;
          }
          const arrayDiffResult = diffJson(arrayObj, arrayObj, {
            stringifyReplacer: arrayReplacer
          });
          expect(arrayDiffResult[0].value).to.eql(JSON.stringify(['abc'], null, '  '));
          // Proof that the result above is consistent with JSON.stringify:
          expect(arrayDiffResult[0].value).to.eql(JSON.stringify(arrayObj, arrayReplacer, '  '));

          const objectObj = { x: 'orig' };
          function objectReplacer(k, v) {
            return k === 'x' && v === 'orig' ? replacementStringObject : v;
          }
          const objectDiffResult = diffJson(objectObj, objectObj, {
            stringifyReplacer: objectReplacer
          });
          expect(objectDiffResult[0].value).to.eql(JSON.stringify({ x: 'abc' }, null, '  '));
          // Proof that the result above is consistent with JSON.stringify:
          expect(objectDiffResult[0].value).to.eql(JSON.stringify(objectObj, objectReplacer, '  '));

          expect(callCount).to.equal(0);
        } finally {
          delete String.prototype.toJSON;
        }
      });

      it('unboxes replacer-returned Number/Boolean objects (and does not call their toJSON)', function() {
        const cases = [
          {
            expectedPrimitiveValue: 7,
            inputMarkerValue: 1,
            makeReplacementWrapperObject: function() {
              const replacementNumberObject = Object(7);
              replacementNumberObject.toJSON = function() {
                return 999;
              };
              return replacementNumberObject;
            }
          },
          {
            expectedPrimitiveValue: false,
            inputMarkerValue: true,
            makeReplacementWrapperObject: function() {
              const replacementBooleanObject = Object(false);
              replacementBooleanObject.toJSON = function() {
                return 'unexpected-second-pass-call';
              };
              return replacementBooleanObject;
            }
          }
        ];

        let i;
        for (i = 0; i < cases.length; i += 1) {
          const testCase = cases[i];

          const arrayObj = [testCase.inputMarkerValue];
          function arrayReplacer(k, v) {
            return k === '0' && v === testCase.inputMarkerValue ? testCase.makeReplacementWrapperObject() : v;
          }
          const arrayDiffResult = diffJson(arrayObj, arrayObj, {
            stringifyReplacer: arrayReplacer
          });
          expect(arrayDiffResult[0].value).to.eql(JSON.stringify([testCase.expectedPrimitiveValue], null, '  '));
          // Proof that the result above is consistent with JSON.stringify:
          expect(arrayDiffResult[0].value).to.eql(JSON.stringify(arrayObj, arrayReplacer, '  '));

          const objectObj = { x: testCase.inputMarkerValue };
          function objectReplacer(k, v) {
            return k === 'x' && v === testCase.inputMarkerValue ? testCase.makeReplacementWrapperObject() : v;
          }
          const objectDiffResult = diffJson(objectObj, objectObj, {
            stringifyReplacer: objectReplacer
          });
          expect(objectDiffResult[0].value).to.eql(JSON.stringify({ x: testCase.expectedPrimitiveValue }, null, '  '));
          // Proof that the result above is consistent with JSON.stringify:
          expect(objectDiffResult[0].value).to.eql(JSON.stringify(objectObj, objectReplacer, '  '));
        }
      });

      it('matches JSON.stringify when the root value becomes unrepresentable after toJSON/replacer', function() {
        function replacementFunction() { }
        replacementFunction.toJSON = function() {
          return 'unexpected-second-pass-call';
        };

        const input = { x: 1 };
        function replacerReturningFunctionAtRoot(k, v) {
          return k === '' ? replacementFunction : v;
        }
        const canonicalizedWithReplacer = canonicalize(input, null, null, replacerReturningFunctionAtRoot);
        expect(canonicalizedWithReplacer).to.equal(undefined);
        expect(JSON.stringify(canonicalizedWithReplacer)).to.equal(JSON.stringify(input, replacerReturningFunctionAtRoot));

        const inputWithToJSON = {
          toJSON: function() {
            return replacementFunction;
          }
        };
        const canonicalizedWithToJSON = canonicalize(inputWithToJSON, null, null, function(k, v) {
          return v;
        });
        expect(canonicalizedWithToJSON).to.equal(undefined);
        expect(JSON.stringify(canonicalizedWithToJSON)).to.equal(JSON.stringify(inputWithToJSON));
      });

      it('does not invoke a "toJSON" method an object returned by a "toJSON" method', function() {
        // Regression test: previously, if a `toJSON` method returned an object which itself had a
        // toJSON method, we'd call the first `toJSON` in `canonicalize`, then pass the resulting
        // object to JSON.stringify, which would call the second toJSON method. Thus the result
        // would be inconsistent with what would happen if you just called JSON.stringify (which
        // would only invoke the first `toJSON`). That's undesirable; this test confirms it no
        // longer happens.
        const oldObj = { toJSON: () => ({ x: 'bla', toJSON: () => 'foo' }) };
        const newObj = { x: 'bla' };
        const diffResult = diffJson(oldObj, newObj);
        expect(diffResult).to.eql([
          { count: 3, value: JSON.stringify({ x: 'bla' }, null, '  '), added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(diffResult[0].value).to.eql(JSON.stringify(oldObj, null, '  '));
        expect(diffResult[0].value).to.eql(JSON.stringify(newObj, null, '  '));
      });

      it('DOES invoke a "toJSON" method NESTED in an object returned by a "toJSON" method', function() {
        // Like the test above, this is just confirming that our behaviour is consistent with JSON.stringify
        const obj = { toJSON: () => ({ x: { toJSON: () => 'foo' } }) };
        const diffResult = diffJson(obj, obj);
        expect(diffResult).to.eql([
          { count: 3, value: JSON.stringify({ x: 'foo' }, null, '  '), added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(diffResult[0].value).to.eql(JSON.stringify(obj, null, '  '));
      });

      it('snapshots array length before a replacer appends elements', function() {
        function replacer(key, value) {
          if (key === '0') {
            this.push(2);
          }
          return value;
        }
        const changes = diffJson([1], [1], {stringifyReplacer: replacer});
        expect(changes).to.eql([
          { count: 3, value: '[\n  1\n]', added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(changes[0].value).to.equal(JSON.stringify([1], replacer, '  '));
      });

      it('visits original array positions after a replacer shortens its holder', function() {
        function replacer(key, value) {
          if (key === '0') {
            this.length = 1;
          }
          return key !== '' && value === undefined ? 'missing' : value;
        }
        const changes = diffJson([1, 2, 3], [1, 2, 3], {stringifyReplacer: replacer});
        expect(changes).to.eql([
          { count: 5, value: '[\n  1,\n  "missing",\n  "missing"\n]', added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(changes[0].value).to.equal(JSON.stringify([1, 2, 3], replacer, '  '));
      });

      it('should bind the replacer to the containing object', function() {
        const input = {omit: true, secret: 12};
        function replacer(key, value) {
          return key === 'secret' && this.omit ? '<redacted>' : value;
        }
        const diffResult = diffJson(input, input, {stringifyReplacer: replacer});
        expect(diffResult).to.eql([
          { count: 4, value: '{\n  "omit": true,\n  "secret": "<redacted>"\n}', added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(diffResult[0].value).to.equal(JSON.stringify(input, replacer, '  '));
      });

      it('should pass original object and array holders to the replacer', function() {
        const input = {array: [1], nested: {value: 2}};
        const holders = [];
        function replacer(key, value) {
          holders.push([key, this]);
          return value;
        }
        canonicalize(input, null, null, replacer);
        const expectedHolders = [
          ['', {'': input}],
          ['array', input],
          ['0', input.array],
          ['nested', input],
          ['value', input.nested]
        ];
        expect(holders).to.eql(expectedHolders);
        // Proof that the result above is consistent with JSON.stringify:
        const jsonStringifyHolders = [];
        JSON.stringify(input, function(key, value) {
          jsonStringifyHolders.push([key, this]);
          return value;
        });
        expect(jsonStringifyHolders).to.eql(expectedHolders);
      });

      it('passes expected value and holder to replacer when toJSON are both present', function() {
        const replacement = {value: 1};
        const input = {toJSON() { return replacement; }};
        function replacer(key, value) {
          if (key === '') {
            expect(this['']).to.equal(input);
            expect(value).to.equal(replacement);
          } else {
            expect(this).to.equal(replacement);
          }
          return value;
        }
        const diffResult = diffJson(input, input, {stringifyReplacer: replacer});
        expect(diffResult).to.eql([
          { count: 3, value: '{\n  "value": 1\n}', added: false, removed: false }
        ]);
        // Proof that the result above is consistent with JSON.stringify:
        expect(diffResult[0].value).to.equal(JSON.stringify(input, replacer, '  '));
      });
    });
  });
});
