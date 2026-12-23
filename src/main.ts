import './style.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Map as MapLibreMap, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import type { GeoJSONSource } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import tripsData from './data/trips.json'

setWorkerUrl(maplibreWorkerUrl)

type Stop = {
  id: string
  name: string
  date: string
  kind: string
  note: string
  coordinates: [number, number]
}

type Trip = {
  id: string
  year: number
  title: string
  subtitle: string
  start: string
  end: string
  days: number
  distance: number
  color: string
  cover: string
  region?: string
  mode?: string
  articleUrl?: string
  sourceLabel?: string
  route: [number, number][]
  stops: Stop[]
}

const app = document.querySelector<HTMLDivElement>('#app')!
const trips = tripsData as Trip[]

const years = [...new Set(trips.map((trip) => trip.year))].sort((a, b) => b - a)
let selectedYear = 'all'
let selectedTrip = trips[0]
let playing = false
let playTimer: number | undefined
let activeStop = 0
let mapInstance: MapLibreMap | undefined
let mapHost: HTMLDivElement | undefined

const bounds = { minLon: 98, maxLon: 121, minLat: 25, maxLat: 33 }
const project = ([longitude, latitude]: [number, number]) => ({
  x: 11 + ((longitude - bounds.minLon) / (bounds.maxLon - bounds.minLon)) * 78,
  y: 89 - ((latitude - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * 70,
})

const escapeHtml = (value: string) => value.replace(/[&<>'"]/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
}[char]!))

const visibleTrips = () => selectedYear === 'all' ? trips : trips.filter((trip) => trip.year === Number(selectedYear))

function routePath(route: Trip['route']) {
  return route.map((point, index) => {
    const projected = project(point)
    return `${index === 0 ? 'M' : 'L'} ${projected.x.toFixed(2)} ${projected.y.toFixed(2)}`
  }).join(' ')
}

function routeFeatures() {
  return visibleTrips().map((trip) => ({
    type: 'Feature',
    properties: { tripId: trip.id, color: trip.color },
    geometry: { type: 'LineString', coordinates: trip.route },
  }))
}

function stopFeatures() {
  return visibleTrips().flatMap((trip) => trip.stops.map((stop, index) => ({
    type: 'Feature',
    properties: {
      tripId: trip.id,
      stopIndex: index,
      color: trip.color,
      name: stop.name,
      active: trip.id === selectedTrip.id && index === activeStop,
    },
    geometry: { type: 'Point', coordinates: stop.coordinates },
  })))
}

function mapData() {
  return {
    routes: { type: 'FeatureCollection', features: routeFeatures() },
    stops: { type: 'FeatureCollection', features: stopFeatures() },
  }
}

function updateMapData() {
  if (!mapInstance?.isStyleLoaded()) return
  const data = mapData()
  const routes = mapInstance.getSource('trip-routes') as GeoJSONSource | undefined
  const stops = mapInstance.getSource('trip-stops') as GeoJSONSource | undefined
  if (routes) routes.setData(data.routes as never)
  if (stops) stops.setData(data.stops as never)
  if (mapInstance.getLayer('trip-routes-line')) {
    mapInstance.setPaintProperty('trip-routes-line', 'line-opacity', ['case', ['==', ['get', 'tripId'], selectedTrip.id], 0.96, 0.34])
    mapInstance.setPaintProperty('trip-routes-line', 'line-width', ['case', ['==', ['get', 'tripId'], selectedTrip.id], 4, 2])
  }
  if (mapHost) mapHost.closest('.map-canvas')?.classList.add('has-real-map')
}

function initMap() {
  if (!mapHost || mapInstance) return
  mapInstance = new MapLibreMap({
    container: mapHost,
    style: 'https://tiles.openfreemap.org/styles/bright',
    center: [110.2, 29.2],
    zoom: 4.35,
    maxZoom: 11,
    minZoom: 3,
  })
  mapInstance.addControl(new NavigationControl({ showCompass: false }), 'bottom-right')
  mapInstance.dragRotate.disable()
  mapInstance.touchZoomRotate.disableRotation()
  mapInstance.on('load', () => {
    const data = mapData()
    mapInstance?.addSource('trip-routes', { type: 'geojson', data: data.routes as never })
    mapInstance?.addLayer({
      id: 'trip-routes-line',
      type: 'line',
      source: 'trip-routes',
      paint: {
        'line-color': ['get', 'color'],
        'line-opacity': ['case', ['==', ['get', 'tripId'], selectedTrip.id], 0.96, 0.34],
        'line-width': ['case', ['==', ['get', 'tripId'], selectedTrip.id], 4, 2],
        'line-blur': 0.35,
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    })
    mapInstance?.addSource('trip-stops', { type: 'geojson', data: data.stops as never })
    mapInstance?.addLayer({
      id: 'trip-stops-dot',
      type: 'circle',
      source: 'trip-stops',
      paint: {
        'circle-color': ['get', 'color'],
        'circle-radius': ['case', ['get', 'active'], 8, 5],
        'circle-stroke-color': '#f7f3e9',
        'circle-stroke-width': 2,
        'circle-opacity': 0.96,
      },
    })
    mapInstance?.addLayer({
      id: 'trip-stops-label',
      type: 'symbol',
      source: 'trip-stops',
      layout: {
        'text-field': ['get', 'name'],
        'text-size': 11,
        'text-offset': [0, 1.15],
        'text-anchor': 'top',
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': '#f2f7f2',
        'text-halo-color': '#25302c',
        'text-halo-width': 1.25,
        'text-opacity': 0.82,
      },
    })
    mapInstance?.on('click', 'trip-stops-dot', (event) => {
      const feature = event.features?.[0]
      const tripId = feature?.properties?.tripId
      const stopIndex = Number(feature?.properties?.stopIndex)
      if (typeof tripId === 'string' && Number.isFinite(stopIndex)) selectTrip(tripId, stopIndex)
    })
    mapInstance?.on('mouseenter', 'trip-stops-dot', () => { if (mapHost) mapHost.style.cursor = 'pointer' })
    mapInstance?.on('mouseleave', 'trip-stops-dot', () => { if (mapHost) mapHost.style.cursor = '' })
    updateMapData()
  })
  mapInstance.on('error', () => {
    mapHost?.closest('.map-canvas')?.classList.remove('has-real-map')
  })
}

function renderMap() {
  const paths = visibleTrips().map((trip) => `
    <path class="route-line" data-route="${trip.id}" d="${routePath(trip.route)}" style="--route-color:${trip.color}" />
  `).join('')
  const markers = visibleTrips().flatMap((trip) => trip.stops.map((stop, index) => {
    const point = project(stop.coordinates)
    return `<button class="map-marker${trip.id === selectedTrip.id && index === activeStop ? ' is-active' : ''}" data-trip="${trip.id}" data-stop="${index}" style="left:${point.x}%;top:${point.y}%;--marker-color:${trip.color}" aria-label="${escapeHtml(stop.name)} · ${escapeHtml(trip.title)}"><span>${escapeHtml(stop.name)}</span></button>`
  })).join('')
  return `
    <div class="maplibre-host" id="maplibre-host" aria-label="真实地图底图"></div>
    <div class="map-fallback">
      <div class="map-grid" aria-hidden="true"></div>
      <div class="map-contours" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      <svg class="route-canvas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path class="map-river" d="M83 5 C67 17 78 30 63 39 C50 47 57 61 40 68 C26 75 21 87 4 96" />
        ${paths}
      </svg>
      <div class="map-label map-label-north">北方山地</div>
      <div class="map-label map-label-east">东南沿海</div>
      <div class="map-markers">${markers}</div>
      <div class="map-compass" aria-hidden="true"><b>N</b><span></span></div>
      <div class="map-scale" aria-hidden="true"><span></span><small>约 500 km</small></div>
    </div>
  `
}

function renderTripList() {
  return visibleTrips().map((trip) => `
    <button class="trip-row${trip.id === selectedTrip.id ? ' is-selected' : ''}" data-select-trip="${trip.id}">
      <span class="trip-row-swatch" style="--trip-color:${trip.color}"></span>
      <span class="trip-row-main"><strong>${escapeHtml(trip.title)}</strong><small>${trip.start.replaceAll('-', '.')} — ${trip.end.replaceAll('-', '.')} · ${escapeHtml(trip.region ?? '中国')}</small></span>
      <span class="trip-row-stats"><b>${trip.days} 天</b><small>${trip.distance.toLocaleString()} km</small></span>
    </button>
  `).join('') || '<p class="empty">这个年份还没有旅程。</p>'
}

function renderDrawer() {
  const trip = selectedTrip
  return `
    <aside class="trip-drawer${selectedTrip ? ' is-open' : ''}" aria-label="${escapeHtml(trip.title)}详情">
      <div class="drawer-cover" style="--cover-color:${trip.color}"><span>${escapeHtml(trip.cover)}</span><em>${trip.year}</em></div>
      <div class="drawer-body">
        <div class="drawer-kicker">${trip.start.replaceAll('-', '.')} — ${trip.end.replaceAll('-', '.')} · ${trip.days} 天</div>
        <h2>${escapeHtml(trip.title)}</h2>
        <p class="drawer-subtitle">${escapeHtml(trip.subtitle)}</p>
        ${trip.sourceLabel ? `<p class="drawer-source">${escapeHtml(trip.sourceLabel)}</p>` : ''}
        <div class="drawer-stats"><span><b>${trip.stops.length}</b> 个地点</span><span><b>${trip.distance.toLocaleString()}</b> km</span><span><b>${trip.days}</b> 天在路上</span></div>
        <div class="drawer-actions"><button class="button button-primary" data-play="${trip.id}">${playing ? '暂停回放' : '播放旅程'}</button><button class="button" data-reset>重置路线</button>${trip.articleUrl ? `<a class="button" href="${escapeHtml(trip.articleUrl)}" target="_blank" rel="noreferrer">查看记录</a>` : ''}</div>
        <div class="timeline" data-timeline>
          ${trip.stops.map((stop, index) => `<button class="timeline-item${index === activeStop ? ' is-active' : ''}" data-stop="${index}"><span class="timeline-dot" style="--dot-color:${trip.color}"></span><span class="timeline-time">${stop.date}</span><span class="timeline-copy"><strong>${escapeHtml(stop.name)} · ${escapeHtml(stop.kind)}</strong><small>${escapeHtml(stop.note)}</small></span></button>`).join('')}
        </div>
      </div>
    </aside>
  `
}

function render() {
  const preservedMapHost = mapHost
  app.innerHTML = `
    <main class="trip-app">
      <section class="map-stage" aria-label="旅程地图">
        <div class="map-heading"><a class="back-link" href="https://malinkang.com/">← 回到博客</a><span class="map-heading-mark">TRAVEL NOTES / ${new Date().getFullYear()}</span></div>
        <div class="map-copy"><span>旅程地图</span><small>把走过的路，留在一张纸上</small></div>
        <div class="map-canvas">${renderMap()}</div>
        <div class="map-toolbar"><button class="icon-button" data-reset title="显示全部路线">⌖</button><button class="icon-button" data-all-play title="播放当前年份">▶</button></div>
        <div class="map-legend"><span><i class="legend-line"></i>自驾路线</span><span><i class="legend-dot"></i>停留地点</span></div>
      </section>
      <section class="trip-panel">
        <header class="panel-header"><div><p class="eyebrow">MY TRIPS / 旅程档案</p><h1>去过的地方</h1></div><span class="panel-count">${visibleTrips().length}<small> trips</small></span></header>
        <div class="year-tabs"><button class="year-tab${selectedYear === 'all' ? ' is-active' : ''}" data-year="all">全部</button>${years.map((year) => `<button class="year-tab${selectedYear === String(year) ? ' is-active' : ''}" data-year="${year}">${year}</button>`).join('')}</div>
        <div class="trip-list">${renderTripList()}</div>
        <footer class="panel-footer"><span>数据来自本地 JSON</span><span>v0.1.0 · Shirebook travel lab</span></footer>
      </section>
      ${renderDrawer()}
    </main>
  `
  const nextMapHost = document.querySelector<HTMLDivElement>('#maplibre-host')
  if (preservedMapHost && nextMapHost) {
    nextMapHost.replaceWith(preservedMapHost)
  } else if (nextMapHost) {
    mapHost = nextMapHost
  }
  bindEvents()
  if (!mapInstance) initMap()
  requestAnimationFrame(() => {
    mapInstance?.resize()
    updateMapData()
  })
}

function selectTrip(id: string, stop = 0) {
  const next = trips.find((trip) => trip.id === id)
  if (!next) return
  selectedTrip = next
  activeStop = stop
  playing = false
  if (playTimer) window.clearInterval(playTimer)
  render()
}

function startPlayback() {
  if (playing) {
    playing = false
    if (playTimer) window.clearInterval(playTimer)
    render()
    return
  }
  playing = true
  activeStop = 0
  render()
  playTimer = window.setInterval(() => {
    activeStop += 1
    if (activeStop >= selectedTrip.stops.length) {
      activeStop = 0
      playing = false
      if (playTimer) window.clearInterval(playTimer)
    }
    render()
  }, 1700)
}

function bindEvents() {
  document.querySelectorAll<HTMLElement>('[data-year]').forEach((button) => button.addEventListener('click', () => {
    selectedYear = button.dataset.year ?? 'all'
    if (!visibleTrips().some((trip) => trip.id === selectedTrip.id)) selectedTrip = visibleTrips()[0] ?? trips[0]
    activeStop = 0
    render()
  }))
  document.querySelectorAll<HTMLElement>('[data-select-trip]').forEach((button) => button.addEventListener('click', () => selectTrip(button.dataset.selectTrip ?? '')))
  document.querySelectorAll<HTMLElement>('[data-trip]').forEach((button) => button.addEventListener('click', () => selectTrip(button.dataset.trip ?? '', Number(button.dataset.stop))))
  document.querySelectorAll<HTMLElement>('[data-stop]').forEach((button) => button.addEventListener('click', () => {
    activeStop = Number(button.dataset.stop)
    render()
  }))
  document.querySelectorAll<HTMLElement>('[data-play]').forEach((button) => button.addEventListener('click', startPlayback))
  document.querySelectorAll<HTMLElement>('[data-reset]').forEach((button) => button.addEventListener('click', () => { activeStop = 0; playing = false; render() }))
  document.querySelectorAll<HTMLElement>('[data-all-play]').forEach((button) => button.addEventListener('click', startPlayback))
}

render()
