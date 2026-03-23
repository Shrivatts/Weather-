// ─── CONFIG ───────────────────────────────────────────────────────────────────
// Get your free key at https://openweathermap.org/api
const API_KEY = '483a97d4bfa68460e6026e1e54a11d72';
const BASE    = 'https://api.openweathermap.org/data/2.5';
const BASE3   = 'https://api.openweathermap.org/data/3.0';

// ─── DATE ─────────────────────────────────────────────────────────────────────
function updateDateTime() {
  const now = new Date();
  document.getElementById('dateTime').textContent =
    now.toLocaleDateString('en-IN', { weekday:'long', year:'numeric', month:'long', day:'numeric' });
}
updateDateTime();

// ─── ICON MAP ─────────────────────────────────────────────────────────────────
function owmIconToFA(iconCode) {
  const map = {
    '01d':'fa-sun','01n':'fa-moon',
    '02d':'fa-cloud-sun','02n':'fa-cloud-moon',
    '03d':'fa-cloud','03n':'fa-cloud',
    '04d':'fa-cloud','04n':'fa-cloud',
    '09d':'fa-cloud-showers-heavy','09n':'fa-cloud-showers-heavy',
    '10d':'fa-cloud-rain','10n':'fa-cloud-rain',
    '11d':'fa-bolt','11n':'fa-bolt',
    '13d':'fa-snowflake','13n':'fa-snowflake',
    '50d':'fa-smog','50n':'fa-smog'
  };
  return map[iconCode] || 'fa-cloud';
}

// ─── INDIAN AQI (CPCB standard) ───────────────────────────────────────────────
// Converts a pollutant concentration to sub-index using CPCB breakpoints
function calcSubIndex(C, breakpoints) {
  for (const [BPlo, BPhi, Ilo, Ihi] of breakpoints) {
    if (C >= BPlo && C <= BPhi) {
      return Math.round(((Ihi - Ilo) / (BPhi - BPlo)) * (C - BPlo) + Ilo);
    }
  }
  // Beyond highest breakpoint — cap at 500
  return 500;
}

// CPCB breakpoints: [Clo, Chi, Ilo, Ihi]
const BP_PM25 = [
  [0,30,0,50],[30,60,51,100],[60,90,101,200],
  [90,120,201,300],[120,250,301,400],[250,500,401,500]
];
const BP_PM10 = [
  [0,50,0,50],[50,100,51,100],[100,250,101,200],
  [250,350,201,300],[350,430,301,400],[430,600,401,500]
];
const BP_NO2 = [
  [0,40,0,50],[40,80,51,100],[80,180,101,200],
  [180,280,201,300],[280,400,301,400],[400,800,401,500]
];
const BP_O3 = [
  [0,50,0,50],[50,100,51,100],[100,168,101,200],
  [168,208,201,300],[208,748,301,400],[748,1000,401,500]
];

function computeIndianAQI(comp) {
  const subIndexes = [
    calcSubIndex(comp.pm2_5, BP_PM25),
    calcSubIndex(comp.pm10,  BP_PM10),
    calcSubIndex(comp.no2,   BP_NO2),
    calcSubIndex(comp.o3,    BP_O3),
  ];
  return Math.max(...subIndexes);
}

function aqiInfo(score) {
  if (score <= 50)  return { label: 'Good',          color: '#10b981' };
  if (score <= 100) return { label: 'Satisfactory',  color: '#84cc16' };
  if (score <= 200) return { label: 'Moderate',      color: '#f59e0b' };
  if (score <= 300) return { label: 'Poor',          color: '#ef4444' };
  if (score <= 400) return { label: 'Very Poor',     color: '#f97316' };
  return               { label: 'Severe',        color: '#7c3aed' };
}

// ─── ERROR BANNER ─────────────────────────────────────────────────────────────
function showError(msg) {
  const el = document.getElementById('errorBanner');
  el.textContent = msg;
  el.style.display = 'block';
  setTimeout(() => { el.style.display = 'none'; }, 5000);
}

// ─── ANIMATE CARD ─────────────────────────────────────────────────────────────
function animateCard(id, fn) {
  const el = document.getElementById(id);
  el.style.opacity = '0';
  el.style.transform = 'translateY(10px)';
  setTimeout(() => {
    fn();
    el.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
    el.style.opacity = '1';
    el.style.transform = 'translateY(0)';
  }, 150);
}

