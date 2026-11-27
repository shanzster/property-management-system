import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { geoOrthographic, geoPath, geoGraticule10, geoDistance, geoCircle } from 'd3-geo';
import { feature } from 'topojson-client';
import land50 from 'world-atlas/land-50m.json';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { PLACES, PLACE_LIST, seasonFor, upcomingEvents } from '../../data/places';
import { useHomesLive } from '../../services/hospitable';
import { useWeather, describeWeather, localTime } from '../../hooks/useWeather';
import { fmtShort, money } from '../../utils/format';
import './Globe.css';

const LAND = feature(land50, land50.objects.land);
const GRATICULE = geoGraticule10();
const SIZE = 560;
const ARCS = {
  type: 'MultiLineString',
  coordinates: [
    [[PLACES.a22.lon, PLACES.a22.lat], [PLACES.samaya.lon, PLACES.samaya.lat]],
  ],
};
const LABEL = { a22: { dx: 11, dy: 4, anchor: 'start' }, samaya: { dx: -10, dy: -8, anchor: 'end' } };
const MIN_ZOOM = 1;
const MAX_ZOOM = 40;
const TONE_HEX = { yellow: 'var(--cc-yellow)', pink: 'var(--cc-pink)', blue: 'var(--cc-blue)', green: 'var(--cc-green)', coral: 'var(--cc-coral)', muted: 'var(--cc-muted)' };

/** Night side of the planet right now: a 90° circle around the antisolar point. */
function nightPolygon(now) {
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  const dayOfYear = (now - start) / 864e5;
  const declination = 23.44 * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365);
  const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60;
  const subsolarLon = -(utcHours - 12) * 15;
  return geoCircle().center([subsolarLon + 180, -declination]).radius(90)();
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

