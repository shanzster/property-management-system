import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Map as MapLibreMap, Marker, NavigationControl, ScaleControl, setWorkerUrl } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { PLACES, PLACE_LIST, seasonFor, upcomingEvents } from '../../data/places';
import { useHomesLive } from '../../services/hospitable';
import { useWeather, describeWeather, localTime } from '../../hooks/useWeather';
import { fmtShort, money } from '../../utils/format';
import './Globe.css';

/*
 * A real globe: satellite imagery (or the street map) on a sphere, zoomable
 * from the whole planet down to the driveway. Tiles come from Esri's public
 * World Imagery / World Street Map services, rendered by MapLibre GL with the
 * globe projection. No API key.
 */
// MapLibre finds its worker next to its own file, which a bundler moves; name it outright.
setWorkerUrl(maplibreWorkerUrl);

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const LAYERS = {
  satellite: {
    label: 'Satellite',
    base: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`,
    labels: `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`,
    attribution: 'Imagery © Esri, Maxar, Earthstar Geographics · Labels © Esri',
  },
  streets: {
    label: 'Map',
    base: `${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`,
    labels: null,
    attribution: 'Map © Esri, HERE, Garmin, OpenStreetMap contributors',
  },
};

function styleFor(kind) {
  const L = LAYERS[kind] ?? LAYERS.satellite;
  const sources = { base: { type: 'raster', tiles: [L.base], tileSize: 256, maxzoom: 19, attribution: L.attribution } };
  const layers = [
    { id: 'space', type: 'background', paint: { 'background-color': '#05080d' } },
    { id: 'base', type: 'raster', source: 'base', paint: { 'raster-fade-duration': 150 } },
  ];
  if (L.labels) {
    sources.labels = { type: 'raster', tiles: [L.labels], tileSize: 256, maxzoom: 19 };
    layers.push({ id: 'labels', type: 'raster', source: 'labels' });
  }
  return {
    version: 8,
    projection: { type: 'globe' },
    sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] },
    sources,
    layers,
  };
}

const TONE_HEX = { yellow: 'var(--cc-yellow)', pink: 'var(--cc-pink)', blue: 'var(--cc-blue)', green: 'var(--cc-green)', coral: 'var(--cc-coral)', muted: '#d6dde6' };
const HOME_ZOOM = 12; // the town and the roads around the house

/** The pins: the homes, plus where the team sits. */
const PINS = [
  ...PLACE_LIST.map((p) => ({ id: p.id, lon: p.lon, lat: p.lat, label: p.short, title: `${p.name} · ${p.town}`, tone: p.tone, home: true })),
  { id: 'team', lon: 120.984, lat: 14.6, label: 'Team · PH', title: 'The team · Philippines', tone: 'muted', home: false, zoom: 6 },
];

/** Quick jumps under the map. */
const VIEWS = [
  { id: 'a22', label: 'Bethel · A22', center: [PLACES.a22.lon, PLACES.a22.lat], zoom: HOME_ZOOM },
  { id: 'samaya', label: 'Sedona · Samaya', center: [PLACES.samaya.lon, PLACES.samaya.lat], zoom: HOME_ZOOM },
  { id: 'boston', label: 'Boston', center: [-71.06, 42.36], zoom: 10 },
  { id: 'newengland', label: 'New England', center: [-71.3, 43.3], zoom: 6 },
  { id: 'philippines', label: 'Philippines', center: [121.8, 12.6], zoom: 5 },
  { id: 'world', label: 'Whole planet', center: [-60, 25], zoom: 1.4 },
];

/**
 * The map itself. `target` ({ center, zoom, n }) flies the camera whenever it
 * changes; `selected` highlights that home's pin; `layer` picks the imagery.
 */
function GlobeView({ selected, onSelect, layer, target }) {
  const boxRef = useRef(null);
  const mapRef = useRef(null);
  const markers = useRef({});
  const idle = useRef(0);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const home = PLACES[selected];
    const map = new MapLibreMap({
      container: boxRef.current,
      style: styleFor(layer),
      center: [home.lon, home.lat],
      zoom: 1.4,
      minZoom: 1,
      maxZoom: 19,
      attributionControl: { compact: true },
      canvasContextAttributes: { antialias: true },
    });
    mapRef.current = map;
    map.addControl(new NavigationControl({ visualizePitch: false, showCompass: false }), 'top-right');
    map.addControl(new ScaleControl({ unit: 'imperial' }), 'bottom-right');

    PINS.forEach((p) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `gpin ${p.home ? '' : 'gpin--soft'}`;
      el.style.setProperty('--pin', TONE_HEX[p.tone] ?? TONE_HEX.muted);
      el.title = p.title;
      el.setAttribute('aria-label', p.title);
      el.innerHTML = '<span class="gpin__dot"></span><span class="gpin__label"></span>';
      el.querySelector('.gpin__label').textContent = p.label;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (p.home) onSelectRef.current(p.id);
        else map.flyTo({ center: [p.lon, p.lat], zoom: p.zoom ?? 6, duration: 2400, essential: true });
      });
      markers.current[p.id] = new Marker({ element: el, anchor: 'left', offset: [-7, 0], opacityWhenCovered: '0' }).setLngLat([p.lon, p.lat]).addTo(map);
    });

    // Left alone while zoomed out, the planet turns slowly. Any touch stops it.
    const spin = () => {
      if (map.getZoom() <= 3 && !map.isMoving()) {
        const c = map.getCenter();
        map.easeTo({ center: [c.lng + 45, c.lat], duration: 30000, easing: (t) => t, essential: true });
      }
      idle.current = window.setTimeout(spin, 30000);
    };
    const rest = () => { window.clearTimeout(idle.current); idle.current = window.setTimeout(spin, 15000); };
    // A real gesture already interrupts the spin (MapLibre stops camera animations when a handler
    // takes over). Calling map.stop() here as well cut the wheel's own zoom animation short on
    // every notch, which made zooming out a slog. Only the idle timer needs resetting.
    map.on('movestart', (e) => { if (e.originalEvent) rest(); });
    // Snappier wheel and trackpad zoom than the defaults (1/450 and 1/100): the planet is a long way from a house.
    map.scrollZoom.setWheelZoomRate(1 / 220);
    map.scrollZoom.setZoomRate(1 / 60);

    // First look: from space down to the selected home.
    map.once('load', () => {
      setReady(true);
      map.flyTo({ center: [home.lon, home.lat], zoom: HOME_ZOOM, duration: 4000, essential: true });
      rest();
    });

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(boxRef.current);
    return () => {
      window.clearTimeout(idle.current);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // The map is created once; later changes arrive through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (map && ready) map.setStyle(styleFor(layer));
  }, [layer, ready]);

  useEffect(() => {
    Object.entries(markers.current).forEach(([id, m]) => m.getElement().classList.toggle('is-active', id === selected));
  }, [selected]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !target) return;
    window.clearTimeout(idle.current);
    map.stop();
    map.flyTo({ center: target.center, zoom: target.zoom, duration: 2800, essential: true });
  }, [target]);

  return <div ref={boxRef} className="globe__map" role="application" aria-label="Globe with the homes marked" />;
}

function SeasonBlock({ season }) {
  return (
    <div className="globe__season">
      <div className="globe__season-head">
        <span className={`chip chip--${season.tone === 'muted' ? 'white' : season.tone}`}>{season.label}</span>
        <span className="muted">season now</span>
      </div>
      <p className="globe__season-note">{season.note}</p>
      <div className="eyebrow" style={{ marginTop: '0.6rem' }}>Post this month</div>
      <ul className="globe__ideas">
        {season.ideas.map((i) => <li key={i}><Icon name="sparkle" size={12} /> {i}</li>)}
      </ul>
    </div>
  );
}

function WeatherBlock({ w, place }) {
  const now = describeWeather(w.code);
  const today = w.days[0];
  return (
    <div className="globe__weather">
      <div className="globe__weather-now">
        <span className="globe__weather-icon"><Icon name={now.icon} size={28} strokeWidth={1.6} /></span>
        <span className="globe__weather-temp">{w.temp}°</span>
        <span className="globe__weather-meta">
          <span className="globe__weather-label">{now.label}</span>
          <span className="muted">H {today.max}° · L {today.min}° · wind {w.wind} mph · {w.humidity}% rh</span>
          <span className="muted">sunrise {today.sunrise} · sunset {today.sunset} · {localTime(place.tz)} local</span>
        </span>
      </div>
      <div className="globe__days">
        {w.days.map((d, i) => {
          const dd = describeWeather(d.code);
          return (
            <div key={d.date} className="globe__day" title={`${dd.label}, ${d.rain}% precipitation`}>
              <span className="globe__day-name">{i === 0 ? 'Today' : new Date(d.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })}</span>
              <Icon name={dd.icon} size={16} />
              <span className="globe__day-temp">{d.max}°<span className="muted">/{d.min}°</span></span>
              {d.rain >= 40 && <span className="globe__day-rain">{d.rain}%</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const DEMAND_TONE = { high: 'coral', medium: 'yellow', low: 'white' };

function EventList({ place }) {
  const events = upcomingEvents(place);
  return (
    <ul className="globe__events">
      {events.map((e) => (
        <li key={e.name + e.start} className="globe__event">
          <span className="globe__event-when">
            <strong>{e.daysUntil <= 0 ? 'Now' : `${e.daysUntil}d`}</strong>
            <span className="muted">{fmtShort(new Date(e.start + 'T12:00:00'))}{e.end !== e.start ? ` – ${fmtShort(new Date(e.end + 'T12:00:00'))}` : ''}</span>
          </span>
          <span className="globe__event-main">
            <span className="globe__event-name">{e.name} <span className={`chip chip--${DEMAND_TONE[e.demand]}`}>{e.demand} demand</span></span>
            <span className="muted">{e.kind} · {e.where}{e.miles ? ` · ${e.miles} mi` : ''}</span>
            <span className="globe__event-angle">{e.angle}</span>
          </span>
        </li>
      ))}
      {events.length === 0 && <li className="empty">Nothing on the calendar yet.</li>}
    </ul>
  );
}

/** Marketing globe: the homes on the real planet, with season, weather and what is on nearby. */
function Globe() {
  const [params, setParams] = useSearchParams();
  const initial = PLACES[params.get('home')] ? params.get('home') : 'a22';
  const [selected, setSelected] = useState(initial);
  const [layer, setLayer] = useState('satellite');
  const [target, setTarget] = useState(null);
  const flyTo = (v) => setTarget({ center: v.center, zoom: v.zoom, n: Date.now() });
  const weather = useWeather();
  const place = PLACES[selected];
  const w = weather.byId[selected];
  const season = seasonFor(place);
  const homesLive = useHomesLive();
  const hl = homesLive.homes[selected];
  const live = hl.live;
  const next = hl.next;

  const select = (id) => {
    setSelected(id);
    setParams({ home: id }, { replace: true });
    flyTo({ center: [PLACES[id].lon, PLACES[id].lat], zoom: HOME_ZOOM });
  };

  return (
    <div className="page globe">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Globe</h1>
          <p className="page-head__lede">
            Where the homes are and what is happening around them: the season each one is in, the weather right now, and the events that move bookings. It is the real planet: scroll to zoom from space down to the street, drag to spin, click a pin.
          </p>
        </div>
        <div className="page-head__tools">
          <span className={`chip ${weather.source === 'live' ? 'chip--green' : weather.source === 'loading' ? 'chip--white' : 'chip--yellow'}`}>
            <span className={`dot ${weather.source === 'live' ? 'dot--live' : ''}`} />
            {weather.source === 'live' ? 'Live weather · Open-Meteo' : weather.source === 'loading' ? 'Fetching weather…' : 'Offline · sample weather'}
          </span>
        </div>
      </div>

      <div className="globe__layout">
        <div className="globe__left">
          <Panel tone="white" flush className="globe__stage">
            <div className="globe__stage-inner">
              <GlobeView selected={selected} onSelect={select} layer={layer} target={target} />
              <div className="globe__layer seg seg--white" aria-label="Imagery">
                {Object.entries(LAYERS).map(([id, l]) => (
                  <button type="button" key={id} className={`seg__btn ${layer === id ? 'is-active' : ''}`} onClick={() => setLayer(id)} aria-pressed={layer === id}>{l.label}</button>
                ))}
              </div>
            </div>
            <div className="globe__views">
              <span className="eyebrow">Fly to</span>
              {VIEWS.map((v) => (
                <button type="button" key={v.id} className={`chip ${PLACES[v.id] && v.id === selected ? 'chip--yellow' : 'chip--ghost'} globe__view`} onClick={() => (PLACES[v.id] ? select(v.id) : flyTo(v))}>{v.label}</button>
              ))}
            </div>
            <div className="globe__legend">
              {PLACE_LIST.map((p) => {
                const pw = weather.byId[p.id];
                const d = describeWeather(pw.code);
                const s = homesLive.homes[p.id].live;
                return (
                  <button type="button" key={p.id} className={`globe__home ${p.id === selected ? 'is-active' : ''}`} onClick={() => select(p.id)}>
                    <span className={`dot dot--${p.tone}`} />
                    <span className="globe__home-main">
                      <span className="globe__home-name">{p.name} <span className="muted">· {p.town}</span></span>
                      <span className="globe__home-meta"><span className={`status__led status__led--${s.tone}`} /> {s.label} · {localTime(p.tz)}</span>
                    </span>
                    <span className="globe__home-weather"><Icon name={d.icon} size={15} /> {pw.temp}°</span>
                  </button>
                );
              })}
            </div>
          </Panel>
        </div>

        <aside className="globe__rail">
          <Panel tone={place.tone} shape="blob" className="globe__card">
            <div className="globe__card-head">
              <div>
                <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>{place.short} · {place.region}</div>
                <h2 className="globe__card-title">{place.name}</h2>
                <div className="panel__sub">{place.town} · {place.lat.toFixed(2)}°, {Math.abs(place.lon).toFixed(2)}°W · {place.elevationFt.toLocaleString()} ft</div>
              </div>
              <span className={`chip chip--${live.tone === 'muted' ? 'white' : live.tone}`}>{live.label}</span>
            </div>
            <div className="globe__facts">
              <div><span className="stat__value">{hl.occupancy30 == null ? '—' : `${Math.round(hl.occupancy30 * 100)}%`}</span><span className="stat__label">Occ. 30d</span></div>
              <div><span className="stat__value">{hl.revenueMtd == null ? '—' : money(hl.revenueMtd)}</span><span className="stat__label">Rev. MTD</span></div>
              <div><span className="stat__value">{next ? fmtShort(next.checkIn) : '—'}</span><span className="stat__label">Next arrival{next ? ` · ${next.guests} guests` : ''}</span></div>
            </div>
            <div className="globe__travel muted"><Icon name="pin" size={12} /> {place.airport} · {place.drive}</div>
          </Panel>

          <Panel tone="white" title="Season" sub={`${place.town}, ${new Date().toLocaleDateString('en-US', { month: 'long' })}`}>
            <SeasonBlock season={season} />
          </Panel>

          <Panel tone="white" title="Weather" sub={weather.source === 'live' ? 'Open-Meteo, refreshed every 30 min' : 'Sample until online'}>
            <WeatherBlock w={w} place={place} />
          </Panel>

          <Panel tone="white" title="What's on nearby" sub="Confirm a date before you build on it" action={<Link to="/pms/social" className="link" style={{ fontSize: '0.74rem' }}>Plan posts</Link>}>
            <EventList place={place} />
          </Panel>
        </aside>
      </div>
    </div>
  );
}

export default Globe;
