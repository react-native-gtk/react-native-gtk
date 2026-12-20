/**
 * Reads the API of the packages apps import, with the TypeScript compiler, as
 * an app's TypeScript reads it: each export of a package's entry point, what
 * kind of export it is, its doc comment, and its props, parameters or members,
 * into a model the reference's renderers write pages of.
 *
 * Doc comments are `/** *\/` comments, with a few tags (TAGS). What a package
 * leaves without one, and any other tag, is in the package's `missing` and
 * `errors`, which the reference's test checks.
 */

import fs from 'node:fs';
import path from 'node:path';

import ts from 'typescript';

export type Doc = {
  // The first paragraph, as Markdown on one line.
  summary: string;
  // The rest of the description, as Markdown.
  body: string;
  // Each `@example`, as Markdown: a fenced block, and any text around it.
  examples: string[];
  deprecated?: string;
  // Each `@param`'s text, by the parameter's name.
  params: Record<string, string>;
  returns?: string;
  default?: string;
};

export type Prop = {
  name: string;
  // The type as its declaration writes it, made readable.
  type: string;
  optional: boolean;
  default?: string;
  doc: Doc | null;
};

// Props a type takes from another library's, such as React Native's View's,
// which the reference links to rather than lists.
export type Inherited = {
  name: string;
  // The library, such as `react-native`.
  from: string;
};

export type Signature = {
  // The declaration, as an app would read it, such as
  // `function usePathname(): string`.
  code: string;
  typeParameters: Prop[];
  parameters: Prop[];
  returns: {type: string; doc?: string};
};

export type Member = {
  name: string;
  static: boolean;
  // Methods have signatures; properties, a type.
  kind: 'method' | 'property';
  type: string;
  optional: boolean;
  signatures: Signature[];
  doc: Doc | null;
};

export type Export =
  | {
      kind: 'component';
      name: string;
      doc: Doc | null;
      props: Prop[];
      inherits: Inherited[];
      statics: Export[];
    }
  | {kind: 'hook' | 'function'; name: string; doc: Doc | null; signatures: Signature[]}
  | {
      kind: 'class';
      name: string;
      doc: Doc | null;
      // The constructor's own comment, which its parameters' docs come from,
      // with the class's when it has none.
      constructorDoc: Doc | null;
      constructors: Signature[];
      members: Member[];
    }
  | {kind: 'object'; name: string; doc: Doc | null; type: string; members: Member[]}
  | {
      kind: 'type';
      name: string;
      doc: Doc | null;
      // The declaration, for a type that isn't an object with fields.
      declaration: string | null;
      fields: Prop[];
      inherits: Inherited[];
    }
  | {kind: 'external'; name: string; doc: null; from: string};

export type Package = {
  name: string;
  entry: string;
  summary: string;
  exports: Export[];
  // What has no doc comment, as `Export` or `Export.member`, with the package
  // that declares it: a component's props may be another package's.
  missing: {package: string; name: string}[];
  // Doc comments' unknown tags, and `@param`s of no parameter.
  errors: string[];
};

// The tags doc comments may have. Any other is an error, so a typo fails
// rather than showing as text.
const TAGS = new Set(['param', 'returns', 'default', 'example', 'deprecated']);

const REPOSITORY = path.resolve(import.meta.dirname, '../../../..');

// The compiler options an app's TypeScript has: React Native's, with the
// platform's types for `react-native`.
function appOptions(): ts.CompilerOptions {
  const file = path.join(import.meta.dirname, 'tsconfig.json');
  const config = ts.getParsedCommandLineOfConfigFile(
    file,
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: diagnostic => {
        throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
      },
    },
  );
  if (config == null) {
    throw new Error(`Can't read ${file}`);
  }
  return config.options;
}

const packageNames = new Map<string, string | null>();

// The name of the package a file is in, from its package.json.
function packageOf(fileName: string): string | null {
  let directory = path.dirname(fileName);
  const seen: string[] = [];
  while (directory !== path.dirname(directory)) {
    const known = packageNames.get(directory);
    if (known !== undefined) {
      seen.forEach(each => packageNames.set(each, known));
      return known;
    }
    seen.push(directory);
    const manifest = path.join(directory, 'package.json');
    if (fs.existsSync(manifest)) {
      const name: string | null = JSON.parse(fs.readFileSync(manifest, 'utf8')).name ?? null;
      seen.forEach(each => packageNames.set(each, name));
      return name;
    }
    directory = path.dirname(directory);
  }
  return null;
}