// ─── MAIN FETCH ───────────────────────────────────────────────────────────────
async function fetchWeather() {
  const city = document.getElementById('cityInput').value.trim() || 'Delhi';

  if (API_KEY === 'YOUR_OPENWEATHERMAP_API_KEY') {
    showError('Please add your OpenWeatherMap API key in app.js (API_KEY variable).');
    loadDemoData(city);
    return;
  }

  try {
    // Current weather
    const [curRes, foreRes] = await Promise.all([
      fetch(`${BASE}/weather?q=${encodeURIComponent(city)},IN&units=metric&appid=${API_KEY}`),
      fetch(`${BASE}/forecast?q=${encodeURIComponent(city)},IN&units=metric&cnt=56&appid=${API_KEY}`)
    ]);

    if (!curRes.ok) { showError(`City "${city}" not found. Try Delhi, Lucknow, Jaipur, Chandigarh...`); return; }

    const cur  = await curRes.json();
    const fore = await foreRes.json();

    renderCurrent(cur);
    renderHourly(fore.list);
    renderWeekly(fore.list);

    // AQI (uses lat/lon from current)
    const aqiRes = await fetch(`${BASE}/air_pollution?lat=${cur.coord.lat}&lon=${cur.coord.lon}&appid=${API_KEY}`);
    if (aqiRes.ok) {
      const aqi = await aqiRes.json();
      renderAQI(aqi.list[0]);
    }

    // Pan map to searched city
    if (window.indiaMap) {
      window.indiaMap.setView([cur.coord.lat, cur.coord.lon], 7);
    }

  } catch (e) {
    showError('Network error. Check your connection or API key.');
    console.error(e);
  }
}

// ─── RENDER CURRENT ───────────────────────────────────────────────────────────
function renderCurrent(d) {
  animateCard('mainCard', () => {
    document.getElementById('cityName').textContent    = `${d.name}, ${d.sys.country}`;
    document.getElementById('temperature').textContent = `${Math.round(d.main.temp)}°`;
    document.getElementById('condition').textContent   = d.weather[0].description.replace(/\b\w/g, c => c.toUpperCase());
    document.getElementById('weatherIcon').innerHTML   = `<i class="fa-solid ${owmIconToFA(d.weather[0].icon)}"></i>`;
    document.getElementById('humidity').textContent    = `${d.main.humidity}%`;
    document.getElementById('wind').textContent        = `${Math.round(d.wind.speed * 3.6)} km/h`;
    document.getElementById('visibility').textContent  = `${(d.visibility / 1000).toFixed(1)} km`;
    document.getElementById('pressure').textContent    = `${d.main.pressure} hPa`;
    document.getElementById('feelsLike').textContent   = `${Math.round(d.main.feels_like)}°`;
    document.getElementById('highLow').textContent     = `${Math.round(d.main.temp_max)}° / ${Math.round(d.main.temp_min)}°`;

    // Sunrise / Sunset (OWM returns UTC unix timestamps)
    const fmt = ts => new Date(ts * 1000).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    document.getElementById('sunTimes').textContent = `${fmt(d.sys.sunrise)} / ${fmt(d.sys.sunset)}`;

    // Fetch UV from Open-Meteo (free, no key)
    fetchUV(d.coord.lat, d.coord.lon);
  });
}

