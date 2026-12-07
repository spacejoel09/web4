const API_KEY = 'd43117578d534914a9ad61b7e42cfa14';
const DEFAULT_CENTER = {name:'Bishkek', lat:42.8746, lon:74.5698};
let searchCenter = {...DEFAULT_CENTER};
const CATEGORIES = 'catering.restaurant,catering.cafe,catering.fast_food';

const map = L.map('map', {zoomControl: false}).setView([searchCenter.lat, searchCenter.lon], 13);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

const markers = L.layerGroup().addTo(map);
const results = document.querySelector('#results');
const search = document.querySelector('#search');
const categoryFilter = document.querySelector('#category');
const radiusFilter = document.querySelector('#radius');
const sortFilter = document.querySelector('#sort');
const loading = document.querySelector('#loading');
let places = [];
let selectedId = null;

const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[char]));

function categoryOf(place) {
  const categories = place.categories || [];
  if (categories.some(value => value.includes('fast_food'))) return 'fast_food';
  if (categories.some(value => value.includes('cafe'))) return 'cafe';
  return 'restaurant';
}

function mapPlace(feature) {
  const properties = feature.properties || {};
  const [lon, lat] = feature.geometry.coordinates;
  const contact = properties.contact || {};
  const raw = properties.datasource?.raw || {};
  return {
    id: properties.place_id || `${lat},${lon}`,
    name: properties.name || properties.address_line1 || 'Restaurant',
    lat, lon,
    address: properties.formatted || [properties.address_line1, properties.address_line2].filter(Boolean).join(', ') || 'Bishkek',
    categories: properties.categories || [],
    phone: contact.phone || raw.phone || '',
    website: contact.website || raw.website || '',
    email: contact.email || raw.email || '',
    description: properties.description || raw.description || '',
    hours: properties.opening_hours || raw.opening_hours || 'Hours not listed',
    rating: properties.rating || raw.rating || null,
    distance: distanceFromCenter(lat, lon)
  };
}

