"use client";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import L from "leaflet";
import "leaflet.markercluster";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { GeoJSON, MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { FeatureCollection } from "geojson";
import CompanyCard, { type Row } from "./CompanyCard";
import { placeRows } from "@/lib/place";
import { CITIES, colorFor, initials, logoUrl, type CityKey } from "@/lib/shared";

const RAW_TILE = process.env.NEXT_PUBLIC_TILE_URL || "";
// default to CARTO Voyager (free for moderate traffic) if the setting isn't a real tile address
const TILE_URL = /^https:\/\/.+\{z\}.+\{x\}.+\{y\}/.test(RAW_TILE) ? RAW_TILE : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
const TILE_ATTR = process.env.NEXT_PUBLIC_TILE_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function pinIcon(co: Row, selected: boolean, hasNew: boolean) {
  const col = colorFor(co.name);
  const url = logoUrl(co.website);
  const fallback = `<span>${esc(initials(co.name))}</span>`;
  const inner = url
    ? `<img src="${url}" alt="" onerror="var p=this.parentNode;p.classList.add('mono');p.insertAdjacentHTML('afterbegin','${fallback}');this.remove()" onload="if(this.naturalWidth<=16){this.onerror()}">`
    : fallback;
  const cp = co.careersOnly && !co.jobs.length;
  const html = `<div class="pin${url ? "" : " mono"}${cp ? " cp" : ""}${selected ? " sel" : ""}${hasNew ? " isnew" : ""}" style="--pc:${col}">${inner}${hasNew ? '<i class="nd" title="New roles"></i>' : ""}${co.jobs.length ? `<b>${co.jobs.length}</b>` : ""}</div>`;
  return L.divIcon({ className: "", html, iconSize: [42, 42], iconAnchor: [21, 21], popupAnchor: [0, -20] });
}

function clusterIcon(c: L.MarkerCluster) {
  const n = c.getChildCount();
  const size = n < 5 ? 44 : n < 15 ? 52 : 60;
  const hasNew = c.getAllChildMarkers().some((m) => m.options.zIndexOffset === 500);
  return L.divIcon({ className: "", html: `<div class="clus" style="width:${size}px;height:${size}px"><span>${n}</span><small>startups</small>${hasNew ? '<i class="nd" title="Has new roles"></i>' : ""}</div>`, iconSize: [size, size] });
}

/** Reports whether a popup is open, so the map buttons can step aside instead of covering it. */
function PopupWatch({ onChange }: { onChange: (open: boolean) => void }) {
  useMapEvents({ popupopen: () => onChange(true), popupclose: () => onChange(false) });
  return null;
}

function FitCity({ city, pts }: { city: CityKey; pts: [number, number][] }) {
  const map = useMap();
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (done.current === city) return;
    done.current = city;
    const all = pts.length > 1 ? pts : Object.values(CITIES[city].areas);
    map.fitBounds(L.latLngBounds(all).pad(0.15), { animate: false, maxZoom: 13 });
  }, [city, pts, map]);
  return null;
}