// Whether a file is the workspace's own source, rather than a library's or
// the types the platform generates of React Native's.
function isOwnFile(fileName: string): boolean {
  const relative = path.relative(REPOSITORY, fileName);
  return (
    !relative.startsWith('..') &&
    !relative.split(path.sep).includes('node_modules') &&
    !relative.startsWith(path.join('packages', 'gtk', 'types'))
  );
}

// The library a declaration that isn't the workspace's comes from.
function libraryOf(fileName: string): string {
  const relative = path.relative(REPOSITORY, fileName);
  if (relative.startsWith(path.join('packages', 'gtk', 'types'))) {
    return 'react-native';
  }
  const parts = fileName.split(path.sep);
  const index = parts.lastIndexOf('node_modules');
  if (index < 0) {
    return packageOf(fileName) ?? 'unknown';
  }
  const name = parts[index + 1].startsWith('@')
    ? `${parts[index + 1]}/${parts[index + 2]}`
    : parts[index + 1];
  if (name === '@react-navigation/core' || name === '@react-navigation/routers') {
    // What @react-navigation/native exports for apps.
    return '@react-navigation/native';
  }
  return name.startsWith('@types/') ? name.slice('@types/'.length) : name;
}

// A doc comment's text, without its `/**`, `*/` and leading `*`s.
function commentText(raw: string): string {
  return raw
    .replace(/^\/\*\*\s?/, '')
    .replace(/\s*\*\/$/, '')
    .split('\n')
    .map(line => line.replace(/^\s*\* ?/, ''))
    .join('\n');
}

// Parses a doc comment, in `where` for errors.
export function parseDoc(raw: string, where: string, errors: string[]): Doc {
  const doc: Doc = {summary: '', body: '', examples: [], params: {}};
  const description: string[] = [];
  type Section = {tag: string; name?: string; lines: string[]};
  const sections: Section[] = [];
  let section: Section | null = null as Section | null;
  let inCode = false;
  for (const line of commentText(raw).split('\n')) {
    if (/^\s*```/.test(line)) {
      inCode = !inCode;
    }
    const tag = inCode ? null : /^@(\w+)\s*(.*)$/.exec(line);
    if (tag != null) {
      const [, name, rest] = tag;
      if (!TAGS.has(name)) {
        errors.push(`${where}: unknown tag @${name}`);
      }
      if (name === 'param') {
        const [, param = '', text = ''] = /^(\S+)\s*(?:-\s*)?([\s\S]*)$/.exec(rest) ?? [];
        section = {tag: name, name: param, lines: [text]};
      } else {
        section = {tag: name, lines: [rest]};
      }
      sections.push(section);
    } else if (section != null) {
      section.lines.push(line);
    } else {
      description.push(line);
    }
  }
  const text = description.join('\n').trim();
  // The summary is the first paragraph, unless the comment starts with a
  // code block or a list.
  const paragraphs = text.split(/\n\s*\n/);
  if (paragraphs[0] !== '' && !/^(```|[-*] |\d+\. )/.test(paragraphs[0])) {
    doc.summary = paragraphs[0].replace(/\s*\n\s*/g, ' ');
    doc.body = paragraphs.slice(1).join('\n\n').trim();
  } else {
    doc.body = text;
  }
  for (const {tag, name, lines} of sections) {
    const value = lines.join('\n').trim();
    if (tag === 'param' && name != null) {
      doc.params[name] = value.replace(/\s*\n\s*/g, ' ');
    } else if (tag === 'example') {
      doc.examples.push(value);
    } else if (tag === 'returns' || tag === 'deprecated') {
      doc[tag] = value.replace(/\s*\n\s*/g, ' ');
    } else if (tag === 'default') {
      doc.default = value;
    }
  }
  return doc;
}

// The node that holds a declaration's doc comment.
function docHolder(node: ts.Node): ts.Node {
  if (ts.isVariableDeclaration(node) && ts.isVariableDeclarationList(node.parent)) {
    return node.parent.parent;
  }
  // A static assigned as `Layout.Screen = Screen`, documented on the
  // statement.
  let assigned: ts.Node = node;
  while (ts.isPropertyAccessExpression(assigned) || ts.isBinaryExpression(assigned)) {
    assigned = assigned.parent;
  }
  if (assigned !== node && ts.isExpressionStatement(assigned)) {
    return assigned;
  }
  return node;
}

// A declaration's doc comment's text, if it has one.
function rawDoc(node: ts.Node): string | null {
  const holder = docHolder(node) as ts.Node & {jsDoc?: ts.JSDoc[]};
  const docs = holder.jsDoc;
  if (docs == null || docs.length === 0) {
    return null;
  }
  const last = docs[docs.length - 1];
  return last.getSourceFile().text.slice(last.pos, last.end);
}

