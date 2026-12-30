import type { MapUnit } from './types'

export function indexByKey<U extends MapUnit>(units: U[]): ReadonlyMap<string, U> {
  const byKey = new Map<string, U>()
  for (const unit of units) {
    const existing = byKey.get(unit.key)
    if (existing) {
      throw new Error(`Duplicate map unit key "${unit.key}": ${existing.name} / ${unit.name}`)
    }
    byKey.set(unit.key, unit)
  }
  return byKey
}