// ─── UV INDEX (Open-Meteo — free, no API key needed) ─────────────────────────
async function fetchUV(lat, lon) {
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=uv_index&timezone=auto`
    );
    if (!res.ok) return;
    const data = await res.json();
    const uv   = data.current?.uv_index;
    if (uv == null) return;

    const rounded = Math.round(uv * 10) / 10;
    let label = '';
    if (uv <= 2)       label = 'Low';
    else if (uv <= 5)  label = 'Moderate';
    else if (uv <= 7)  label = 'High';
    else if (uv <= 10) label = 'Very High';
    else               label = 'Extreme';

    document.getElementById('uvIndex').textContent = `${rounded} · ${label}`;
  } catch (e) { /* silent fail */ }
}

// ─── RENDER HOURLY ────────────────────────────────────────────────────────────
function renderHourly(list) {
  const container = document.getElementById('hourlyScroll');
  const next9 = list.slice(0, 9);
  container.innerHTML = next9.map((item, i) => {
    const time = i === 0 ? 'Now' : new Date(item.dt * 1000).toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit', hour12:true });
    return `
      <div class="hourly-card ${i === 0 ? 'active' : ''}">
        <span>${time}</span>
        <i class="fa-solid ${owmIconToFA(item.weather[0].icon)}"></i>
        <span>${Math.round(item.main.temp)}°</span>
      </div>`;
  }).join('');

  container.querySelectorAll('.hourly-card').forEach(card => {
    card.addEventListener('click', () => {
      container.querySelectorAll('.hourly-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
    });
  });
}

// ─── RENDER WEEKLY ────────────────────────────────────────────────────────────
function renderWeekly(list) {
  // Group by day
  const days = {};
  list.forEach(item => {
    const day = new Date(item.dt * 1000).toLocaleDateString('en-IN', { weekday:'short' });
    if (!days[day]) days[day] = [];
    days[day].push(item);
  });

  const container = document.getElementById('weeklyGrid');
  container.innerHTML = Object.entries(days).slice(0, 7).map(([day, items]) => {
    const temps  = items.map(i => i.main.temp);
    const high   = Math.round(Math.max(...temps));
    const low    = Math.round(Math.min(...temps));
    const rain   = Math.round(items.reduce((a, i) => a + (i.pop || 0), 0) / items.length * 100);
    const icon   = owmIconToFA(items[Math.floor(items.length / 2)].weather[0].icon);
    return `
      <div class="day-card">
        <span class="day">${day}</span>
        <i class="fa-solid ${icon}"></i>
        <div class="temp-range"><span class="high">${high}°</span><span class="low">${low}°</span></div>
        <div class="rain-chance"><i class="fa-solid fa-droplet"></i> ${rain}%</div>
      </div>`;
  }).join('');
}

// ─── RENDER AQI ───────────────────────────────────────────────────────────────
function renderAQI(data) {
  const comp  = data.components;
  const score = computeIndianAQI(comp);
  const info  = aqiInfo(score);

  document.getElementById('aqiScore').textContent = score;
  const label = document.getElementById('aqiLabel');
  label.textContent = info.label;
  label.style.color = info.color;
  document.getElementById('aqiScore').style.background = `linear-gradient(135deg, ${info.color}, var(--blue))`;
  document.getElementById('aqiScore').style.webkitBackgroundClip = 'text';
  document.getElementById('aqiScore').style.webkitTextFillColor  = 'transparent';

  const set = (id, barId, val, max) => {
    document.getElementById(id).textContent = `${val.toFixed(1)} µg`;
    setTimeout(() => { document.getElementById(barId).style.width = `${Math.min((val / max) * 100, 100)}%`; }, 300);
  };
  set('val-pm25', 'bar-pm25', comp.pm2_5, 250);
  set('val-pm10', 'bar-pm10', comp.pm10,  430);
  set('val-o3',   'bar-o3',   comp.o3,    748);
  set('val-no2',  'bar-no2',  comp.no2,   400);
}

// ─── DEMO DATA (when no API key) ──────────────────────────────────────────────
function loadDemoData(city) {
  document.getElementById('cityName').textContent    = city || 'Delhi, IN';
  document.getElementById('temperature').textContent = '34°';
  document.getElementById('condition').textContent   = 'Haze';
  document.getElementById('weatherIcon').innerHTML   = '<i class="fa-solid fa-smog"></i>';
  document.getElementById('humidity').textContent    = '58%';
  document.getElementById('wind').textContent        = '18 km/h';
  document.getElementById('visibility').textContent  = '3.5 km';
  document.getElementById('pressure').textContent    = '1006 hPa';
  document.getElementById('feelsLike').textContent   = '38°';
  document.getElementById('highLow').textContent     = '37° / 26°';
  document.getElementById('aqiScore').textContent    = '4';
  document.getElementById('aqiLabel').textContent    = 'Poor';
}

// ─── LEAFLET MAP ──────────────────────────────────────────────────────────────
let weatherLayer = null;

function initMap() {
  const map = L.map('indiaMap', {
    center: [22.5, 80.0],
    zoom: 5,
    minZoom: 4,
    maxZoom: 9,
    zoomControl: true,
  });

  window.indiaMap = map;

  // Dark base tiles
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '© OpenStreetMap © CARTO',
    subdomains: 'abcd',
    maxZoom: 19
  }).addTo(map);

  // Initial temperature layer
  addWeatherLayer(map, 'temp_new');
}

function addWeatherLayer(map, layer) {
  if (weatherLayer) map.removeLayer(weatherLayer);
  weatherLayer = L.tileLayer(
    `https://tile.openweathermap.org/map/${layer}/{z}/{x}/{y}.png?appid=${API_KEY === 'YOUR_OPENWEATHERMAP_API_KEY' ? 'demo' : API_KEY}`,
    { opacity: 0.75, attribution: '© OpenWeatherMap' }
  ).addTo(map);
}

