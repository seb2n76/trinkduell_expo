import { MapCoordinate } from "@/services/mockData";

export interface MapMarker extends MapCoordinate {
  relation: "self" | "friend";
}

const MARKER_COLORS: Record<MapMarker["relation"], string> = {
  self: "#F54E2A",
  friend: "#3D5AFE",
};

/**
 * Usernames and custom drink names are free-form user input and end up
 * inside the popup markup, so they must be escaped: someone could otherwise
 * name themselves `<img src=x onerror=...>` and run script inside the map
 * document.
 */
function escapeHtml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Builds a self-contained Leaflet map document.
 *
 * Rendered identically on web (iframe) and native (react-native-webview), so
 * the map looks and behaves the same everywhere and there's only one place
 * to change its styling.
 *
 * Tiles: OpenStreetMap standard tiles, no API key required. (CARTO's
 * basemaps used to work keyless but now only serve an "API KEY REQUIRED"
 * placeholder.) OSM attribution is mandatory under the tile usage policy and
 * is rendered by Leaflet itself (bottom right). Colours follow the
 * Party-Sticker palette in docs/DESIGN.md.
 */
export function buildMapHtml(markers: MapMarker[], userLocation: { latitude: number; longitude: number } | null): string {
  // Center on the user, else the newest marker, else Munich as a neutral
  // fallback so an empty map still shows something sensible.
  const center = userLocation
    ? [userLocation.latitude, userLocation.longitude]
    : markers.length > 0
    ? [markers[0].latitude, markers[0].longitude]
    : [48.1351, 11.582];

  // JSON.stringify guards against quotes/newlines in usernames or drink
  // names breaking out of the script context.
  const markerData = JSON.stringify(
    markers.map((m) => ({
      lat: m.latitude,
      lng: m.longitude,
      color: MARKER_COLORS[m.relation],
      username: escapeHtml(m.relation === "self" ? "Du" : m.username),
      drink: escapeHtml(m.drinkName),
      time: new Date(m.timestamp).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }),
      isSelf: m.relation === "self",
    }))
  );

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
  html, body, #map { height: 100%; margin: 0; padding: 0; background: #FFF6E5; }
  .leaflet-container { background: #FFF6E5; font-family: -apple-system, Segoe UI, Roboto, sans-serif; }
  .leaflet-control-attribution {
    background: rgba(255,246,229,0.9) !important;
    color: #4D4740 !important;
    font-size: 11px !important;
  }
  .leaflet-control-attribution a { color: #2641D4 !important; }
  .leaflet-popup-content-wrapper {
    background: #FFFFFF; color: #1B1A17; border: 2px solid #1B1A17;
    border-radius: 12px; box-shadow: 3px 3px 0 #1B1A17;
  }
  .leaflet-popup-tip { background: #FFFFFF; border: 2px solid #1B1A17; }
  .td-popup-name { font-weight: 700; font-size: 14px; margin-bottom: 2px; }
  .td-popup-drink { font-size: 13px; color: #1B1A17; }
  .td-popup-time { font-size: 12px; color: #4D4740; margin-top: 4px; }
  .td-pin {
    width: 18px; height: 18px; border-radius: 50%;
    border: 2px solid #1B1A17; box-shadow: 2px 2px 0 #1B1A17;
  }
</style>
</head>
<body>
<div id="map"></div>
<script>
  var map = L.map('map', { zoomControl: false, attributionControl: true })
    .setView([${center[0]}, ${center[1]}], 14);

  L.control.zoom({ position: 'topright' }).addTo(map);

  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende',
    maxZoom: 19
  }).addTo(map);

  var markers = ${markerData};
  var bounds = [];

  markers.forEach(function (m) {
    var icon = L.divIcon({
      className: '',
      html: '<div class="td-pin" style="background:' + m.color + '; color:' + m.color + '"></div>',
      iconSize: [18, 18],
      iconAnchor: [9, 9]
    });

    L.marker([m.lat, m.lng], { icon: icon })
      .addTo(map)
      .bindPopup(
        '<div class="td-popup-name">' + m.username + '</div>' +
        '<div class="td-popup-drink">' + m.drink + '</div>' +
        '<div class="td-popup-time">' + m.time + ' Uhr</div>'
      );

    bounds.push([m.lat, m.lng]);
  });

  // Fit all pins into view when there is more than one, so you don't have to
  // hunt for friends who are further away.
  if (bounds.length > 1) {
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
  }
</script>
</body>
</html>`;
}
