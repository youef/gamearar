const fs = require('fs');
const elements = JSON.parse(fs.readFileSync('arar_osm.json', 'utf8')).elements;
const origin = [41.028, 30.973];
const kx = 111320 * Math.cos(origin[1] * Math.PI / 180), ky = 110900;
const roads = [], buildings = [], areas = [], labels = [], water = [];
const widths = { motorway: 16, trunk: 13, primary: 11, secondary: 9, tertiary: 7, residential: 5, unclassified: 5, service: 3.5, living_street: 4, track: 3, footway: 1.5, path: 1.5 };
for (const e of elements) {
  if (!e.geometry?.length || !e.tags) continue;
  const t = e.tags;
  const p = e.geometry.map(g => [Math.round((g.lon-origin[0])*kx*10)/10, Math.round((g.lat-origin[1])*ky*10)/10]);
  const name = t['name:ar'] || t.name || '';
  if (t.highway && p.length > 1 && !['crossing','motorway_junction'].includes(t.highway)) {
    const kind = t.highway.replace(/_link$/, '');
    roads.push({ id:e.id, p, kind, w:widths[kind] || 3, name, one:t.oneway === 'yes' });
  } else if (t.building && p.length > 2) {
    const levels = Number.parseFloat(t['building:levels']);
    const height = Number.parseFloat(t.height);
    buildings.push({p, h: Number.isFinite(height) ? height : Number.isFinite(levels) ? levels*3 : t.building === 'industrial' ? 9 : 6, kind:t.building, name});
  } else if ((t.landuse || t.leisure || t.natural) && p.length > 2) {
    areas.push({p, kind:t.landuse || t.leisure || t.natural, name});
  } else if (t.waterway && p.length > 1) water.push({p, name});
  if (name && (t.place || t.amenity) && p.length) {
    const c = p.reduce((a,b)=>[a[0]+b[0]/p.length,a[1]+b[1]/p.length],[0,0]);
    if (Math.hypot(...c)<25000) labels.push({p:c,name,kind:t.place || t.amenity});
  }
}
fs.mkdirSync('web', {recursive:true});
fs.writeFileSync('web/map-data.json', JSON.stringify({origin,roads,buildings,areas,water,labels}));
console.log({roads:roads.length, buildings:buildings.length, areas:areas.length, water:water.length, labels:labels.length});
