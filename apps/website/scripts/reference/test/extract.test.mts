// The extractor, on a fixture package with an export of each kind: what it
// makes of each, by the rules the reference's pages rely on.
import assert from 'node:assert/strict';
import path from 'node:path';
import {describe, it} from 'node:test';

import {type Export, extract, parseDoc} from '../extract.mts';

const [fixture] = extract([
  {
    name: 'fixture',
    entry: path.join(import.meta.dirname, 'fixture/src/index.ts'),
    omit: 'src/generated.ts',
  },
]);

// The export of that kind: hooks and functions share a variant of `Export`.
function exported<K extends Export['kind']>(name: string, kind: K): Export & {kind: K} {
  const found = fixture.exports.find(each => each.name === name);
  assert.ok(found != null, `${name} isn't exported`);
  assert.equal(found.kind, kind);
  return found as Export & {kind: K};
}

describe('kinds', () => {
  it('reads every export, in its entry point, but what the omitted module declares', () => {
    assert.deepEqual(fixture.exports.map(each => `${each.kind} ${each.name}`).sort(), [
      'class Counter',
      'class Limits',
      'component Card',
      'component Gauge',
      'component Label',
      'external useFocusEffect',
      'hook useCounter',
      'object settings',
      'type CardProps',
      'type GaugeProps',
      'type Mode',
      'type Modes',
      'type Named',
      'type Options',
    ]);
  });

  it("names an external export's library as the entry point imports it", () => {
    assert.equal(exported('useFocusEffect', 'external').from, '@react-navigation/native');
  });

  it("takes the package's summary from its description", () => {
    assert.equal(fixture.summary, "A package the extractor's tests read.");
  });
});

describe('components', () => {
  it("reads a codegen component's props as the types they hold", () => {
    const gauge = exported('Gauge', 'component');
    assert.deepEqual(
      gauge.props.map(({name, type, optional, default: value}) => ({name, type, optional, value})),
      [
        {name: 'value', type: 'number', optional: true, value: '0'},
        {name: 'steps', type: 'number', optional: false, value: undefined},
        {name: 'min', type: 'number', optional: true, value: undefined},
        {
          name: 'onFull',
          type: '(event: {nativeEvent: {value: number}}) => void',
          optional: true,
          value: undefined,
        },
      ],
    );
  });

  it("links to React Native's props rather than listing them", () => {
    assert.deepEqual(exported('Gauge', 'component').inherits, [
      {name: 'ViewProps', from: 'react-native'},
    ]);
    const label = exported('Label', 'component');
    assert.deepEqual(label.inherits, [{name: 'TextProps', from: 'react-native'}]);
    assert.deepEqual(
      label.props.map(prop => prop.name),
      ['emphasized', 'children'],
    );
  });

  it('names an icon of @react-native-gtk/icons IconComponent', () => {
    const icon = exported('Card', 'component').props.find(prop => prop.name === 'icon');
    assert.equal(icon?.type, 'IconComponent');
  });

  it("takes a prop's default from @default, then its destructuring", () => {
    const props = exported('Card', 'component').props;
    assert.equal(props.find(prop => prop.name === 'width')?.default, '100');
    assert.equal(props.find(prop => prop.name === 'appearance')?.default, "'flat'");
    assert.equal(props.find(prop => prop.name === 'title')?.default, undefined);
  });

  it('documents static components under theirs', () => {
    const [item] = exported('Card', 'component').statics;
    assert.equal(item.name, 'Card.Item');
    assert.equal(item.doc?.summary, "A card's item.");
    assert.equal(item.kind, 'component');
    assert.deepEqual(
      item.kind === 'component' && item.props.map(prop => [prop.name, prop.doc?.summary]),
      [['label', 'What it says.']],
    );
  });
});