/** All startup pins, grouped into clusters that split apart as you zoom in. */
function Pins({ placed, selected, onSelect, focus, newIds }: {
  placed: { co: Row; ll: [number, number] }[]; selected: string | null; onSelect: (id: string) => void; focus: { id: string; n: number } | null;
  newIds: Set<string>;
}) {
  const map = useMap();
  const group = useRef<L.MarkerClusterGroup | null>(null);
  const markers = useRef<Record<string, L.Marker>>({});
  const roots = useRef<Root[]>([]);

  useEffect(() => {
    const g = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 48, spiderfyOnMaxZoom: true, iconCreateFunction: clusterIcon });
    map.addLayer(g); group.current = g;
    return () => { map.removeLayer(g); group.current = null; };
  }, [map]);

  // keep the latest selection in a ref so building markers doesn't depend on it
  const selRef = useRef(selected);
  selRef.current = selected;

  // Build markers only when the data changes. Selection is handled below by swapping icons,
  // because rebuilding every marker on each click would close the popup that just opened.
  useEffect(() => {
    const g = group.current; if (!g) return;
    g.clearLayers(); markers.current = {};
    const made: Root[] = [];
    for (const { co, ll } of placed) {
      const hasNew = co.jobs.some((j) => newIds.has(j.id));
      const m = L.marker(ll, { icon: pinIcon(co, selRef.current === co.id, hasNew), title: co.name, riseOnHover: true, zIndexOffset: hasNew ? 500 : 0 });
      const el = document.createElement("div");
      let root: Root | null = null;
      m.bindPopup(el, { maxWidth: 340, minWidth: 260, autoPanPadding: [40, 40] });
      m.on("popupopen", () => {
        if (!root) { root = createRoot(el); made.push(root); }
        flushSync(() => root!.render(<CompanyCard co={co} compact newIds={newIds} />));
        m.getPopup()?.update();
      });
      m.on("click", () => onSelect(co.id));
      markers.current[co.id] = m;
      g.addLayer(m);
    }
    roots.current = made;
    return () => { const old = roots.current; setTimeout(() => old.forEach((r) => r.unmount()), 0); };
  }, [placed, onSelect, newIds]);

  // highlight the selected pin without touching any open popup
  const prevSel = useRef<string | null>(null);
  useEffect(() => {
    const byId = new Map(placed.map((p) => [p.co.id, p.co]));
    for (const id of [prevSel.current, selected]) {
      if (!id) continue;
      const m = markers.current[id], co = byId.get(id);
      if (!m || !co) continue;
      const pop = m.getPopup(), wasOpen = m.isPopupOpen();
      m.setIcon(pinIcon(co, id === selected, co.jobs.some((j) => newIds.has(j.id))));
      if (wasOpen && pop && !m.isPopupOpen()) m.openPopup();
    }
    prevSel.current = selected;
  }, [selected, placed, newIds]);

  useEffect(() => {
    if (!focus || !group.current) return;
    const m = markers.current[focus.id];
    if (m) group.current.zoomToShowLayer(m, () => m.openPopup());
  }, [focus]);

  return null;
}

export default function MapView({ city, rows, selected, onSelect, focus, newIds, onShowUnlisted }: {
  city: CityKey; rows: Row[]; selected: string | null; onSelect: (id: string) => void; focus: { id: string; n: number } | null;
  newIds: Set<string>; onShowUnlisted?: () => void;
}) {
  const [wards, setWards] = useState<FeatureCollection[]>([]);
  const [showWards, setShowWards] = useState(false);
  const [popupOpen, setPopupOpen] = useState(false);
  const placed = useMemo(() => placeRows(city, rows), [city, rows]);
  const pts = useMemo(() => placed.map((p) => p.ll), [placed]);

  useEffect(() => {
    if (!showWards) return;
    let live = true;
    Promise.all(CITIES[city].geo.map((g) => fetch(`/geo/${g}.json`).then((r) => r.json()).catch(() => null)))
      .then((list) => { if (live) setWards(list.filter(Boolean)); });
    return () => { live = false; };
  }, [city, showWards]);

  return (
    <>
      <MapContainer center={[20.5, 78.9]} zoom={11} minZoom={9} maxZoom={18} scrollWheelZoom style={{ height: "100%" }}>
        <TileLayer url={TILE_URL} attribution={TILE_ATTR} />
        <FitCity city={city} pts={pts} />
        <PopupWatch onChange={setPopupOpen} />
        {showWards && wards.map((fc, i) => (
          <GeoJSON key={city + i} data={fc}
            style={{ color: CITIES[city].color, weight: 1, fillOpacity: 0.04, opacity: 0.55 }}
            onEachFeature={(f, l) => l.bindTooltip(String(f.properties?.n ?? ""), { sticky: true })} />
        ))}
        <Pins placed={placed} selected={selected} onSelect={onSelect} focus={focus} newIds={newIds} />
      </MapContainer>
      <div className={"maptools" + (popupOpen ? " away" : "")}>
        <label><input type="checkbox" checked={showWards} onChange={(e) => setShowWards(e.target.checked)} /> Ward boundaries</label>
        {rows.length > placed.length && (
          <button className="nomap" onClick={() => onShowUnlisted ? onShowUnlisted() : document.getElementById("offhead")?.scrollIntoView({ behavior: "smooth" })}>
            {rows.length - placed.length} with area not listed
          </button>
        )}
      </div>
    </>
  );
}
