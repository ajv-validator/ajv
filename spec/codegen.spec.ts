import {
  CodeGen,
  CodeGenOptions,
  Scope,
  ScopeStore,
  ValueScope,
  _,
  str,
  strConcat,
  nil,
  not,
  and,
  Code,
  Name,
} from "../dist/compile/codegen"
import * as assert from "assert"

describe("code generation", () => {
  describe("Name", () => {
    it("throws if non-identifier is passed", () => {
      assert.throws(() => new Name("1x"), /name must be a valid identifier/)
      assert.throws(() => new Name("-x"), /name must be a valid identifier/)
      new Name("x")
    })

    it("returns false from emptyStr", () => {
      assert.strictEqual(new Name("x").emptyStr(), false)
    })
  })

  describe("emptyStr", () => {
    it("checks empty string", () => {
      assert.strictEqual(nil.toString(), "")
      assert.strictEqual(nil.emptyStr(), true)
      assert.strictEqual(_`""`.emptyStr(), true)
      assert.strictEqual(_`"foo"`.emptyStr(), false)
    })
  })

  describe("_ tagged template", () => {
    it("quotes strings", () => {
      const x = new Name("x")
      const s = "foo"
      const code = _`${x} = ${s}`
      assertEqual(code, 'x = "foo"')
    })

    it("interpolates Code, numbers, booleans and nulls without quotes", () => {
      const x: Name = new Name("x")
      const expr: Code = _`${true} ? ${1} : ${2}`
      const code: Code = _`${x} = ${expr}; x = ${null}`
      assertEqual(code, "x = true ? 1 : 2; x = null")
    })
  })

  describe("str tagged template", () => {
    it("quotes plain strings", () => {
      const code: Code = str`foo`
      assertEqual(code, '"foo"')
    })

    it("merges strings", () => {
      const x = "-"
      assertEqual(str`${x}foo${x}bar${x}`, '"-foo-bar-"')
    })

    it("creates string expressions with Code", () => {
      const x = new Name("x")
      assertEqual(str`${x}foo${x}bar${x}`, 'x+"foo"+x+"bar"+x')
      assertEqual(str`foo${x}${x}bar${x}`, '"foo"+x+x+"bar"+x')
    })

    it("connects string expressions removing unnecessary additions", () => {
      const x = _`"foo" + ${new Name("x")} + "bar"`
      assertEqual(str`start ${x} end`, '"start foo" + x + "bar end"')
    })

    it("connects strings with numbers, booleans and nulls removing unnecessary additions", () => {
      assertEqual(str`foo ${1} ${true} ${null} bar`, '"foo 1 true null bar"')
      assertEqual(str`${1} bar`, '"1 bar"')
    })

    it("concatenates string expressions skipping empty strings", () => {
      assertEqual(strConcat(nil, str`foo`), '"foo"')
      assertEqual(strConcat(str`foo`, nil), '"foo"')
    })

    it("preserves code", () => {
      const data = new Name("data")
      const code = _`${data}.replace(/~/g, "~0")`
      assertEqual(str`/${code}`, '"/"+data.replace(/~/g, "~0")')
      assertEqual(str`/${code}/`, '"/"+data.replace(/~/g, "~0")+"/"')
    })
  })

  describe("CodeGen", () => {
    let gen: CodeGen

    beforeEach(() => {
      gen = getGen()
    })

    describe("name declarations", () => {
      it("declares const", () => {
        const x = gen.const("x", 1)
        assert(x instanceof Name)
        assertEqual(gen, "const x0 = 1;")
      })

      it("declares and assigns let", () => {
        gen.let("x", 1)
        assertEqual(gen, "let x0 = 1;")
      })

      it("declares let", () => {
        gen.let("x")
        assertEqual(gen, "let x0;")
      })

      it("declares and assigns var", () => {
        gen.var("x", 1)
        assertEqual(gen, "var x0 = 1;")
      })

      it("adds code", () => {
        const x = "hello"
        gen.code(_`console.log(${x})`)
        gen.code(() => gen.code(_`console.log(${2})`))
        assertEqual(gen, 'console.log("hello");console.log(2);')
      })

      it("returns code for object literal", () => {
        const bar = new Name("bar")
        const code = gen.object(
          [new Name("foo"), 1],
          [bar, bar],
          [new Name("baz"), str`hello`],
          [new Name("bool"), true]
        )
        assertEqual(code, '{foo:1,bar,baz:"hello",bool:true}')
      })

      it("returns code for object literal with string keys", () => {
        const bar = new Name("bar")
        const object = (g: CodeGen): Code =>
          g.object([bar, bar], ["foo-bar", 1], ["__proto__", 2], ["baz", "baz"])
        assertEqual(object(gen), '{bar,"foo-bar":1,"__proto__":2,"baz":"baz"}')
        assertEqual(object(getGen({es5: true})), '{bar:bar,"foo-bar":1,"__proto__":2,"baz":"baz"}')
      })
    })

    describe("`if` statement", () => {
      const x = new Name("x")
      const num = 0

      it("renders if/else if/else clauses", () => {
        gen.if(_`${x} > ${num}`)
        log("greater")
        gen.elseIf(_`${x} < ${num}`)
        log("smaller")
        gen.else()
        log("equal")
        gen.endIf()
        gen.optimize()
        assertEqual(
          gen,
          'if(x > 0){console.log("greater");}else if(x < 0){console.log("smaller");}else {console.log("equal");}'
        )
      })

      it("renders `if` statement with `then` and `else` blocks", () => {
        gen.if(
          _`${x} > ${num}`,
          () => log("greater"),
          () => log("smaller or equal")
        )
        gen.optimize()
        assertEqual(
          gen,
          'if(x > 0){console.log("greater");}else {console.log("smaller or equal");}'
        )
      })

      it("renders `if` statement with `then` block", () => {
        gen.if(_`${x} > ${num}`, () => log("greater"))
        assertEqual(gen, 'if(x > 0){console.log("greater");}')
      })

      it("throws exception if `else` block is used without `then` block", () => {
        assert.throws(
          () => gen.if(_`${x} > ${num}`, undefined, () => log("smaller or equal")),
          /"else" body without "then" body/
        )
      })

      it("throws exception if `else` clause is used without `if`", () => {
        assert.throws(() => gen.else(), /"else" without "if"/)
      })

      it("throws exception if `else` clause is used in another block", () => {
        gen.func(new Name("f"))
        assert.throws(() => gen.else(), /"else" without "if"/)
      })

      it("throws exception if `elseIf` clause is used without `if`", () => {
        assert.throws(() => gen.elseIf(_`${x} > ${num}`), /"else" without "if"/)
      })

      it("throws exception if `elseIf` clause is used in another block", () => {
        gen.func(new Name("f"))
        assert.throws(() => gen.elseIf(_`${x} > ${num}`), /"else" without "if"/)
      })

      it("throws exception if `endIf` clause is used without `if`", () => {
        assert.throws(() => gen.endIf(), /not in block "if\/else"/)
      })

      it("throws exception if `endIf` clause is used in another block", () => {
        gen.func(new Name("f"))
        assert.throws(() => gen.endIf(), /not in block "if\/else"/)
      })

      it("renders `if` with negated condition", () => {
        const gt = gen.const("gt", _`${x} > ${num}`)
        gen.if(not(gt), () => log("smaller or equal"))
        assertEqual(gen, 'const gt0 = x > 0;if(!gt0){console.log("smaller or equal");}')
      })

      it("throws exception if `else if` is used after `else`", () => {
        gen.if(_`${x} > ${num}`)
        log("greater")
        gen.else()
        log("smaller or equal")
        assert.throws(() => gen.elseIf(_`${x} < ${num}`), /"else" without "if"/)
      })

      const nestedIfCode =
        'if(x > 0){console.log("greater");}else {if(x < 0){console.log("smaller");}else {console.log("equal");}}'

      it("renders nested if statements", () => {
        gen.if(
          _`${x} > ${num}`,
          () => log("greater"),
          () =>
            gen.if(
              _`${x} < ${num}`,
              () => log("smaller"),
              () => log("equal")
            )
        )
        gen.optimize()
        assertEqual(gen, nestedIfCode)
      })

      it("renders nested if statement with block/endBlock", () => {
        gen.block()
        gen.if(_`${x} > ${num}`)
        log("greater")
        gen.else().if(_`${x} < ${num}`)
        log("smaller")
        gen.else()
        log("equal")
        gen.endBlock()
        gen.optimize()
        assertEqual(gen, nestedIfCode)
      })

      it("renders nested if statement with block callback-style", () => {
        gen.block(() => {
          gen.if(_`${x} > ${num}`)
          log("greater")
          gen.else().if(_`${x} < ${num}`)
          log("smaller")
          gen.else()
          log("equal")
        })
        gen.optimize()
        assertEqual(gen, nestedIfCode)
      })

      function log(comparison: string): void {
        gen.code(_`console.log(${comparison})`)
      }
    })

    describe("for statement", () => {
      const xs = new Name("xs")

      it("renders `for` for a range", () => {
        gen.forRange("i", 0, 5, (i: Name) => gen.code(_`console.log(${xs}[${i}])`))
        gen.optimize()
        assertEqual(gen, "for(let i0=0; i0<5; i0++){console.log(xs[i0]);}")
      })

      it("renders `for-of` statement", () => {
        gen.forOf("x", xs, (x: Name) => gen.code(_`console.log(${x})`))
        gen.optimize()
        assertEqual(gen, "for(const x0 of xs){console.log(x0);}")
      })

      it("renders `for-of` as for with `es5` option", () => {
        const _gen = getGen({es5: true})
        _gen.forOf("x", xs, (x: Name) => _gen.code(_`console.log(${x})`))
        _gen.optimize()
        assertEqual(_gen, "for(var _i0=0; _i0<xs.length; _i0++){var x0 = xs[_i0];console.log(x0);}")
      })

      it("renders `for-in` statement", () => {
        gen.forIn("x", xs, (x: Name) => gen.code(_`console.log(${x})`))
        gen.optimize()
        assertEqual(gen, "for(const x0 in xs){console.log(x0);}")
      })

      it("renders `for-in` skipping inherited properties with `ownProperties` option", () => {
        const _gen = getGen({ownProperties: true})
        _gen.forIn("x", xs, (x: Name) => _gen.code(_`console.log(${x})`))
        _gen.optimize()
        assertEqual(_gen, "for(const x0 in xs){if(!func0.call(xs, x0)){continue;}console.log(x0);}")
      })

      it("renders `for-in` statement with `var` with `ownProperties` and `es5` options", () => {
        const _gen = getGen({ownProperties: true, es5: true})
        _gen.forIn("x", xs, (x: Name) => _gen.code(_`console.log(${x})`))
        _gen.optimize()
        assertEqual(_gen, "for(var x0 in xs){if(!func0.call(xs, x0)){continue;}console.log(x0);}")
      })

      const nestendFor =
        "let i0 = arr0.length;let j0;outer0:for(;i0--;){for(j0=i0;j0--;){if(arr0[i0] === arr0[j0]){break outer0;}}}"

      it("renders generic clause `for` with `label` and `break` in self-balancing block", () => {
        const outer = gen.name("outer")
        const arr = gen.name("arr")
        const i = gen.let("i", _`${arr}.length`)
        const j = gen.let("j")
        gen
          .block()
          .label(outer)
          .for(_`;${i}--;`)
          .for(_`${j}=${i};${j}--;`)
          .if(_`${arr}[${i}] === ${arr}[${j}]`)
          .break(outer)
          .endBlock()
        gen.optimize()
        assertEqual(gen, nestendFor)
      })

      it("renders generic statement `for` with `label` and `break`", () => {
        const outer = gen.name("outer")
        const arr = gen.name("arr")
        const i = gen.let("i", _`${arr}.length`)
        const j = gen.let("j")
        gen
          .label(outer)
          .for(_`;${i}--;`, () =>
            gen.for(_`${j}=${i};${j}--;`, () =>
              gen.if(_`${arr}[${i}] === ${arr}[${j}]`, () => gen.break(outer))
            )
          )
        gen.optimize()
        assertEqual(gen, nestendFor)
      })
    })

    describe("function definition", () => {
      it("renders function with `return` and `try` statements", () => {
        const inverse = new Name("inverse")
        const x = gen.name("x")
        gen
          .func(inverse, x)
          .try(
            () => gen.return(_`1/${x}`),
            (e) => gen.code(_`console.error(${str`dividing ${x} by 0`})`).throw(e)
          )
          .endFunc()
        gen.optimize()
        assertEqual(
          gen,
          'function inverse(x0){try{return 1/x0;}catch(e0){console.error("dividing "+x0+" by 0");throw e0;}}'
        )
      })
    })

    describe("block errors", () => {
      it("throws exception if `return` does not add one node", () => {
        assert.throws(() => gen.return(() => {}), /CodeGen: "return" should have one node/)
      })

      it("throws exception if `try` has neither `catch` nor `finally`", () => {
        assert.throws(() => gen.try(_`log()`), /CodeGen: "try" without "catch" and "finally"/)
      })

      it("throws exception if `endBlock` is used outside of block", () => {
        assert.throws(() => gen.endBlock(), /CodeGen: not in self-balancing block/)
      })

      it("throws exception if block has wrong number of nodes", () => {
        assert.throws(() => gen.block(() => {}, 1), /CodeGen: wrong number of nodes: 0 vs 1/)
      })

      it("throws exception if `endFunc` is used outside of function", () => {
        assert.throws(() => gen.endFunc(), /CodeGen: not in block "func"/)
      })
    })

    describe("`try` statement", () => {
      it("should render `try/catch/finally`", () => {
        gen.try(_`log("try")`, (e) => gen.code(_`log(${e})`), _`log("fin")`)
        gen.optimize()
        assertEqual(gen, 'try{log("try");}catch(e0){log(e0);}finally{log("fin");}')
      })

      it("should render `try/finally`", () => {
        gen.try(_`log("try")`, undefined, _`log("fin")`)
        gen.optimize()
        assertEqual(gen, 'try{log("try");}finally{log("fin");}')
      })
    })

    describe("code optimization", () => {
      const valid = new Name("valid")

      it("should remove empty `if`", () => {
        gen.if(valid).endIf()
        assertEqual(gen, "if(valid){}")
        gen.optimize()
        assertEqual(gen, "")
      })

      it("should remove empty `else`", () => {
        gen
          .if(valid)
          .code(_`log("if")`)
          .else()
          .endIf()
        assertEqual(gen, 'if(valid){log("if");}else {}')
        gen.optimize()
        assertEqual(gen, 'if(valid){log("if");}')
      })

      it("should remove `else` from always valid `if` condition", () => {
        gen
          .if(true)
          .code(_`log("if")`)
          .else()
          .code(_`log("else")`)
          .endIf()
        assertEqual(gen, 'if(true){log("if");}else {log("else");}')
        gen.optimize()
        assertEqual(gen, 'log("if");')
      })

      it("should remove `if` from always invalid `if` condition", () => {
        gen
          .if(false)
          .code(_`log("if")`)
          .else()
          .code(_`log("else")`)
          .endIf()
        assertEqual(gen, 'if(false){log("if");}else {log("else");}')
        gen.optimize()
        assertEqual(gen, 'log("else");')
      })

      it("should remove empty `if` and keep `else`", () => {
        gen
          .if(valid)
          .else()
          .code(_`log("else")`)
          .endIf()
        assertEqual(gen, 'if(valid){}else {log("else");}')
        gen.optimize()
        assertEqual(gen, 'if(!valid){log("else");}')
      })

      it("should remove empty code", () => {
        gen.code(_``)
        assertEqual(gen, ";")
        gen.optimize()
        assertEqual(gen, "")
      })

      it("should replace `else if (true)` with `else`", () => {
        gen
          .if(valid)
          .code(_`log("if")`)
          .elseIf(true)
          .code(_`log("else")`)
          .endIf()
        assertEqual(gen, 'if(valid){log("if");}else if(true){log("else");}')
        gen.optimize()
        assertEqual(gen, 'if(valid){log("if");}else {log("else");}')
      })

      it("should remove `for` with unused names only", () => {
        gen.for(_`;;`, () => {
          gen.const("x", 1)
        })
        assertEqual(gen, "for(;;){const x0 = 1;}")
        gen.optimize()
        assertEqual(gen, "")
      })

      it("should remove empty `for`", () => {
        gen.for(_`const x of xs`).endFor()
        assertEqual(gen, "for(const x of xs){}")
        gen.optimize()
        assertEqual(gen, "")
      })

      it("should remove unused names", () => {
        gen.const("x", 0)
        assertEqual(gen, "const x0 = 0;")
        gen.optimize()
        assertEqual(gen, "")
      })

      it("should remove names used in removed branches", () => {
        const x = gen.const("x", 0)
        gen.if(_`${x} === 0`).endIf()
        assertEqual(gen, "const x0 = 0;if(x0 === 0){}")
        gen.optimize()
        assertEqual(gen, "")
      })

      it('should replace names with "constant" expressions if used only once', () => {
        const data = new Name("data")
        const x = gen.const("x", _`${data}.prop`, true) // true means that the expression `data.prop` is "constant"
        gen
          .if(_`${x} === 0`)
          .code(_`log()`)
          .endIf()
        assertEqual(gen, "const x0 = data.prop;if(x0 === 0){log();}")
        gen.optimize()
        assertEqual(gen, "if(data.prop === 0){log();}")
      })

      it('should parenthesize inlined "constant" expressions when negated', () => {
        const data = new Name("data")
        const ok = gen.const("ok", _`${data} % 3 !== 0`, true)
        gen
          .if(not(ok))
          .code(_`log()`)
          .endIf()
        assertEqual(gen, "const ok0 = data % 3 !== 0;if(!ok0){log();}")
        gen.optimize()
        assertEqual(gen, "if(!(data % 3 !== 0)){log();}")
      })

      it('should parenthesize compound and negative "constant" expressions only when needed', () => {
        const a = gen.const("a", _`${valid} || 0`, true)
        const p = gen.const("p", _`${valid}["a-b"][0]`, true)
        gen.if(and(a, not(p), _`${valid} === -${gen.const("n", -1, true)}`), _`log()`)
        gen.optimize()
        assertEqual(gen, 'if(((valid || 0) && (!valid["a-b"][0])) && (valid === -(-1))){log();}')
      })

      it("should inline `nil` constants without empty parentheses", () => {
        const x = gen.const("x", nil, true)
        gen.code(_`f(${x})`)
        gen.optimize()
        assertEqual(gen, "f();")

        const gen2 = getGen()
        const y = gen2.const("y", nil, true)
        gen2.code(_`${y}`)
        gen2.optimize(2)
        assertEqual(gen2, "")
      })

      it("should not parenthesize inlined constants in delimited slots", () => {
        const data = new Name("data")
        const schema = new Name("schema")
        const args1 = gen.const("args", _`${data}, ${schema}`, true)
        const args2 = gen.const("args", _`${data}, ${schema}`, true)
        const n = gen.const("n", -1, true)
        gen.code(_`f(${args1})`)
        gen.code(_`f(1, ${args2})`)
        gen.code(_`f(${n})`)
        gen.optimize()
        assertEqual(gen, "f(data, schema);f(1, data, schema);f(-1);")
      })

      it("should parenthesize negated compound expressions containing commas", () => {
        const data = new Name("data")
        const schema = new Name("schema")
        const rx = gen.const("rx", _`/a,b/.test(${data}) || ${valid}`, true)
        const call = gen.const("call", _`f(${data}, ${schema})`, true)
        gen.if(not(rx), _`log()`).if(not(call), _`log()`)
        gen.optimize()
        assertEqual(gen, "if(!(/a,b/.test(data) || valid)){log();}if(!(f(data, schema))){log();}")
      })
    })
  })

  describe("external scope", () => {
    let gen: CodeGen
    let scope: ScopeStore

    beforeEach(() => {
      scope = {}
      gen = new CodeGen(new ValueScope({scope}))
    })

    it("defines and renders value references and values code", () => {
      gen.scopeValue("val", {ref: 1, code: _`1`})
      assert.deepEqual(gen.getScopeValue("val", 1)?.value, {
        ref: 1,
        code: _`1`,
      })
      assertEqual(gen.scopeRefs(new Name("scope")), "const val0 = scope.val[0];")
      assertEqual(gen.scopeCode(), "const val0 = 1;")
    })

    it("renders references and code of all values by default", () => {
      const valueScope = new ValueScope({scope})
      valueScope.value("val", {ref: 1, code: _`1`})
      assertEqual(valueScope.scopeRefs(new Name("scope")), "const val0 = scope.val[0];")
      assertEqual(valueScope.scopeCode(), "const val0 = 1;")
      assertEqual(valueScope.scopeCode({val: undefined}), "")
    })

    it("renders references and code of many values in the order they were added", () => {
      const valueScope = new ValueScope({scope})
      const indexes = Array.from({length: 100}, (_x, i) => i)
      for (const i of indexes) valueScope.value("val", {ref: i, key: `k${i}`, code: _`${i}`})
      assertEqual(
        valueScope.scopeRefs(new Name("scope")),
        indexes.map((i) => `const val${i} = scope.val[${i}];`).join("")
      )
      assertEqual(valueScope.scopeCode(), indexes.map((i) => `const val${i} = ${i};`).join(""))
    })

    it("throws exception for names without values", () => {
      const valueScope = new ValueScope({scope})
      const values = {val: new Set([valueScope.name("val")])}
      assert.throws(() => valueScope.scopeRefs(new Name("scope"), values), /has no value/)
      assert.throws(() => valueScope.scopeCode(values), /has no value/)
    })

    it("throws exception for values without code", () => {
      const valueScope = new ValueScope({scope})
      valueScope.value("val", {ref: 1})
      assert.throws(() => valueScope.scopeCode(), /CodeGen: "code" for val0 not defined/)
    })

    it("throws exception for values without reference", () => {
      assert.throws(() => gen.scopeValue("val", {ref: undefined}), /ref must be passed in value/)
    })

    it("returns undefined for unknown prefix", () => {
      assert.strictEqual(gen.getScopeValue("unknown", 1), undefined)
    })

    it("throws exception for names with prefixes of external scope", () => {
      gen = new CodeGen(new ValueScope({scope, prefixes: new Set(["val"])}))
      assert.throws(() => gen.name("val"), /CodeGen: prefix "val" is not allowed in this scope/)
    })
  })

  describe("Scope", () => {
    it("creates names without options", () => {
      assert.strictEqual(new Scope().name("x").toString(), "x0")
    })
  })
})

function assertEqual(code: Code | CodeGen, s: string): void {
  assert.strictEqual(code.toString(), s)
}

function getGen(opts?: CodeGenOptions): CodeGen {
  return new CodeGen(new ValueScope({scope: {}}), opts)
}