describe('functions, classes and objects', () => {
  it("reads a hook's signature, with its parameters' docs", () => {
    const [signature] = exported('useCounter', 'hook').signatures;
    assert.equal(signature.code, 'function useCounter<T extends number = number>(initial: T): T');
    assert.deepEqual(
      signature.parameters.map(each => [each.name, each.type, each.doc?.summary]),
      [['initial', 'T', 'What it starts at.']],
    );
    assert.deepEqual(
      signature.typeParameters.map(each => [each.name, each.type, each.default]),
      [['T', 'number', 'number']],
    );
    assert.deepEqual(signature.returns, {type: 'T', doc: 'The count.'});
  });

  it("reads a class's constructor and public members", () => {
    const counter = exported('Counter', 'class');
    assert.equal(counter.constructors[0].code, 'new Counter(options: Options): Counter');
    assert.equal(counter.constructors[0].parameters[0].doc?.summary, 'Where it starts.');
    assert.equal(counter.constructorDoc?.summary, 'Makes a counter.');
    assert.deepEqual(
      counter.members.map(
        member => `${member.static ? 'static ' : ''}${member.kind} ${member.name}`,
      ),
      ['static method zero', 'property count', 'method add'],
    );
    const add = counter.members.find(member => member.name === 'add');
    assert.equal(add?.signatures[0].code, 'add(by?: number): void');
    assert.equal(add?.signatures[0].parameters[0].default, '1');
    assert.equal(
      counter.members.find(member => member.name === 'zero')?.signatures[0].code,
      'Counter.zero(): Counter',
    );
  });

  it('leaves out a private constructor', () => {
    assert.deepEqual(exported('Limits', 'class').constructors, []);
  });

  it("reads an object's methods and properties", () => {
    const settings = exported('settings', 'object');
    assert.deepEqual(
      settings.members.map(member => [member.kind, member.name, member.doc?.summary]),
      [
        ['method', 'set', 'Turns it on or off.'],
        ['property', 'mode', 'The mode.'],
      ],
    );
    assert.equal(settings.members[0].signatures[0].code, 'set(mode: Mode): void');
  });
});

describe('types', () => {
  it('shows a union as its declaration', () => {
    const mode = exported('Mode', 'type');
    assert.equal(mode.declaration, "type Mode = 'on' | 'off'");
    assert.deepEqual(mode.fields, []);
  });

  it("shows a callable type's declaration, then its properties", () => {
    const named = exported('Named', 'type');
    assert.match(named.declaration ?? '', /^type Named = \{/);
    assert.deepEqual(
      named.fields.map(field => [field.name, field.doc?.summary]),
      [['label', "What it's called."]],
    );
  });

  it('shows an array as its declaration', () => {
    const modes = exported('Modes', 'type');
    assert.equal(modes.declaration, 'type Modes = Mode[]');
    assert.deepEqual(modes.fields, []);
  });

  it("lists an object type's fields", () => {
    const options = exported('Options', 'type');
    assert.equal(options.declaration, null);
    assert.deepEqual(
      options.fields.map(field => [field.name, field.type, field.optional]),
      [
        ['start', 'number', false],
        ['step', 'number', true],
      ],
    );
  });
});

describe('doc comments', () => {
  it('reads the summary, the rest, and examples', () => {
    const {doc} = exported('Card', 'component');
    assert.equal(doc?.summary, 'A card, with a title.');
    assert.equal(doc?.body, 'It holds anything.');
    assert.deepEqual(doc?.examples, ['```tsx\n<Card title="Hello" />\n```']);
  });

  it('lists what has no doc comment, by the package that declares it', () => {
    assert.deepEqual(
      fixture.missing.map(each => `${each.package}: ${each.name}`),
      [
        'fixture: GaugeProps',
        'fixture: Card.children',
        'fixture: CardProps',
        'fixture: CardProps.children',
        'fixture: Options.step',
      ],
    );
  });

  it('rejects unknown tags and @params of no parameter', () => {
    assert.deepEqual(fixture.errors, [
      'useCounter: unknown tag @retruns',
      'useCounter: @param missing names no parameter',
    ]);
  });

  it("keeps code blocks' lines, @ included, out of the tags", () => {
    const errors: string[] = [];
    const doc = parseDoc(
      [
        '/**',
        ' * Decorates.',
        ' *',
        ' * @example',
        ' * ```ts',
        ' * @decorate',
        ' *   indented();',
        ' * ```',
        ' */',
      ].join('\n'),
      'test',
      errors,
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(doc.examples, ['```ts\n@decorate\n  indented();\n```']);
  });

  it('reads what @deprecated says', () => {
    const errors: string[] = [];
    const doc = parseDoc('/**\n * Old.\n *\n * @deprecated Use `New`.\n */', 'test', errors);
    assert.deepEqual(errors, []);
    assert.equal(doc.deprecated, 'Use `New`.');
  });

  it('reads a comment on one line, and a summary over several', () => {
    const errors: string[] = [];
    assert.equal(parseDoc('/** On one line. */', 'test', errors).summary, 'On one line.');
    assert.equal(
      parseDoc('/**\n * Over two\n * lines.\n */', 'test', errors).summary,
      'Over two lines.',
    );
    assert.deepEqual(errors, []);
  });
});
