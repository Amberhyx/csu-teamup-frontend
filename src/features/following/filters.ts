import { query } from '../../shared/api'

export type Filters = {
  school_id?: string
  campus_id?: string
  city_id?: string
  category: string
  q: string
  time: string
  location_type: string
  join_mode: string
  include_full: boolean
}
export type Sub = Filters & {
  id: string
  paused: boolean
  version: number
  needs_update: boolean
  name: string
  existing?: boolean
}

export function readFilters(path: string): Filters {
  const p = new URLSearchParams(path.split('?')[1])
  return {
    school_id: p.get('school_id') || undefined,
    campus_id: p.get('campus_id') || undefined,
    city_id: p.get('city_id') || undefined,
    category: p.get('category') || '',
    q: p.get('q') || '',
    time: p.get('time') || '',
    join_mode: p.get('join_mode') || '',
    location_type: p.get('location_type') || '',
    include_full: p.get('include_full') === 'true',
  }
}
export function discoverPath(f: Filters) {
  return query('/', {
    scope: f.school_id ? 'school' : f.city_id ? 'city' : 'all',
    school_id: f.school_id,
    campus_id: f.campus_id,
    city_id: f.city_id,
    category: f.category,
    q: f.q,
    time: f.time,
    join_mode: f.join_mode,
    location_type: f.location_type,
    include_full: f.include_full ? 'true' : undefined,
  })
}
export function payload(f: Filters) {
  const { school_id, campus_id, city_id, category, q, time, location_type, join_mode, include_full } = f
  return {
    school_id,
    campus_id,
    city_id,
    category,
    q: q.trim(),
    time,
    location_type,
    join_mode,
    include_full,
  }
}
