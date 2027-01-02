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
  Code,
  Name,
} from "../dist/compile/codegen"
import {_Code} from "../dist/compile/codegen/code"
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

      describe("block with many nested if statements", () => {
        const COUNT = 900

        it("renders labeled block instead of nested statements", () => {
          gen.block()
          for (let i = 0; i < COUNT; i++) gen.if(_`${x} > ${i}`).code(_`${x}--`)
          gen.endBlock()
          const code = gen.toString()
          assert(
            code.startsWith(
              "_block0:{if(!(x > 0)){break _block0;}x--;if(!(x > 1)){break _block0;}x--;"
            )
          )
          assert(code.endsWith(`if(!(x > ${COUNT - 1})){break _block0;}x--;}`))
        })

        it("renders labeled block only above the limit", () => {
          const render = (count: number): string => {
            const g = getGen()
            g.block()
            for (let i = 0; i < count; i++) g.if(_`${x} > ${i}`).code(_`${x}--`)
            return g.endBlock().toString()
          }
          assert(render(800).startsWith("if(x > 0){x--;if(x > 1){"))
          assert(render(801).startsWith("_block0:{"))
        })

        // the same statements with and without block, all branches change `x`
        const build: Record<string, (g: CodeGen, i: number) => unknown> = {
          if: (g, i) => g.if(_`${x} % 7 !== ${i % 9}`).code(_`${x} += 3`),
          else: (g, i) =>
            g
              .if(_`${x} % 5 === ${i % 5}`)
              .code(_`${x} *= 2`)
              .else()
              .code(_`${x}++`),
          elseIf: (g, i) => {
            g.if(_`${x} % 5 === 0`).code(_`${x} += 2`)
            g.elseIf(_`${x} % 5 === 1`).code(_`${x} += 4`)
            // a longer chain in all statements would be too deep for the nested code
            if (i % 50 === 0) g.elseIf(_`${x} % 5 === 2`).code(_`${x} += 7`)
            g.elseIf(_`${x} % 11 !== ${i % 11}`).code(_`${x} += 5`)
          },
        }

        for (const name in build) {
          it(`does not change the result with open "${name}" branch`, () => {
            const nested = getGen()
            const flat = getGen()
            flat.block()
            for (let i = 0; i < COUNT; i++) {
              build[name](nested, i)
              build[name](flat, i)
            }
            for (let i = 0; i < COUNT; i++) nested.endIf()
            flat.endBlock()
            assert(!nested.toString().includes("_block0"))
            assert(flat.toString().includes("_block0"))
            const [f1, f2] = [nested, flat].map((g) => new Function("x", `${g.toString()}return x`))
            for (let i = 0; i < 500; i++) assert.strictEqual(f2(i), f1(i))
          })
        }

        it("does not change negated condition replaced by optimizer", () => {
          gen.block()
          for (let i = 0; i < COUNT; i++) gen.if(_`${x} !== null`)
          const ok = gen.const("ok", _`${x} === 1`, true)
          gen.if(ok).code(_`return true`)
          gen.endBlock()
          gen.optimize()
          assert(gen.toString().includes("if(!(x === 1))"))
        })

        it("removes empty trailing statements", () => {
          const y = gen.const("y", _`hit()`)
          gen.block()
          gen.if(_`${x} > 0`).code(_`${x}--`)
          for (let i = 0; i < COUNT; i++) gen.if(_`${x} > ${i}`)
          gen.if(_`${x} === 1`).elseIf(y)
          gen.endBlock()
          gen.optimize()
          assertEqual(gen, "_block0:{if(!(x > 0)){break _block0;}x--;}")
        })

        it("removes unused trailing branches", () => {
          const unused = gen.let("unused")
          gen.block()
          for (let i = 0; i < COUNT; i++) gen.if(_`${x} > ${i}`)
          gen
            .if(_`${x} === 1`)
            .code(_`${x}--`)
            .elseIf(_`hit()`)
            .assign(unused, 1)
            .else()
            .assign(unused, 2)
          gen.endBlock()
          gen.optimize()
          const code = gen.toString()
          assert(code.endsWith("if(x === 1){x--;}}"))
          assert(!code.includes("hit"))
        })

        it("removes code that is never executed", () => {
          const y = gen.const("y", _`hit()`)
          gen.block()
          gen.code(_`${x}--`).if(false)
          for (let i = 0; i < COUNT; i++) gen.if(_`${y} > ${i}`).code(_`${x}++`)
          gen.endBlock()
          gen.optimize()
          assertEqual(gen, "x--;")
        })

        it("removes code after the branches that are never completed", () => {
          const y = gen.const("y", _`hit()`)
          gen.block()
          gen
            .if(_`${x} > 0`)
            .code(_`${x}--`)
            .elseIf(_`${x} < 0`)
            .code(_`${x}++`)
            .elseIf(false)
          for (let i = 0; i < COUNT; i++) gen.if(_`${y} > ${i}`).code(_`${x}++`)
          gen.endBlock()
          gen.optimize()
          assertEqual(gen, "_block0:{if(x > 0){x--;}else if(x < 0){x++;}}")
        })

        it("removes names used only in removed statements", () => {
          const y = gen.const("y", _`hit()`)
          const unused = gen.let("unused")
          gen.block()
          for (let i = 0; i < COUNT; i++) gen.if(_`${x} > ${i}`).code(_`${x}--`)
          gen.if(_`${y} > 0`).assign(unused, 1)
          gen.endBlock()
          gen.optimize()
          const code = gen.toString()
          assert(code.startsWith("_block0:{"))
          assert(!code.includes("hit"))
        })

        it("removes names used only in removed `else if` branches", () => {
          const y = gen.const("y", _`hit()`)
          gen.block()
          gen
            .if(_`${x} > 0`)
            .code(_`${x}--`)
            .elseIf(y)
            .elseIf(false)
          for (let i = 0; i < COUNT; i++) gen.if(_`${x} > ${i}`).code(_`${x}++`)
          gen.endBlock()
          gen.optimize()
          assertEqual(gen, "_block0:{if(x > 0){x--;}}")
        })

        it("removes block without used statements", () => {
          const unused = gen.let("unused")
          gen.block()
          for (let i = 0; i < COUNT; i++) gen.if(_`${x} > ${i}`).assign(unused, i)
          gen.endBlock()
          gen.optimize()
          assertEqual(gen, "")
        })

        it("keeps break of the outer loop", () => {
          gen.for(_`;;`, () => {
            gen.block()
            for (let i = 0; i < COUNT; i++) gen.if(_`${x} > ${i}`).code(_`${x}++`)
            gen.break()
            gen.endBlock()
            gen.code(_`${x}++`)
          })
          gen.optimize()
          assert(gen.toString().endsWith("x++;break;}x++;}"))
          assert.strictEqual(new Function("x", `${gen.toString()}return x`)(-5), COUNT + 1)
        })

        const customCode = (code: Code): string => {
          const g = getGen()
          g.block()
          for (let i = 0; i < COUNT; i++) g.if(_`${x} >= ${i}`).code(code)
          return g.endBlock().toString()
        }

        const notDeclarations: Code[] = [
          _`log(${'the "class" using const'}, ${x}.class)`,
          _`log(${"/let/function"})`,
          _`const$ = $let + const_`,
        ]

        for (const code of notDeclarations) {
          it(`renders labeled block with code that is not a declaration: ${code}`, () => {
            assert(customCode(code).startsWith("_block0:"))
          })
        }

        const declarations: Code[] = [
          _`const y = 1`,
          _`let y = 1`,
          _`class y {}`,
          _`function y() {}`,
          _`log(${'"'}); let y = ${'"'}`,
          _`log('"'); const y = '"'`,
          _`log(\`"\`); const y = \`"\``,
          _`/"/.test(${x}); const y = /"/`,
          _`/* " */ const y = 1 /* " */`,
          _`<!-- "\nconst y = 1\n<!-- "\n`,
          new _Code('log("\\\n"); const y = "a"'),
        ]

        for (const code of declarations) {
          it(`keeps nested statements with declaration: ${code}`, () => {
            const nested = customCode(code)
            assert(!nested.includes("_block0"))
            assert.doesNotThrow(() => new Function("x", nested))
          })
        }

        it("keeps nested statements with block-scoped declarations that are not unique", () => {
          const y = new Name("y")
          const declareFns: ((g: CodeGen) => unknown)[] = [
            (g) => g.const(y, 1),
            (g) => g.let(y, 1),
            (g) => g.func(y, nil, false, () => g.code(_`return 1`)),
          ]
          for (const declare of declareFns) {
            const g = getGen()
            g.block()
            for (let i = 0; i < COUNT; i++) {
              g.if(_`${x} >= ${i}`)
              declare(g)
            }
            g.endBlock()
            assert(!g.toString().includes("_block0"))
            assert.doesNotThrow(() => new Function("x", g.toString()))
          }
        })

        it("keeps nested statements with the same name from different prefixes", () => {
          gen.block()
          for (let i = 0; i <= 10; i++) {
            gen.if(_`${x} >= ${i}`)
            gen.const("a", i)
          }
          for (let i = 0; i < COUNT; i++) gen.if(_`${x} >= ${i}`)
          gen.const("a1", 1)
          gen.endBlock()
          const code = gen.toString()
          assert.strictEqual(code.split("const a10 = ").length, 3)
          assert(!code.includes("_block0"))
          assert.doesNotThrow(() => new Function("x", code))
        })

        it("preserves the scope of resource declarations", () => {
          for (const declaration of [_`using res = null`, _`await using res = null`]) {
            const g = getGen()
            g.block()
            for (let i = 0; i < COUNT; i++) g.if(_`${x} >= ${i}`).code(declaration)
            g.endBlock()
            assert(!g.toString().includes("_block0"))
          }
        })

        it("keeps nested statements with labels", () => {
          const outer = new Name("outer")
          gen.block()
          gen.if(_`${x} > 0`).label(outer)
          for (let i = 0; i < COUNT; i++) gen.if(_`${x} > ${i}`)
          gen.break(outer)
          gen.endBlock()
          assert(!gen.toString().includes("_block0"))
          assert.doesNotThrow(() => new Function("x", gen.toString()))
        })

        it("keeps other nested statements", () => {
          gen.block()
          for (let i = 0; i < COUNT; i++) gen.if(_`${x} > ${i}`)
          gen.for(_`;;`)
          gen.code(_`${x}--`)
          gen.endBlock()
          assert(!gen.toString().includes("_block0"))
        })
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
