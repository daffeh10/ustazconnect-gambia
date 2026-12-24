import { LOCATION_REGIONS } from '@/lib/constants'

type LocationGroup = {
  region: string
  locations: string[]
}

function normalizeLocationQuery(query: string) {
  return query.trim().toLowerCase()
}

export function filterLocationGroups(query: string): LocationGroup[] {
  const normalizedQuery = normalizeLocationQuery(query)

  if (!normalizedQuery) {
    return LOCATION_REGIONS.map((group) => ({
      region: group.region,
      locations: [...group.locations],
    }))
  }

  return LOCATION_REGIONS.map((group) => {
    const regionMatches = group.region.toLowerCase().includes(normalizedQuery)
    const locations = regionMatches
      ? [...group.locations]
      : group.locations.filter((location) =>
          location.toLowerCase().includes(normalizedQuery)
        )

    return {
      region: group.region,
      locations,
    }
  }).filter((group) => group.locations.length > 0)
}

export function matchesLocationSearch(
  location: string | null | undefined,
  query: string
) {
  const normalizedQuery = normalizeLocationQuery(query)

  if (!normalizedQuery) return true

  const normalizedLocation = (location || '').trim().toLowerCase()

  return normalizedLocation.includes(normalizedQuery)
}

export interface NearbyArea {
  region: string
  locations: string[]
}

/**
 * The region a searched area belongs to, and every named area in it: the
 * "nearby" we offer when nobody teaches in the exact area. An exact area or
 * region name wins; otherwise a partial match is used only if it points at one
 * region, so "Ba" does not lump Banjul in with Basse.
 */
export function getNearbyArea(query: string): NearbyArea | null {
  const normalizedQuery = normalizeLocationQuery(query)
  if (!normalizedQuery) return null

  const exact = LOCATION_REGIONS.find(
    (group) =>
      group.region.toLowerCase() === normalizedQuery ||
      group.locations.some((location) => location.toLowerCase() === normalizedQuery)
  )
  const partial = LOCATION_REGIONS.filter((group) =>
    group.locations.some((location) => location.toLowerCase().includes(normalizedQuery))
  )
  const group = exact ?? (partial.length === 1 ? partial[0] : null)

  return group ? { region: group.region, locations: [...group.locations] } : null
}

/** True when the tutor is based in, or travels to, any of the given areas. */
export function servesAnyLocation(
  tutor: { location: string | null; areas_covered?: string[] | null },
  locations: string[]
) {
  const wanted = new Set(locations.map((location) => location.toLowerCase()))
  const served = [tutor.location, ...(tutor.areas_covered || [])]
  return served.some((area) => Boolean(area) && wanted.has((area || '').trim().toLowerCase()))
}
