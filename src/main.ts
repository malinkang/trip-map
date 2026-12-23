import './style.css'
import tripsData from './data/trips.json'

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

function renderMap() {
  const paths = visibleTrips().map((trip) => `
    <path class="route-line" data-route="${trip.id}" d="${routePath(trip.route)}" style="--route-color:${trip.color}" />
  `).join('')
  const markers = visibleTrips().flatMap((trip) => trip.stops.map((stop, index) => {
    const point = project(stop.coordinates)
    return `<button class="map-marker${trip.id === selectedTrip.id && index === activeStop ? ' is-active' : ''}" data-trip="${trip.id}" data-stop="${index}" style="left:${point.x}%;top:${point.y}%;--marker-color:${trip.color}" aria-label="${escapeHtml(stop.name)} · ${escapeHtml(trip.title)}"><span>${escapeHtml(stop.name)}</span></button>`
  })).join('')
  return `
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
  `
}

function renderTripList() {
  return visibleTrips().map((trip) => `
    <button class="trip-row${trip.id === selectedTrip.id ? ' is-selected' : ''}" data-select-trip="${trip.id}">
      <span class="trip-row-swatch" style="--trip-color:${trip.color}"></span>
      <span class="trip-row-main"><strong>${escapeHtml(trip.title)}</strong><small>${trip.start.replaceAll('-', '.')} — ${trip.end.replaceAll('-', '.')}</small></span>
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
        <div class="drawer-stats"><span><b>${trip.stops.length}</b> 个地点</span><span><b>${trip.distance.toLocaleString()}</b> km</span><span><b>${trip.days}</b> 天在路上</span></div>
        <div class="drawer-actions"><button class="button button-primary" data-play="${trip.id}">${playing ? '暂停回放' : '播放旅程'}</button><button class="button" data-reset>重置路线</button></div>
        <div class="timeline" data-timeline>
          ${trip.stops.map((stop, index) => `<button class="timeline-item${index === activeStop ? ' is-active' : ''}" data-stop="${index}"><span class="timeline-dot" style="--dot-color:${trip.color}"></span><span class="timeline-time">${stop.date}</span><span class="timeline-copy"><strong>${escapeHtml(stop.name)} · ${escapeHtml(stop.kind)}</strong><small>${escapeHtml(stop.note)}</small></span></button>`).join('')}
        </div>
      </div>
    </aside>
  `
}

function render() {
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
  bindEvents()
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
  document.querySelectorAll<HTMLElement>('[data-reset]').forEach((button) => button.addEventListener('click', () => render()))
}

render()
