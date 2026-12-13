import { query, student } from '../../shared/api'
import { type Entry } from '../../shared/model'

type Point = [longitude: number, latitude: number]
type CityBoundary = {
  name: string
  bounds: [west: number, south: number, east: number, north: number]
  polygons: Point[][][]
}

let cityLookup: Promise<Entry | undefined> | undefined

export function locateCity() {
  cityLookup ??= resolveCity().catch(() => undefined)
  return cityLookup
}

async function resolveCity() {
  if (!window.isSecureContext || !navigator.geolocation) return
  // Vite 的 SPA 回退会为缺少的边界文件返回 HTML。没有边界时不请求定位权限。
  const response = await fetch(import.meta.env.BASE_URL + 'city-boundaries.json', {
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) return
  const cities: CityBoundary[] = await response.json()
  if (!Array.isArray(cities) || !cities.length) return
  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 8000,
      maximumAge: 300000,
    })
  })
  const { longitude, latitude } = position.coords
  const boundary = cities.find(({ bounds: [west, south, east, north], polygons }) =>
    longitude >= west && longitude <= east && latitude >= south && latitude <= north &&
    polygons.some(([outer, ...holes]) =>
      insideRing(longitude, latitude, outer) && !holes.some((hole) => insideRing(longitude, latitude, hole)),
    ),
  )
  if (!boundary) return

  const name = cityName(boundary.name)
  const limit = 50
  const signal = AbortSignal.timeout(5000)
  for (let offset = 0; ; offset += limit) {
    const entries = await student.getJson<Entry[]>(query('/cities', { limit, offset }), {
      anonymous: true,
      signal,
    })
    const match = entries.find((entry) => cityName(entry.name) === name)
    if (match || entries.length < limit) return match
  }
}

function cityName(name: string) {
  return name.trim().replace(/市$/, '')
}

function insideRing(longitude: number, latitude: number, ring: Point[]) {
  if (ring.length < 3) return false
  let inside = false
  let [previousX, previousY] = ring[ring.length - 1]
  for (const [x, y] of ring) {
    if ((y > latitude) !== (previousY > latitude) &&
      longitude < x + (previousX - x) * (latitude - y) / (previousY - y)) {
      inside = !inside
    }
    previousX = x
    previousY = y
  }
  return inside
}