// What the readable text of a type leaves out, and says instead.
type TypeText = {text: string; default?: string};

const CODEGEN_NUMBERS = new Set(['Int32', 'Double', 'Float']);
const CODEGEN_EVENTS = new Set(['DirectEventHandler', 'BubblingEventHandler']);

// A type reference's name without its namespace, as `WithDefault` of
// `CodegenTypes.WithDefault`.
function referenceName(node: ts.TypeReferenceNode): string {
  return ts.isQualifiedName(node.typeName) ? node.typeName.right.text : node.typeName.text;
}

// A type node as an app reads it: React Native's codegen types as the types
// they hold (`WithDefault<string, ''>` is `string`, with `''` its default,
// and `WithDefault<Float, null>` has none, `Int32` is `number`, an event
// handler is a function of its event), and an icon of
// `@react-native-gtk/icons` as `IconComponent`.
export function typeNodeText(node: ts.TypeNode): TypeText {
  const sourceFile = node.getSourceFile();
  let defaultValue: string | undefined;
  const print = (child: ts.Node): string => {
    if (ts.isTypeReferenceNode(child)) {
      const name = referenceName(child);
      const args = child.typeArguments ?? [];
      if (name === 'WithDefault' && args.length === 2) {
        // `null` is codegen's way of having none.
        if (child === node && args[1].getText(sourceFile) !== 'null') {
          defaultValue = args[1].getText(sourceFile);
        }
        return print(args[0]);
      }
      if (CODEGEN_NUMBERS.has(name) && args.length === 0) {
        return 'number';
      }
      if (CODEGEN_EVENTS.has(name) && args.length >= 1) {
        return `(event: {nativeEvent: ${print(args[0])}}) => void`;
      }
      if (name === 'Readonly' && args.length === 1) {
        return print(args[0]);
      }
    }
    if (ts.isTypeLiteralNode(child)) {
      const names = child.members.map(member => member.name?.getText(sourceFile)).sort();
      if (names.join() === 'addToTheme,iconName') {
        return 'IconComponent';
      }
    }
    // The node's own text, with its children's made readable.
    let text = '';
    let position = child.getStart(sourceFile);
    child.forEachChild(grandchild => {
      text += sourceFile.text.slice(position, grandchild.getStart(sourceFile));
      text += print(grandchild);
      position = grandchild.getEnd();
    });
    text += sourceFile.text.slice(position, child.getEnd());
    return text;
  };
  const text = print(node)
    .replace(/\s*\/\/[^\n]*\n/g, '\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/;\s*}/g, '}')
    .replace(/{ /g, '{')
    .replace(/ }/g, '}');
  return {text, default: defaultValue};
}

// The name an export is declared with, such as a function's for an
// `export default`.
function isPascalCase(name: string) {
  return /^[A-Z]/.test(name);
}

function isHookName(name: string) {
  return /^use[A-Z0-9]/.test(name);
}

class Extractor {
  readonly program: ts.Program;
  readonly checker: ts.TypeChecker;
  missing: Package['missing'] = [];
  errors: string[] = [];
  // What the package being read exports, as declared.
  exported = new Set<ts.Symbol>();

  constructor(program: ts.Program) {
    this.program = program;
    this.checker = program.getTypeChecker();
  }

  doc(node: ts.Node | undefined, where: string): Doc | null {
    const raw = node == null ? null : rawDoc(node);
    return raw == null ? null : parseDoc(raw, where, this.errors);
  }

  // Records what has no doc comment, against the package that declares it.
  require(doc: Doc | null, node: ts.Node | undefined, name: string) {
    if (doc == null && node != null) {
      const owner = packageOf(node.getSourceFile().fileName);
      if (owner != null && isOwnFile(node.getSourceFile().fileName)) {
        this.missing.push({package: owner, name});
      }
    }
  }

  typeText(type: ts.Type, node?: ts.Node): string {
    return this.checker.typeToString(
      type,
      node,
      ts.TypeFormatFlags.NoTruncation |
        ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope |
        ts.TypeFormatFlags.WriteArrowStyleSignature,
    );
  }

  // A symbol's type text: its declaration's, or the checker's.
  symbolTypeText(symbol: ts.Symbol): TypeText {
    const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
    const typeNode =
      declaration != null &&
      (ts.isPropertySignature(declaration) ||
        ts.isPropertyDeclaration(declaration) ||
        ts.isParameter(declaration))
        ? declaration.type
        : undefined;
    if (typeNode != null) {
      return typeNodeText(typeNode);
    }
    const type = this.checker.getTypeOfSymbol(symbol);
    return {text: this.typeText(this.checker.getNonNullableType(type), declaration)};
  }