function setLayer(layer, btn) {
  document.querySelectorAll('.map-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  if (window.indiaMap) addWeatherLayer(window.indiaMap, layer);

  // Update legend visibility
  const legend = document.querySelector('.map-legend');
  legend.style.display = layer === 'temp_new' ? 'flex' : 'none';
}

// ─── INIT ─────────────────────────────────────────────────────────────────────
const cityInput     = document.getElementById('cityInput');
const suggList      = document.getElementById('suggestionsList');
let debounceTimer   = null;
let highlightIndex  = -1;

// Debounced autocomplete using OWM Geocoding API
cityInput.addEventListener('input', () => {
  clearTimeout(debounceTimer);
  const q = cityInput.value.trim();
  if (q.length < 2) { closeSuggestions(); return; }
  debounceTimer = setTimeout(() => fetchSuggestions(q), 300);
});

async function fetchSuggestions(q) {
  try {
    const res = await fetch(
      `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(q)}&limit=6&appid=${API_KEY}`
    );
    if (!res.ok) return;
    const data = await res.json();
    renderSuggestions(data);
  } catch (e) { /* silent */ }
}

function renderSuggestions(results) {
  highlightIndex = -1;
  if (!results.length) { closeSuggestions(); return; }

  suggList.innerHTML = results.map((r, i) => {
    const region = [r.state, r.country].filter(Boolean).join(', ');
    return `
      <li data-name="${r.name}" data-lat="${r.lat}" data-lon="${r.lon}" data-index="${i}">
        <i class="fa-solid fa-location-dot"></i>
        <span class="suggestion-name">${r.name}</span>
        <span class="suggestion-region">${region}</span>
      </li>`;
  }).join('');

  suggList.querySelectorAll('li').forEach(li => {
    li.addEventListener('mousedown', (e) => {
      e.preventDefault();
      selectSuggestion(li.dataset.name, parseFloat(li.dataset.lat), parseFloat(li.dataset.lon));
    });
  });

  suggList.classList.add('open');
}

function selectSuggestion(name, lat, lon) {
  cityInput.value = name;
  closeSuggestions();
  fetchWeatherByCoords(lat, lon, name);
}

function closeSuggestions() {
  suggList.classList.remove('open');
  suggList.innerHTML = '';
  highlightIndex = -1;
}

// Keyboard navigation
cityInput.addEventListener('keydown', e => {
  const items = suggList.querySelectorAll('li');
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    highlightIndex = Math.min(highlightIndex + 1, items.length - 1);
    updateHighlight(items);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    highlightIndex = Math.max(highlightIndex - 1, -1);
    updateHighlight(items);
  } else if (e.key === 'Enter') {
    if (highlightIndex >= 0 && items[highlightIndex]) {
      const li = items[highlightIndex];
      selectSuggestion(li.dataset.name, parseFloat(li.dataset.lat), parseFloat(li.dataset.lon));
    } else {
      fetchWeather();
    }
  } else if (e.key === 'Escape') {
    closeSuggestions();
  }
});

function updateHighlight(items) {
  items.forEach((li, i) => li.classList.toggle('highlighted', i === highlightIndex));
}

// Close on outside click
document.addEventListener('click', e => {
  if (!e.target.closest('.search-wrapper')) closeSuggestions();
});

// ─── FETCH BY COORDS (used when suggestion is selected) ───────────────────────
async function fetchWeatherByCoords(lat, lon, cityName) {
  try {
    const [curRes, foreRes] = await Promise.all([
      fetch(`${BASE}/weather?lat=${lat}&lon=${lon}&units=metric&appid=${API_KEY}`),
      fetch(`${BASE}/forecast?lat=${lat}&lon=${lon}&units=metric&cnt=56&appid=${API_KEY}`)
    ]);

    if (!curRes.ok) { showError(`Could not load weather for "${cityName}".`); return; }

    const cur  = await curRes.json();
    const fore = await foreRes.json();

    renderCurrent(cur);
    renderHourly(fore.list);
    renderWeekly(fore.list);

    const aqiRes = await fetch(`${BASE}/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`);
    if (aqiRes.ok) { const aqi = await aqiRes.json(); renderAQI(aqi.list[0]); }

    if (window.indiaMap) window.indiaMap.setView([lat, lon], 7);
  } catch (e) {
    showError('Network error. Check your connection.');
    console.error(e);
  }
}

window.addEventListener('load', () => {
  initMap();
  fetchWeather();
});
