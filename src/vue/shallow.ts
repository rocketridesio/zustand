import { shallow } from '../vanilla/shallow.ts'

/**
 * Wraps a selector so that it returns the previous result when the new one is
 * shallowly equal, which prevents the ref returned by `useStore` from
 * triggering updates for structurally identical objects/arrays.
 */
export function useShallow<S, U>(selector: (state: S) => U): (state: S) => U {
  let prev: U | undefined
  let initialized = false
  return (state) => {
    const next = selector(state)
    if (initialized && shallow(prev, next)) {
      return prev as U
    }
    initialized = true
    return (prev = next)
  }
}