function GlobeView({ selected, onSelect, zoom, onZoom }) {
  const place = PLACES[selected];
  const [rot, setRot] = useState(() => [-place.lon, -place.lat + 8 / zoom]);
  const rotRef = useRef(rot);
  rotRef.current = rot;
  const drag = useRef(null);
  const anim = useRef(0);
  const svgRef = useRef(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const idleSince = useRef(Date.now());
  const night = useMemo(() => nightPolygon(new Date()), []);

  // Glide to the selected home.
  useEffect(() => {
    const from = rotRef.current;
    const to = [-PLACES[selected].lon, -PLACES[selected].lat + 8 / zoom];
    const dl = wrap(to[0] - from[0]);
    const dp = to[1] - from[1];
    const t0 = performance.now();
    cancelAnimationFrame(anim.current);
    const step = (t) => {
      const k = ease(Math.min(1, (t - t0) / 900));
      setRot([from[0] + dl * k, from[1] + dp * k]);
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
    idleSince.current = Date.now();
    return () => cancelAnimationFrame(anim.current);
  }, [selected, zoom]);

  // Slow spin after 8 s without interaction.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (!drag.current && Date.now() - idleSince.current > 8000) {
        setRot((r) => [r[0] + 0.04, r[1]]);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const projection = useMemo(
    () => geoOrthographic().scale((SIZE / 2 - 16) * zoom).translate([SIZE / 2, SIZE / 2]).rotate(rot).clipAngle(90),
    [rot, zoom],
  );
  const path = useMemo(() => geoPath(projection), [projection]);
  const centre = [-rot[0], -rot[1]];

  // Wheel zoom like a map: the point under the cursor stays under the cursor.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const z0 = zoomRef.current;
      const z1 = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z0 * Math.exp(-e.deltaY * 0.0018)));
      if (z1 === z0) return;
      const r = el.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * SIZE;
      const py = ((e.clientY - r.top) / r.height) * SIZE;
      const rot0 = rotRef.current;
      const before = geoOrthographic().scale((SIZE / 2 - 16) * z0).translate([SIZE / 2, SIZE / 2]).rotate(rot0).clipAngle(90);
      const p = before.invert([px, py]);
      let next = rot0;
      if (p) {
        const after = geoOrthographic().scale((SIZE / 2 - 16) * z1).translate([SIZE / 2, SIZE / 2]).rotate(rot0).clipAngle(90);
        const q = after.invert([px, py]);
        if (q) next = [rot0[0] + wrap(p[0] - q[0]), Math.max(-88, Math.min(88, rot0[1] + (p[1] - q[1])))];
      }
      cancelAnimationFrame(anim.current);
      idleSince.current = Date.now();
      setRot(next);
      onZoom(z1);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onZoom]);

  const onPointerDown = (e) => {
    cancelAnimationFrame(anim.current);
    drag.current = { x: e.clientX, y: e.clientY, rot: rotRef.current };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    const k = 0.35 / zoom;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    setRot([drag.current.rot[0] + dx * k, Math.max(-80, Math.min(80, drag.current.rot[1] - dy * k))]);
    idleSince.current = Date.now();
  };
  const onPointerUp = () => { drag.current = null; idleSince.current = Date.now(); };

  return (
    <svg
      ref={svgRef}
      className="globe__svg"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label="Globe with the three homes marked"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => onZoom(Math.min(MAX_ZOOM, zoom * 2))}
    >
      <defs>
        <radialGradient id="globe-ocean" cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="var(--cc-globe-ocean-hi)" />
          <stop offset="100%" stopColor="var(--cc-globe-ocean-lo)" />
        </radialGradient>
        <radialGradient id="globe-halo" cx="50%" cy="50%" r="50%">
          <stop offset="86%" stopColor="var(--cc-yellow)" stopOpacity="0" />
          <stop offset="100%" stopColor="var(--cc-yellow)" stopOpacity="0.28" />
        </radialGradient>
      </defs>
      <circle cx={SIZE / 2} cy={SIZE / 2} r={(SIZE / 2 - 16) * zoom + 14} fill="url(#globe-halo)" />
      <circle cx={SIZE / 2} cy={SIZE / 2} r={(SIZE / 2 - 16) * zoom} fill="url(#globe-ocean)" />
      <path d={path(GRATICULE)} className="globe__graticule" />
      <path d={path(LAND)} className="globe__land" />
      <path d={path(night)} className="globe__night" />
      <path d={path(ARCS)} className="globe__arc" />
      <circle cx={SIZE / 2} cy={SIZE / 2} r={(SIZE / 2 - 16) * zoom} className="globe__rim" />
      {[...PLACE_LIST].sort((a) => (a.id === selected ? 1 : -1)).map((p) => {
        const visible = geoDistance([p.lon, p.lat], centre) < Math.PI / 2 - 0.03;
        if (!visible) return null;
        const [x, y] = projection([p.lon, p.lat]);
        const active = p.id === selected;
        const lb = LABEL[p.id];
        return (
          <g key={p.id} className={`globe__pin ${active ? 'is-active' : ''}`} transform={`translate(${x} ${y})`} onClick={() => onSelect(p.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onSelect(p.id)} aria-label={p.name}>
            {active && <circle r="14" className="globe__pulse" style={{ color: TONE_HEX[p.tone] }} />}
            <circle r={active ? 6 : 4.5} className="globe__dot" style={{ color: TONE_HEX[p.tone] }} />
            <text x={lb.dx} y={lb.dy} textAnchor={lb.anchor} className="globe__label">{p.short}</text>
          </g>
        );
      })}
    </svg>
  );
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

/** Marketing globe: the three homes on a planet, with season, weather and what is on nearby. */
function Globe() {
  const [params, setParams] = useSearchParams();
  const initial = PLACES[params.get('home')] ? params.get('home') : 'a22';
  const [selected, setSelected] = useState(initial);
  const [zoom, setZoom] = useState(1);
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
  };

  return (
    <div className="page globe">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Globe</h1>
          <p className="page-head__lede">
            Where the homes are and what is happening around them: the season each one is in, the weather right now, and the events that move bookings. Scroll to zoom in like a map, drag to spin, click a pin.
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
              <GlobeView selected={selected} onSelect={select} zoom={zoom} onZoom={setZoom} />
              <div className="globe__zoom seg seg--white" aria-label="Zoom">
                <button type="button" className="seg__btn" onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z / 1.6))} aria-label="Zoom out">−</button>
                <button type="button" className="seg__btn globe__zoom-level" onClick={() => setZoom(1)} title="Reset">{zoom < 10 ? zoom.toFixed(1) : Math.round(zoom)}×</button>
                <button type="button" className="seg__btn" onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z * 1.6))} aria-label="Zoom in">+</button>
              </div>
              <span className="globe__hint muted">Scroll to zoom · drag to spin · double-click to zoom in</span>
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
