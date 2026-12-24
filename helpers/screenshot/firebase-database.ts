// In-memory firebase/database, aliased in when NUXT_PUBLIC_SCREENSHOT_MODE=true:
// by `yarn screenshot` and by the page tests in test/pages. The tree lives in
// window.__SCREENSHOT_FIXTURE, which the Playwright script or the test sets
// before the page mounts. Writes land in the same tree and notify listeners;
// security rules are not applied (test/rules covers those).

type Tree = Record<string, unknown>

declare global {
  interface Window {
    __SCREENSHOT_FIXTURE?: Tree
    __SCREENSHOT_LATENCY_MS?: number
  }
}

const latency = () => window.__SCREENSHOT_LATENCY_MS ?? 50

function tree(): Tree {
  return (window.__SCREENSHOT_FIXTURE ??= {})
}

function segments(path: string): string[] {
  return path.split('/').filter(Boolean)
}

function isTree(value: unknown): value is Tree {
  return value !== null && typeof value === 'object'
}

function read(path: string): unknown {
  let node: unknown = tree()
  for (const key of segments(path)) node = isTree(node) ? node[key] : undefined
  // RTDB has no empty nodes: a node without children reads as null
  if (node == null || (isTree(node) && !Object.keys(node).length)) return null
  return structuredClone(node)
}

function write(path: string, value: unknown) {
  const keys = segments(path)
  const last = keys.pop()!
  let node = tree()
  for (const key of keys) {
    if (!isTree(node[key])) node[key] = {}
    node = node[key] as Tree
  }
  if (value === null) Reflect.deleteProperty(node, last)
  else node[last] = structuredClone(value)
}

type Listener = {
  ref: MockRef
  callback: (snapshot: MockDataSnapshot) => void
  lastSent?: string // JSON of the last value sent; unset until the first one
}
const listeners = new Set<Listener>()

function send(listener: Listener) {
  const value = read(listener.ref._path)
  const json = JSON.stringify(value)
  if (json === listener.lastSent) return
  listener.lastSent = json
  listener.callback(new MockDataSnapshot(value, listener.ref.key))
}

function notifyListeners() {
  for (const listener of [...listeners])
    if (listener.lastSent !== undefined) send(listener)
}

type QueryFilter = {
  child?: string
  from?: string
  to?: string
  limit?: number
}

// As queries on string values do it
function readFiltered({ _path, _filter }: MockRef): unknown {
  const value = read(_path)
  if (!_filter || !isTree(value)) return value
  const { child = '', from = '', to = '\uffff', limit } = _filter
  const childOf = (node: unknown) => (isTree(node) ? node[child] : undefined)
  const matches = Object.entries(value)
    .map(([key, node]) => ({ key, node, sortBy: childOf(node) }))
    .filter(
      (row): row is typeof row & { sortBy: string } =>
        typeof row.sortBy === 'string' && row.sortBy >= from && row.sortBy <= to
    )
    .sort((a, b) => (a.sortBy < b.sortBy ? -1 : 1))
    .slice(0, limit)
  if (!matches.length) return null
  return Object.fromEntries(matches.map(({ key, node }) => [key, node]))
}

export class MockRef {
  constructor(
    public readonly _path: string,
    public readonly _filter?: QueryFilter
  ) {}
  get key(): string | null {
    return this._path.split('/').pop() ?? null
  }
}

export class MockDataSnapshot {
  constructor(
    private readonly _value: unknown,
    private readonly _key: string | null = null
  ) {}
  val(): unknown {
    return this._value
  }
  exists(): boolean {
    return this._value !== null && this._value !== undefined
  }
  get key(): string | null {
    return this._key
  }
}

export const mockDatabaseInstance: Record<string, never> = {}

export function getDatabase(_app?: unknown) {
  return mockDatabaseInstance
}

export function ref(_db: unknown, path = ''): MockRef {
  return new MockRef(path)
}

export function onValue(
  dbRef: MockRef,
  callback: (snapshot: MockDataSnapshot) => void,
  _errorCallback?: (err: Error) => void
): () => void {
  const listener: Listener = { ref: dbRef, callback }
  listeners.add(listener)
  setTimeout(() => {
    if (listeners.has(listener)) send(listener)
  }, latency())
  return () => {
    listeners.delete(listener)
  }
}

export async function get(dbRef: MockRef): Promise<MockDataSnapshot> {
  await new Promise((resolve) => setTimeout(resolve, latency()))
  return new MockDataSnapshot(readFiltered(dbRef), dbRef.key)
}

export async function set(dbRef: MockRef, value: unknown): Promise<void> {
  write(dbRef._path, value)
  notifyListeners()
}

export function remove(dbRef: MockRef): Promise<void> {
  return set(dbRef, null)
}

export async function update(
  dbRef: MockRef,
  updates: Record<string, unknown>
): Promise<void> {
  for (const [path, value] of Object.entries(updates))
    write(`${dbRef._path}/${path}`, value)
  notifyListeners()
}

let _pushCounter = 0
export function push(parentRef: MockRef): MockRef {
  return new MockRef(`${parentRef._path}/mock-push-${++_pushCounter}`)
}

export function query(dbRef: MockRef, ...filters: QueryFilter[]): MockRef {
  return new MockRef(dbRef._path, Object.assign({}, ...filters))
}
export const orderByChild = (child: string): QueryFilter => ({ child })
export const startAt = (from: string): QueryFilter => ({ from })
export const endAt = (to: string): QueryFilter => ({ to })
export const limitToFirst = (limit: number): QueryFilter => ({ limit })
