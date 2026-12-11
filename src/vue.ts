import { getCurrentScope, onScopeDispose, shallowRef } from 'vue'
import type { Ref } from 'vue'
import { createStore } from './vanilla.ts'
import type {
  ExtractState,
  Mutate,
  StateCreator,
  StoreApi,
  StoreMutatorIdentifier,
} from './vanilla.ts'

type ReadonlyStoreApi<T> = Pick<
  StoreApi<T>,
  'getState' | 'getInitialState' | 'subscribe'
>

const identity = <T>(arg: T): T => arg

/**
 * Subscribes to a store (or a slice of it) and exposes the value as a
 * readonly Vue ref. The subscription is released automatically when the
 * surrounding effect scope (e.g. the component calling it) is disposed.
 */
export function useStore<S extends ReadonlyStoreApi<unknown>>(
  api: S,
): Readonly<Ref<ExtractState<S>>>

export function useStore<S extends ReadonlyStoreApi<unknown>, U>(
  api: S,
  selector: (state: ExtractState<S>) => U,
): Readonly<Ref<U>>

export function useStore<TState, StateSlice>(
  api: ReadonlyStoreApi<TState>,
  selector: (state: TState) => StateSlice = identity as any,
): Readonly<Ref<StateSlice>> {
  const slice = shallowRef(selector(api.getState()))
  const unsubscribe = api.subscribe((state) => {
    // shallowRef only triggers when the value changes (Object.is)
    slice.value = selector(state)
  })
  if (getCurrentScope()) {
    onScopeDispose(unsubscribe)
  } else if (import.meta.env?.MODE !== 'production') {
    console.warn(
      '[zustand/vue] useStore was called outside of an effect scope (e.g. a component setup). The subscription will never be released.',
    )
  }
  return slice
}

export type UseBoundStore<S extends ReadonlyStoreApi<unknown>> = {
  (): Readonly<Ref<ExtractState<S>>>
  <U>(selector: (state: ExtractState<S>) => U): Readonly<Ref<U>>
} & S

type Create = {
  <T, Mos extends [StoreMutatorIdentifier, unknown][] = []>(
    initializer: StateCreator<T, [], Mos>,
  ): UseBoundStore<Mutate<StoreApi<T>, Mos>>
  <T>(): <Mos extends [StoreMutatorIdentifier, unknown][] = []>(
    initializer: StateCreator<T, [], Mos>,
  ) => UseBoundStore<Mutate<StoreApi<T>, Mos>>
}

const createImpl = <T>(createState: StateCreator<T, [], []>) => {
  const api = createStore(createState)

  const useBoundStore: any = (selector?: any) => useStore(api, selector)

  Object.assign(useBoundStore, api)

  return useBoundStore
}

export const create = (<T>(createState: StateCreator<T, [], []> | undefined) =>
  createState ? createImpl(createState) : createImpl) as Create