  // A type's props: those the workspace declares, each with its doc, and the
  // libraries' it takes, by the type that declares them, such as `TextProps`.
  //
  // A library's props are named by the type the declaration names, such as
  // `TextProps` in `Omit<TextProps, 'children'> & {…}`, where it names one,
  // rather than by the many types React Native's are declared in.
  props(
    type: ts.Type,
    owner: string,
    defaults: Map<string, string>,
    declared?: ts.Node,
  ): {props: Prop[]; inherits: Inherited[]} {
    const props: Prop[] = [];
    const inherits = new Map<string, Inherited>();
    const named = declared != null ? this.libraryTypes(declared, new Set()) : [];
    for (const symbol of this.checker.getPropertiesOfType(type)) {
      const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
      if (declaration == null) {
        continue;
      }
      const fileName = declaration.getSourceFile().fileName;
      if (!isOwnFile(fileName)) {
        // React's own, which every component takes.
        if (symbol.name === 'ref' || symbol.name === 'key') {
          continue;
        }
        const library = named.find(each => each.props.has(symbol.name));
        if (library != null) {
          inherits.set(`${library.from}:${library.name}`, {name: library.name, from: library.from});
          continue;
        }
        const from = libraryOf(fileName);
        const declaringType = ts.findAncestor(
          declaration,
          node =>
            ts.isInterfaceDeclaration(node) ||
            ts.isTypeAliasDeclaration(node) ||
            ts.isClassDeclaration(node),
        ) as ts.InterfaceDeclaration | ts.TypeAliasDeclaration | ts.ClassDeclaration | undefined;
        const name = declaringType?.name?.text ?? symbol.name;
        inherits.set(`${from}:${name}`, {name, from});
        continue;
      }
      const name = `${owner}.${symbol.name}`;
      const doc = this.doc(declaration, name);
      this.require(doc, declaration, name);
      const {text, default: typeDefault} = this.symbolTypeText(symbol);
      props.push({
        name: symbol.name,
        type: text,
        optional: (symbol.flags & ts.SymbolFlags.Optional) !== 0,
        default: doc?.default ?? defaults.get(symbol.name) ?? typeDefault,
        doc,
      });
    }
    return {props, inherits: [...inherits.values()]};
  }

  // The libraries' types a declared type takes props from, through the
  // workspace's own types, `Omit`, `Pick` and intersections, with their props.
  libraryTypes(
    node: ts.Node,
    seen: Set<ts.Node>,
  ): {name: string; from: string; props: Set<string>}[] {
    if (seen.has(node)) {
      return [];
    }
    seen.add(node);
    if (ts.isInterfaceDeclaration(node)) {
      return (node.heritageClauses ?? []).flatMap(clause =>
        clause.types.flatMap(each => this.libraryTypes(each, seen)),
      );
    }
    if (ts.isTypeAliasDeclaration(node)) {
      return this.libraryTypes(node.type, seen);
    }
    if (ts.isIntersectionTypeNode(node) || ts.isUnionTypeNode(node)) {
      return node.types.flatMap(each => this.libraryTypes(each, seen));
    }
    if (ts.isParenthesizedTypeNode(node)) {
      return this.libraryTypes(node.type, seen);
    }
    if (!ts.isTypeReferenceNode(node) && !ts.isExpressionWithTypeArguments(node)) {
      return [];
    }
    const name = ts.isTypeReferenceNode(node) ? node.typeName : node.expression;
    let symbol = this.checker.getSymbolAtLocation(name);
    if (symbol != null && symbol.flags & ts.SymbolFlags.Alias) {
      symbol = this.checker.getAliasedSymbol(symbol);
    }
    const declaration = symbol?.declarations?.[0];
    if (symbol == null || declaration == null) {
      return [];
    }
    const fileName = declaration.getSourceFile().fileName;
    if (isOwnFile(fileName)) {
      return ts.isInterfaceDeclaration(declaration) || ts.isTypeAliasDeclaration(declaration)
        ? this.libraryTypes(declaration, seen)
        : [];
    }
    const [first] = node.typeArguments ?? [];
    if (['Omit', 'Pick', 'Partial', 'Readonly', 'Required'].includes(symbol.name)) {
      return first != null ? this.libraryTypes(first, seen) : [];
    }
    const from = libraryOf(fileName);
    if (from !== 'react-native' && !from.startsWith('@react-navigation/')) {
      return [];
    }
    const type = this.checker.getTypeAtLocation(node);
    const props = new Set(this.checker.getPropertiesOfType(type).map(each => each.name));
    return [{name: symbol.name, from, props}];
  }

