---
paths:
  - 'resources/js/**'
---

# Redux

## Where state lives
- **Server data** is an endpoint of `serverApi`.
- **State that several components share**, such as the open assistant, is a slice.
- **State one component uses**, such as a form's fields or whether a menu is open, stays in that component.
- **Values that change every frame**, such as positions in a world, stay in refs, because each change to the store runs every selector.

## Files
Store code lives in `resources/js/store/`: one file per slice, and one per server resource with its endpoints.

## Endpoints
Add endpoints with `serverApi.injectEndpoints`, and build their URLs with `route()`. A query names the tags of what it reads in `providesTags`, and a mutation names what it changes in `invalidatesTags`, so everything on screen that shows the data reads it again. Requests that answer with a file go through `utils/api.ts`, because the store can't hold one.

## Copies of server data
Read server data from its endpoint's hook wherever it's needed, and keep no copy of it in a slice or in `useState`. The one exception is the draft of an edit form. Create the draft once `isFetching` is false, because the cached copy shown before that can be old, and saving it would undo newer changes.

## Slices
Name an action after what happened, such as `conversationOpened`, and let the reducer work out what changes. Store the smallest set of values, and compute the rest in selectors.

## Plain data only
State and actions hold only plain objects, arrays, strings, numbers, booleans and null. Functions, class instances, `Map`, `Set`, `Date` and DOM nodes stay out. Files may be sent as the argument of a mutation.

## Selectors
Use `useAppSelector` and `useAppDispatch` from `store/hooks.ts`. Select the smallest value the component needs. A selector that builds a new array or object uses `createSelector`, or the component renders again on every action.
