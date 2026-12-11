import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, effectScope, h, nextTick } from 'vue'
import type { App } from 'vue'
import { createStore } from 'zustand/vanilla'
import { create, useStore } from 'zustand/vue'
import { useShallow } from 'zustand/vue/shallow'

type CounterState = {
  count: number
  text: string
  inc: () => void
}

const createCounter = () =>
  create<CounterState>()((set) => ({
    count: 0,
    text: 'hello',
    inc: () => set((state) => ({ count: state.count + 1 })),
  }))

const apps: App[] = []

const mount = (setup: () => () => ReturnType<typeof h>) => {
  const el = document.createElement('div')
  const app = createApp(defineComponent({ setup }))
  app.mount(el)
  apps.push(app)
  return { el, app }
}

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount())
})

describe('zustand/vue', () => {
  it('creates a bound store that exposes the vanilla api', () => {
    const useCounter = createCounter()
    expect(typeof useCounter).toBe('function')
    expect(useCounter.getState().count).toBe(0)
    expect(typeof useCounter.setState).toBe('function')
    expect(typeof useCounter.subscribe).toBe('function')
    expect(useCounter.getInitialState().count).toBe(0)
  })

  it('renders and re-renders when the selected slice changes', async () => {
    const useCounter = createCounter()
    const renders = vi.fn()
    const { el } = mount(() => {
      const count = useCounter((s) => s.count)
      return () => {
        renders()
        return h('div', `count: ${count.value}`)
      }
    })
    expect(el).toHaveTextContent('count: 0')

    useCounter.getState().inc()
    await nextTick()
    expect(el).toHaveTextContent('count: 1')
    expect(renders).toHaveBeenCalledTimes(2)
  })

  it('does not re-render when an unrelated slice changes', async () => {
    const useCounter = createCounter()
    const renders = vi.fn()
    const { el } = mount(() => {
      const text = useCounter((s) => s.text)
      return () => {
        renders()
        return h('div', text.value)
      }
    })
    useCounter.getState().inc()
    await nextTick()
    expect(el).toHaveTextContent('hello')
    expect(renders).toHaveBeenCalledTimes(1)
  })

  it('returns the whole state without a selector', async () => {
    const useCounter = createCounter()
    const { el } = mount(() => {
      const state = useCounter()
      return () => h('div', `${state.value.text} ${state.value.count}`)
    })
    expect(el).toHaveTextContent('hello 0')
    useCounter.setState({ text: 'bye' })
    await nextTick()
    expect(el).toHaveTextContent('bye 0')
  })

  it('works with a vanilla store via useStore', async () => {
    const store = createStore<{ n: number }>()(() => ({ n: 1 }))
    const { el } = mount(() => {
      const n = useStore(store, (s) => s.n * 2)
      return () => h('div', String(n.value))
    })
    expect(el).toHaveTextContent('2')
    store.setState({ n: 5 })
    await nextTick()
    expect(el).toHaveTextContent('10')
  })

  it('unsubscribes when the component is unmounted', () => {
    const store = createStore<{ n: number }>()(() => ({ n: 1 }))
    const unsubscribe = vi.fn()
    const api = {
      ...store,
      subscribe: (
        listener: (state: { n: number }, prevState: { n: number }) => void,
      ) => {
        const unsub = store.subscribe(listener)
        return () => {
          unsubscribe()
          unsub()
        }
      },
    }
    const { app } = mount(() => {
      const n = useStore(api, (s) => s.n)
      return () => h('div', String(n.value))
    })
    expect(unsubscribe).not.toHaveBeenCalled()
    app.unmount()
    apps.splice(apps.indexOf(app), 1)
    expect(unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('unsubscribes when a manual effect scope is stopped', () => {
    const store = createStore<{ n: number }>()(() => ({ n: 1 }))
    const scope = effectScope()
    const n = scope.run(() => useStore(store, (s) => s.n))!
    store.setState({ n: 2 })
    expect(n.value).toBe(2)
    scope.stop()
    store.setState({ n: 3 })
    expect(n.value).toBe(2)
  })

  it('warns when used outside of an effect scope', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const store = createStore<{ n: number }>()(() => ({ n: 1 }))
    const n = useStore(store)
    expect(n.value.n).toBe(1)
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('useShallow avoids updates for shallowly equal selections', async () => {
    const useStoreWithItems = create<{ a: number; b: number; c: number }>()(
      () => ({ a: 1, b: 2, c: 3 }),
    )
    const renders = vi.fn()
    const { el } = mount(() => {
      const picked = useStoreWithItems(useShallow((s) => ({ a: s.a, b: s.b })))
      return () => {
        renders()
        return h('div', `${picked.value.a}${picked.value.b}`)
      }
    })
    expect(el).toHaveTextContent('12')

    useStoreWithItems.setState({ c: 4 })
    await nextTick()
    expect(renders).toHaveBeenCalledTimes(1)

    useStoreWithItems.setState({ a: 5 })
    await nextTick()
    expect(el).toHaveTextContent('52')
    expect(renders).toHaveBeenCalledTimes(2)
  })
})