  // A signature's parameters, type parameters and return, with the docs of
  // `doc`'s tags.
  signature(
    signature: ts.Signature,
    name: string,
    doc: Doc | null,
    where: string,
    code?: string,
  ): Signature {
    const declaration = signature.getDeclaration() as ts.SignatureDeclaration | undefined;
    const documented = new Set<string>();
    const paramDoc = (param: string) => {
      documented.add(param);
      const text = doc?.params[param];
      return text == null ? null : {summary: text, body: '', examples: [], params: {}};
    };
    const parameters = signature.getParameters().map((symbol): Prop => {
      const parameter = symbol.valueDeclaration as ts.ParameterDeclaration | undefined;
      const optional =
        parameter != null &&
        (parameter.questionToken != null ||
          parameter.initializer != null ||
          parameter.dotDotDotToken != null);
      const paramName =
        parameter != null && !ts.isIdentifier(parameter.name)
          ? 'props'
          : (parameter?.dotDotDotToken != null ? '...' : '') + symbol.name;
      const text = parameter?.type
        ? typeNodeText(parameter.type).text
        : this.typeText(this.checker.getTypeOfSymbol(symbol), declaration);
      return {
        name: paramName,
        type: text,
        optional,
        default: parameter?.initializer?.getText(),
        doc: paramDoc(symbol.name),
      };
    });
    const typeParameters = (declaration?.typeParameters ?? []).map((parameter): Prop => ({
      name: parameter.name.text,
      type: parameter.constraint != null ? typeNodeText(parameter.constraint).text : 'unknown',
      optional: parameter.default != null,
      default: parameter.default != null ? typeNodeText(parameter.default).text : undefined,
      doc: paramDoc(parameter.name.text),
    }));
    for (const param of Object.keys(doc?.params ?? {})) {
      if (!documented.has(param)) {
        this.errors.push(`${where}: @param ${param} names no parameter`);
      }
    }
    const returnType = declaration?.type
      ? typeNodeText(declaration.type).text
      : this.typeText(signature.getReturnType(), declaration);
    return {
      code: code ?? this.signatureCode(signature, name),
      typeParameters,
      parameters,
      returns: {type: returnType, doc: doc?.returns},
    };
  }

  // A function's or method's signature as code, such as
  // `navigate(href: Href): void`.
  signatureCode(signature: ts.Signature, name: string, prefix = ''): string {
    const declaration = signature.getDeclaration() as ts.SignatureDeclaration | undefined;
    const typeParameters =
      declaration?.typeParameters != null && declaration.typeParameters.length > 0
        ? `<${declaration.typeParameters
            .map(parameter => parameter.getText().replace(/\s+/g, ' '))
            .join(', ')}>`
        : '';
    const parameters = signature
      .getParameters()
      .map(symbol => {
        const parameter = symbol.valueDeclaration as ts.ParameterDeclaration | undefined;
        const optional = parameter?.questionToken != null || parameter?.initializer != null;
        const rest = parameter?.dotDotDotToken != null ? '...' : '';
        const type = parameter?.type
          ? typeNodeText(parameter.type).text
          : this.typeText(this.checker.getTypeOfSymbol(symbol), declaration);
        const paramName =
          parameter != null && !ts.isIdentifier(parameter.name) ? 'props' : symbol.name;
        return `${rest}${paramName}${optional ? '?' : ''}: ${type}`;
      })
      .join(', ');
    const returns = declaration?.type
      ? typeNodeText(declaration.type).text
      : this.typeText(signature.getReturnType(), declaration);
    return `${prefix}${name}${typeParameters}(${parameters}): ${returns}`;
  }

  // An object's or class's members.
  members(type: ts.Type, owner: string, isStatic: boolean): Member[] {
    return this.checker
      .getPropertiesOfType(type)
      .filter(symbol => {
        const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
        if (declaration == null || symbol.name === 'prototype' || symbol.name.startsWith('#')) {
          return false;
        }
        const modifiers = ts.canHaveModifiers(declaration) ? ts.getModifiers(declaration) : [];
        return !modifiers?.some(
          modifier =>
            modifier.kind === ts.SyntaxKind.PrivateKeyword ||
            modifier.kind === ts.SyntaxKind.ProtectedKeyword,
        );
      })
      .map((symbol): Member => {
        const declaration = (symbol.valueDeclaration ?? symbol.declarations?.[0])!;
        const name = `${owner}.${symbol.name}`;
        const doc = this.doc(declaration, name);
        this.require(doc, declaration, name);
        const memberType = this.checker.getTypeOfSymbolAtLocation(symbol, declaration);
        const signatures = this.checker.getSignaturesOfType(
          this.checker.getNonNullableType(memberType),
          ts.SignatureKind.Call,
        );
        const isMethod =
          signatures.length > 0 &&
          !ts.isPropertySignature(declaration) &&
          !(ts.isPropertyDeclaration(declaration) && declaration.type != null);
        const prefix = isStatic ? `${owner}.` : '';
        return {
          name: symbol.name,
          static: isStatic,
          kind: isMethod ? 'method' : 'property',
          type: this.symbolTypeText(symbol).text,
          optional: (symbol.flags & ts.SymbolFlags.Optional) !== 0,
          signatures: isMethod
            ? signatures.map(signature =>
                this.signature(
                  signature,
                  symbol.name,
                  doc,
                  name,
                  this.signatureCode(signature, symbol.name, prefix),
                ),
              )
            : [],
          doc,
        };
      });
  }

