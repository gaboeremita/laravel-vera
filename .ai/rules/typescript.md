---
paths:
  - 'resources/js/**/*.ts'
  - 'resources/js/**/*.tsx'
  - 'resources/js/**/*.mts'
  - 'tests/**/*.ts'
---

# TypeScript

## Object shapes and literal values
Describe object shapes, component props included, with `interface`, and build on another one with `extends`. Use `type` for what an interface can't express: unions, tuples, function types and types derived from others. Write a fixed set of values as a union of literals, such as `'image' | 'avatar3d'`; when the values are also needed at runtime, derive the union from an `as const` object or array.

## Simple types
Use the simplest type that describes the data, and write the fields out when a mapped or conditional type would be harder to read. Leave `null` and `undefined` out of a named type and add them where the value is used, such as `Resident | null`.

## Unknown data
Type data of unknown shape as `unknown` and narrow it with a check before using it.

## Assertions
Use `as` only where the compiler can't work out a type the code guarantees. Give an object literal its type with an annotation, `const draft: Draft = {…}`, so a missing or misspelled field is an error. Handle a value that may be null or undefined with a check, `?.` or `??`, never with `!`.

## Values with several states
Give each state of a value its own type in a union, told apart by a literal field such as `status`. A `switch` over it handles every state.

## Inferred and declared types
Let TypeScript infer local variables. Exported functions in `.ts` files declare their return type.

## Server responses
Name the response type at every `readJson` call, since the compiler can't check it against the server. Write it from the matching Laravel resource or controller. Use the exact field names the server sends, and mark a field optional only when the server can leave it out.

## Where types live
Keep a type in the module that owns the data, and component props in their component. A type goes in `resources/js/types/`, in the file of its domain, only when several folders use it and no module owns it.

## Imports and file types
Relative imports include the file extension, because `node --test` needs it. Logic that unit tests import stays in `.ts` files, because Node can't run `.tsx`.
