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
Store code lives in `resources/js/store/`: one file per slice, and one per server resource with its endpoints. The resources of a world are in `store/world/`.

## Endpoints
Add endpoints with `serverApi.injectEndpoints`, and build their URLs with `route()`. A query names the tags of what it reads in `providesTags`, and a mutation names what it changes in `invalidatesTags`, so everything on screen that shows the data reads it again. Requests that answer with a file go through `utils/api.ts`, because the store can't hold one.

What the user hears about a request goes in `query`, next to its URL: `success`, as text or as a function of the answer, and `failure`, the words shown when the server gives no reason, or a function of the error that words every failure and gives null for one the caller handles, such as a refusal that means to try again later. A request without them shows no toast, and its failure goes to the console. When the same change is worded differently in two places, its argument carries the words.

A small change, such as a choice in a list, shows at once: the mutation writes it into the cached data in `onQueryStarted`, and names that data in `invalidatesTags` so it is read again whether the server saved or refused it. Undoing it by hand would also undo a newer change. An answer that holds the new data is written into the cache the same way, and so is what the server broadcasts, so nothing has to be read again.

A mutation sent with `dispatch(endpoint.initiate(…))` gets `track: false`, or its result stays in the store for good. What a mutation changed is read again right away, even while other requests are pending.

## Copies of server data
Read server data from its endpoint's hook wherever it's needed, and keep no copy of it in a slice or in `useState`. The one exception is the draft of an edit form. The page waits for `useFreshAnswer` before it opens the form, because the cached copy shown until then can be old, and saving it would undo newer changes.

A form that stays open while its data is read again keeps what the user wrote. `useFormDraft` starts the draft over only when the saved values change. A form shown with editors that save on their own, such as a world's, keeps only the user's edits and shows them over the saved data.

## Slices
Name an action after what happened, such as `conversationOpened`, and let the reducer work out what changes. Store the smallest set of values, and compute the rest in selectors.

## Toasts
Dispatch `toastShown` to tell the user something. A button on a toast opens the page at its `path`.

## Plain data only
State and actions hold only plain objects, arrays, strings, numbers, booleans and null. Functions, class instances, `Map`, `Set`, `Date` and DOM nodes stay out. Files may be sent as the argument of a mutation.

## Selectors
Use `useAppSelector` and `useAppDispatch` from `store/hooks.ts`. Select the smallest value the component needs. A selector that builds a new array or object uses `createSelector`, or the component renders again on every action.