  // The defaults a component's props destructuring gives, by prop.
  destructuredDefaults(declaration: ts.Node | undefined): Map<string, string> {
    const defaults = new Map<string, string>();
    let fn: ts.Node | undefined = declaration;
    if (fn != null && ts.isVariableDeclaration(fn)) {
      fn = fn.initializer;
    }
    if (
      fn == null ||
      !(ts.isFunctionDeclaration(fn) || ts.isArrowFunction(fn) || ts.isFunctionExpression(fn))
    ) {
      return defaults;
    }
    const pattern = fn.parameters[0]?.name;
    if (pattern != null && ts.isObjectBindingPattern(pattern)) {
      for (const element of pattern.elements) {
        if (element.initializer != null && element.dotDotDotToken == null) {
          const name = (element.propertyName ?? element.name).getText();
          defaults.set(name, element.initializer.getText());
        }
      }
    }
    return defaults;
  }

  // A component, from its props: its call signature's parameter.
  component(
    name: string,
    type: ts.Type,
    declaration: ts.Node | undefined,
    doc: Doc | null,
  ): Export {
    const [signature] = this.checker.getSignaturesOfType(type, ts.SignatureKind.Call);
    const [parameter] = signature.getParameters();
    const propsType =
      parameter != null
        ? this.checker.getTypeOfSymbolAtLocation(
            parameter,
            declaration ?? parameter.valueDeclaration!,
          )
        : undefined;
    const {props, inherits} =
      propsType != null
        ? this.props(
            propsType,
            name,
            this.destructuredDefaults(declaration),
            this.declaredProps(type, parameter),
          )
        : {props: [], inherits: []};
    // Its static components, such as `Stack.Screen`.
    const statics = this.checker
      .getPropertiesOfType(type)
      .filter(symbol => isPascalCase(symbol.name))
      .flatMap(symbol => {
        const staticDeclaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
        const staticType = this.checker.getTypeOfSymbol(symbol);
        if (this.checker.getSignaturesOfType(staticType, ts.SignatureKind.Call).length === 0) {
          return [];
        }
        const staticName = `${name}.${symbol.name}`;
        // Assigned as `Card.Item = CardItem`, it's documented where it's
        // declared.
        const valueDeclaration = staticType.symbol?.valueDeclaration;
        const documented =
          valueDeclaration != null && ts.isFunctionDeclaration(valueDeclaration)
            ? valueDeclaration
            : staticDeclaration;
        const staticDoc = this.doc(documented, staticName);
        this.require(staticDoc, documented, staticName);
        return [this.component(staticName, staticType, documented, staticDoc)];
      });
    return {kind: 'component', name, doc, props, inherits, statics};
  }

  // The declaration of a component's props: its parameter's type, or the
  // props a codegen component's `HostComponent` is of.
  declaredProps(type: ts.Type, parameter: ts.Symbol | undefined): ts.Node | undefined {
    if (type.aliasSymbol?.name === 'HostComponent' && type.aliasTypeArguments?.length === 1) {
      return type.aliasTypeArguments[0].symbol?.declarations?.[0];
    }
    const declaration = parameter?.valueDeclaration;
    return declaration != null && ts.isParameter(declaration) ? declaration.type : undefined;
  }

  // Whether a callable type is a component: it takes one object, its props,
  // or none, and returns what React renders.
  isComponentType(type: ts.Type): boolean {
    const signatures = this.checker.getSignaturesOfType(type, ts.SignatureKind.Call);
    if (signatures.length !== 1) {
      return false;
    }
    const [signature] = signatures;
    if (signature.getParameters().length > 1) {
      return false;
    }
    const returns = this.typeText(signature.getReturnType());
    return /\b(Element|ReactNode|ReactElement|null)\b/.test(returns);
  }