function distanceFromCenter(lat, lon) {
  const radians = degrees => degrees * Math.PI / 180;
  const dLat = radians(lat - searchCenter.lat);
  const dLon = radians(lon - searchCenter.lon);
  const haversine = Math.sin(dLat / 2) ** 2 + Math.cos(radians(searchCenter.lat)) * Math.cos(radians(lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function visiblePlaces() {
  const query = search.value.trim().toLowerCase();
  return places.filter(place => {
    const matchesText = !query || `${place.name} ${place.address}`.toLowerCase().includes(query);
    const matchesCategory = categoryFilter.value === 'all' || categoryOf(place) === categoryFilter.value;
    return matchesText && matchesCategory;
  }).sort((a, b) => sortFilter.value === 'name'
    ? a.name.localeCompare(b.name)
    : a.distance - b.distance);
}

function markerIcon() {
  return L.divIcon({
    className: '',
    html: '<div class="pin-icon"><svg viewBox="0 0 26 36"><path fill="#c92320" d="M13 0C5.82 0 0 5.82 0 13c0 9.1 13 23 13 23s13-13.9 13-23C26 5.82 20.18 0 13 0Z"/><circle cx="13" cy="13" r="4.7" fill="white"/></svg></div>',
    iconSize: [26, 36], iconAnchor: [13, 35], popupAnchor: [0, -34]
  });
}

function popup(place) {
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}`;
  const rating = place.rating
    ? `${Number(place.rating).toFixed(1)} ★`
    : `${escapeHTML(categoryOf(place).replace('_', ' '))} · ${place.distance.toFixed(1)} km`;
  const phone = place.phone
    ? `<div class="popup-line"><span>♧</span><a href="tel:${escapeHTML(place.phone)}">${escapeHTML(place.phone)}</a></div>`
    : '';
  const website = place.website
    ? `<div class="popup-line"><span>↗</span><a target="_blank" rel="noreferrer" href="${escapeHTML(place.website)}">Website</a></div>`
    : '';
  const email = place.email
    ? `<div class="popup-line"><span>✉</span><a href="mailto:${escapeHTML(place.email)}">${escapeHTML(place.email)}</a></div>`
    : '';
  const description = place.description
    ? `<p class="popup-description">${escapeHTML(place.description)}</p>`
    : '';

  return `<div class="popup-card">
    <h3 class="popup-title">${escapeHTML(place.name)}</h3>
    <div class="popup-rating">${rating}</div>
    <div class="popup-address">${escapeHTML(place.address)}</div>
    <div class="popup-line"><span>◇</span><a target="_blank" rel="noreferrer" href="${directions}">Directions</a></div>
    ${phone}${website}${email}${description}
    <p class="popup-hours"><strong>Opening Hours</strong><span>${escapeHTML(place.hours)}</span></p>
    <a class="popup-directions-button" target="_blank" rel="noreferrer" href="${directions}">Directions</a>
  </div>`;
}

function card(place) {
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}`;
  const rating = place.rating
    ? `${Number(place.rating).toFixed(1)} <span class="stars">★</span><span class="muted-stars">☆☆☆☆</span>`
    : `${escapeHTML(categoryOf(place).replace('_', ' '))} <span class="muted-stars">· ${place.distance.toFixed(1)} km</span>`;
  const website = place.website
    ? `<div class="info-row"><span class="ico">↗</span><a target="_blank" rel="noreferrer" href="${escapeHTML(place.website)}">Website</a></div>`
    : '';
  const phone = place.phone
    ? `<div class="info-row"><span class="ico">♧</span><a href="tel:${escapeHTML(place.phone)}">${escapeHTML(place.phone)}</a></div>`
    : '';
  const email = place.email
    ? `<div class="info-row"><span class="ico">✉</span><a href="mailto:${escapeHTML(place.email)}">${escapeHTML(place.email)}</a></div>`
    : '';
  const detail = place.description || place.categories
    .filter(item => item.startsWith('catering.'))
    .map(item => item.split('.').at(-1).replaceAll('_', ' ')).join(' · ') || 'Restaurant';
  return `<article class="card ${selectedId === place.id ? 'selected' : ''}" data-id="${escapeHTML(place.id)}">
    <h3 class="card-title">${escapeHTML(place.name)}</h3>
    <div class="rating">${rating}</div>
    <div class="info-row"><span class="ico">♙</span><span>${escapeHTML(place.address)}</span></div>
    <div class="info-row"><span class="ico">◇</span><a target="_blank" rel="noreferrer" href="${directions}">Directions</a></div>
    ${phone}${website}${email}
    <p class="description">${escapeHTML(detail)}</p>
    <p class="hours"><strong>Opening Hours</strong><span>${escapeHTML(place.hours)}</span></p>
    <button class="map-button" type="button" data-show="${escapeHTML(place.id)}">View on map</button>
  </article>`;
}

function render() {
  const visible = visiblePlaces();
  results.innerHTML = visible.length
    ? visible.map(card).join('')
    : '<div class="empty">No restaurants found. Try another search or radius.</div>';
  document.querySelector('#result-count').textContent = `${visible.length} places near ${searchCenter.name} · Geoapify`;
  markers.clearLayers();
  visible.forEach(place => {
    const marker = L.marker([place.lat, place.lon], {icon: markerIcon(), title: place.name})
      .bindPopup(popup(place), {className: 'place-popup', maxWidth: 240, closeOnClick: false});
    marker.on('mouseover', () => marker.openPopup());
    marker.on('mouseout', event => {
      const popupTarget = event.originalEvent?.relatedTarget?.closest?.('.leaflet-popup');
      if (!popupTarget) marker.closePopup();
    });
    marker.on('popupopen', event => {
      event.popup.getElement()?.addEventListener('mouseleave', () => marker.closePopup(), {once: true});
    });
    marker.on('click', () => {
      selectedId = place.id;
      results.querySelectorAll('.card').forEach(item => {
        item.classList.toggle('selected', item.dataset.id === selectedId);
      });
    });
    place.marker = marker;
    markers.addLayer(marker);
  });
}

async function loadPlaces() {
  loading.classList.add('show');
  results.innerHTML = '';
  const params = new URLSearchParams({
    categories: CATEGORIES,
    filter: `circle:${searchCenter.lon},${searchCenter.lat},${radiusFilter.value}`,
    bias: `proximity:${searchCenter.lon},${searchCenter.lat}`,
    limit: '100',
    lang: 'en',
    apiKey: API_KEY
  });
  try {
    const response = await fetch(`https://api.geoapify.com/v2/places?${params}`);
    if (!response.ok) throw new Error(`Geoapify API returned ${response.status}`);
    const data = await response.json();
    places = (data.features || []).map(mapPlace);
    render();
  } catch (error) {
    console.error(error);
    document.querySelector('#result-count').textContent = 'Geoapify Places';
    results.innerHTML = '<div class="empty">Could not load places. Check the Geoapify API key and try again.</div>';
    markers.clearLayers();
  } finally {
    loading.classList.remove('show');
  }
}

results.addEventListener('click', event => {
  const button = event.target.closest('[data-show]');
  const item = button || event.target.closest('.card');
  if (!item) return;
  selectedId = item.dataset.show || item.dataset.id;
  render();
  const place = places.find(value => value.id === selectedId);
  if (place) {
    map.flyTo([place.lat, place.lon], 16, {duration: 0.5});
    setTimeout(() => place.marker?.openPopup(), 550);
  }
});

search.addEventListener('input', render);
categoryFilter.addEventListener('change', render);
sortFilter.addEventListener('change', render);
radiusFilter.addEventListener('change', loadPlaces);
document.querySelector('#search-form').addEventListener('submit', event => event.preventDefault());

function findNearbyPlaces(useDefaultOnFailure = false) {
  if (!navigator.geolocation) {
    if (useDefaultOnFailure) loadPlaces();
    return;
  }
  loading.classList.add('show');
  navigator.geolocation.getCurrentPosition(({coords}) => {
    searchCenter = {name:'your location', lat:coords.latitude, lon:coords.longitude};
    search.value = '';
    categoryFilter.value = 'all';
    selectedId = null;
    map.flyTo([searchCenter.lat, searchCenter.lon], 13);
    loadPlaces();
  }, () => {
    loading.classList.remove('show');
    if (useDefaultOnFailure) loadPlaces();
    else document.querySelector('#result-count').textContent = 'Location unavailable · showing current area';
  }, {enableHighAccuracy:false, timeout:7000, maximumAge:300000});
}

document.querySelector('#locate').addEventListener('click', () => findNearbyPlaces());
document.querySelector('#fullscreen').addEventListener('click', () => {
  const shell = document.querySelector('.map-shell');
  if (!document.fullscreenElement) shell.requestFullscreen?.();
  else document.exitFullscreen?.();
  setTimeout(() => map.invalidateSize(), 150);
});

findNearbyPlaces(true);
