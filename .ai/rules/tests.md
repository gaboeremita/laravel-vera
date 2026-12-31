---
paths:
  - 'tests/**'
---

# Tests

## What gets tested
Test backend behaviour in Pest and JS logic in `node --test` files under tests/Unit/. WebGL, VRM loading and 3D rendering are tested manually.

## Test data in TypeScript
Build test data that needs only some fields of a type with `fromPartial<Type>({…})` from `tests/Unit/fromPartial.ts`, which checks the fields it has.