  // A type alias's or interface's declaration, without its comments, as one
  // line when it's short.
  declarationText(declaration: ts.TypeAliasDeclaration | ts.InterfaceDeclaration): string {
    const printer = ts.createPrinter({removeComments: true});
    const text = printer.printNode(
      ts.EmitHint.Unspecified,
      declaration,
      declaration.getSourceFile(),
    );
    const written = text
      .trim()
      .replace(/^export (default )?/, '')
      .replace(/;$/, '')
      // Indented as the docs' code is.
      .replace(/^((?: {4})+)/gm, indent => ' '.repeat(indent.length / 2));
    // On one line, when it's short.
    const line = written
      .replace(/\s*\n\s*/g, ' ')
      .replace(/([[{(]) /g, '$1')
      .replace(/ ([\]})])/g, '$1')
      .replace(/;([}\]])/g, '$1');
    return line.length <= 80 ? line : written;
  }

  type(name: string, symbol: ts.Symbol, doc: Doc | null): Export {
    const declaration = symbol.declarations!.find(
      each => ts.isTypeAliasDeclaration(each) || ts.isInterfaceDeclaration(each),
    ) as ts.TypeAliasDeclaration | ts.InterfaceDeclaration;
    const type = this.checker.getDeclaredTypeOfSymbol(symbol);
    // An array or a tuple, as `MenuItem[]`, is its declaration.
    const isObject =
      (type.flags & ts.TypeFlags.Object) !== 0 &&
      !this.checker.isArrayType(type) &&
      !this.checker.isTupleType(type) &&
      this.checker.getSignaturesOfType(type, ts.SignatureKind.Call).length === 0 &&
      this.checker.getPropertiesOfType(type).length > 0;
    // Or a union of objects, as React Navigation's navigator props are: the
    // fields they all have. A union with an array, as a statement's
    // parameters, is its declaration.
    const isObjects =
      type.isUnion() &&
      type.types.every(
        each =>
          (each.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)) !== 0 &&
          !this.checker.isArrayType(each) &&
          !this.checker.isTupleType(each),
      );
    if (isObject || isObjects || (type.flags & ts.TypeFlags.Intersection) !== 0) {
      const {props, inherits} = this.props(type, name, new Map(), declaration);
      return {kind: 'type', name, doc, declaration: null, fields: props, inherits};
    }
    // A function with properties, as a component with statics, is its
    // declaration, then its properties.
    const isCallable =
      (type.flags & ts.TypeFlags.Object) !== 0 &&
      this.checker.getSignaturesOfType(type, ts.SignatureKind.Call).length > 0 &&
      this.checker.getPropertiesOfType(type).length > 0;
    return {
      kind: 'type',
      name,
      doc,
      // A declaration made of the package's types that apps can't name, such
      // as how routes type an href, says nothing to them: its doc comment
      // does.
      declaration: this.namesPrivateTypes(declaration) ? null : this.declarationText(declaration),
      fields: isCallable ? this.props(type, name, new Map(), declaration).props : [],
      inherits: [],
    };
  }

  // Whether a declaration names a type of the workspace's that the package
  // doesn't export.
  namesPrivateTypes(declaration: ts.Node): boolean {
    let found = false;
    const visit = (node: ts.Node) => {
      if (found) {
        return;
      }
      if (ts.isTypeReferenceNode(node)) {
        let symbol = this.checker.getSymbolAtLocation(node.typeName);
        if (symbol != null && symbol.flags & ts.SymbolFlags.Alias) {
          symbol = this.checker.getAliasedSymbol(symbol);
        }
        const target = symbol?.declarations?.[0];
        if (
          symbol != null &&
          target != null &&
          !(symbol.flags & ts.SymbolFlags.TypeParameter) &&
          isOwnFile(target.getSourceFile().fileName) &&
          !this.exported.has(symbol)
        ) {
          found = true;
          return;
        }
      }
      node.forEachChild(visit);
    };
    declaration.forEachChild(visit);
    return found;
  }

  // An export of the entry point, by the name it's exported as.
  export(name: string, exported: ts.Symbol): Export {
    const symbol =
      exported.flags & ts.SymbolFlags.Alias ? this.checker.getAliasedSymbol(exported) : exported;
    const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
    if (declaration == null) {
      throw new Error(`${name} has no declaration`);
    }
    const fileName = declaration.getSourceFile().fileName;
    if (!isOwnFile(fileName)) {
      // The library the entry point exports it from.
      const specifier = exported.declarations?.find(ts.isExportSpecifier);
      const module = specifier?.parent.parent.moduleSpecifier;
      const from =
        module != null && ts.isStringLiteral(module) && !module.text.startsWith('.')
          ? module.text
          : libraryOf(fileName);
      return {kind: 'external', name, doc: null, from};
    }
    const doc = this.doc(declaration, name);
    this.require(doc, declaration, name);
    if (symbol.flags & ts.SymbolFlags.Class) {
      const classType = this.checker.getTypeOfSymbol(symbol);
      const instanceType = this.checker.getDeclaredTypeOfSymbol(symbol);
      const constructorDeclaration = (declaration as ts.ClassDeclaration).members.find(
        ts.isConstructorDeclaration,
      );
      const ownConstructorDoc = this.doc(constructorDeclaration, `${name}.constructor`);
      const constructorDoc = ownConstructorDoc ?? doc;
      return {
        kind: 'class',
        name,
        doc,
        constructorDoc: ownConstructorDoc,
        // A private constructor, as a class of statics has, is no API.
        constructors: (constructorDeclaration != null &&
        ts.getCombinedModifierFlags(constructorDeclaration) & ts.ModifierFlags.Private
          ? []
          : this.checker.getSignaturesOfType(classType, ts.SignatureKind.Construct)
        ).map(signature =>
          this.signature(
            signature,
            name,
            constructorDoc,
            `${name}.constructor`,
            this.signatureCode(signature, name, 'new '),
          ),
        ),
        members: [
          ...this.members(classType, name, true),
          ...this.members(instanceType, name, false),
        ],
      };
    }
    if (symbol.flags & (ts.SymbolFlags.TypeAlias | ts.SymbolFlags.Interface)) {
      return this.type(name, symbol, doc);
    }
    const type = this.checker.getTypeOfSymbolAtLocation(symbol, declaration);
    const signatures = this.checker.getSignaturesOfType(type, ts.SignatureKind.Call);
    if (isPascalCase(name) && this.isComponentType(type)) {
      return this.component(name, type, declaration, doc);
    }
    if (signatures.length > 0) {
      return {
        kind: isHookName(name) ? 'hook' : 'function',
        name,
        doc,
        signatures: signatures.map(signature =>
          this.signature(
            signature,
            name,
            doc,
            name,
            this.signatureCode(signature, name, 'function '),
          ),
        ),
      };
    }
    return {
      kind: 'object',
      name,
      doc,
      type: this.typeText(type, declaration),
      members: this.members(type, name, false),
    };
  }

  package(name: string, entry: string, omit?: string): Package {
    const sourceFile = this.program.getSourceFile(entry);
    if (sourceFile == null) {
      throw new Error(`${name}'s entry point, ${entry}, isn't in the program`);
    }
    this.missing = [];
    this.errors = [];
    const module = this.checker.getSymbolAtLocation(sourceFile)!;
    this.exported = new Set(
      this.checker
        .getExportsOfModule(module)
        .map(symbol =>
          symbol.flags & ts.SymbolFlags.Alias ? this.checker.getAliasedSymbol(symbol) : symbol,
        ),
    );
    const root = path.dirname(this.packageJsonOf(entry));
    const omitted = omit != null ? path.join(root, omit) : null;
    const exports = this.checker
      .getExportsOfModule(module)
      .filter(symbol => {
        const declaration = (
          symbol.flags & ts.SymbolFlags.Alias ? this.checker.getAliasedSymbol(symbol) : symbol
        ).declarations?.[0];
        return omitted == null || declaration?.getSourceFile().fileName !== omitted;
      })
      .map(symbol => this.export(symbol.name, symbol));
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    return {
      name,
      entry,
      summary: manifest.description ?? '',
      exports,
      missing: this.missing.filter(each => each.package === name),
      errors: this.errors,
    };
  }

  packageJsonOf(fileName: string): string {
    let directory = path.dirname(fileName);
    while (!fs.existsSync(path.join(directory, 'package.json'))) {
      directory = path.dirname(directory);
    }
    return path.join(directory, 'package.json');
  }
}

// Reads the packages' API, each from its entry point: a file, or a package's
// name, which resolves as an app's import does. What a package's `omit`
// module, relative to the package, declares is left out.
export function extract(packages: {name: string; entry?: string; omit?: string}[]): Package[] {
  const options = appOptions();
  const entries = packages.map(({name, entry}) => {
    if (entry != null) {
      return path.resolve(entry);
    }
    const resolved = ts.resolveModuleName(
      name,
      path.join(REPOSITORY, 'apps/website/package.json'),
      options,
      ts.sys,
    ).resolvedModule;
    if (resolved == null) {
      throw new Error(`Can't resolve ${name}`);
    }
    return fs.realpathSync(resolved.resolvedFileName);
  });
  const program = ts.createProgram(entries, options);
  const extractor = new Extractor(program);
  return packages.map(({name, omit}, index) => extractor.package(name, entries[index], omit));
}
