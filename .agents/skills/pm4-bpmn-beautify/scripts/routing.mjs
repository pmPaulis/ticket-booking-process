// Orthogonal visibility-grid router. Containers are supplied as obstacles only
// when the route must not enter them. All coordinates are in the caller's scope.
const EPS = 1e-6;
export const DEFAULT_ROUTING_GRID_LIMIT = 250_000;

export const intersects = (a, b) => a.x < b.x + b.width - EPS && a.x + a.width > b.x + EPS && a.y < b.y + b.height - EPS && a.y + a.height > b.y + EPS;
export const encloses = (a, b) => b.x >= a.x - EPS && b.y >= a.y - EPS && b.x + b.width <= a.x + a.width + EPS && b.y + b.height <= a.y + a.height + EPS;
export function hits(a, b, r) {
  if (Math.abs(a.x - b.x) < EPS) return a.x > r.x + EPS && a.x < r.x + r.width - EPS && Math.max(a.y, b.y) > r.y + EPS && Math.min(a.y, b.y) < r.y + r.height - EPS;
  if (Math.abs(a.y - b.y) < EPS) return a.y > r.y + EPS && a.y < r.y + r.height - EPS && Math.max(a.x, b.x) > r.x + EPS && Math.min(a.x, b.x) < r.x + r.width - EPS;
  throw new Error('Router received a non-orthogonal segment.');
}
const inflate = (r, d) => ({ x: r.x - d, y: r.y - d, width: r.width + 2*d, height: r.height + 2*d });
const BEND_PENALTY = 40;
/** Stub + straight middle (a, start, end, b). */
const OPTIMAL_VERTICES = 4;
/** Stub + one-bend middle is the best case when a straight middle is blocked. */
const L_VERTICES = 5;
const CORRIDOR_MARGIN = 64;
const MAX_PRIOR_ROUTES_FOR_PENALTY = 48;

function orthogonalSegment(a, b) {
  return Math.abs(a.x - b.x) < EPS || Math.abs(a.y - b.y) < EPS;
}

function pathLength(points) {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.abs(points[i].x - points[i - 1].x) + Math.abs(points[i].y - points[i - 1].y);
  return length;
}

function pathClear(points, obstacles) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (!orthogonalSegment(a, b)) return false;
    for (const r of obstacles) if (hits(a, b, r)) return false;
  }
  return true;
}

function corridorBox(start, end, margin = CORRIDOR_MARGIN) {
  return {
    minX: Math.min(start.x, end.x) - margin,
    maxX: Math.max(start.x, end.x) + margin,
    minY: Math.min(start.y, end.y) - margin,
    maxY: Math.max(start.y, end.y) + margin,
  };
}

function pointInCorridor(p, box) {
  return p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY;
}

function routeInCorridor(line, box) {
  if (line.some(p => pointInCorridor(p, box))) return true;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    if (a.y === b.y && a.y >= box.minY && a.y <= box.maxY && Math.max(a.x, b.x) >= box.minX && Math.min(a.x, b.x) <= box.maxX) return true;
    if (a.x === b.x && a.x >= box.minX && a.x <= box.maxX && Math.max(a.y, b.y) >= box.minY && Math.min(a.y, b.y) <= box.maxY) return true;
  }
  return false;
}

function priorRoutesNear(start, end, previous) {
  if (!previous.length) return previous;
  const box = corridorBox(start, end);
  const near = previous.filter(line => routeInCorridor(line, box));
  if (!near.length) return [];
  if (near.length <= MAX_PRIOR_ROUTES_FOR_PENALTY) return near;
  return near.slice(-MAX_PRIOR_ROUTES_FOR_PENALTY);
}

/** Drop duplicate points and collinear middles on an orthogonal polyline. */
export function simplifyOrthogonalPath(points) {
  return points.filter((p, i) => !i || p.x !== points[i - 1].x || p.y !== points[i - 1].y)
    .filter((p, i, a) => !i || i === a.length - 1 || !((a[i - 1].x === p.x && p.x === a[i + 1].x) || (a[i - 1].y === p.y && p.y === a[i + 1].y)));
}

function shortcutSimplify(points, obstacles) {
  let current = simplifyOrthogonalPath(points);
  if (!obstacles.length || current.length <= L_VERTICES) return current;
  let changed = true;
  while (changed) {
    changed = false;
    if (current.length <= 2) break;
    for (let i = 1; i < current.length - 1; i++) {
      if (pathClear([current[i - 1], current[i + 1]], obstacles)) {
        current.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return simplifyOrthogonalPath(current);
}

export function compressOrthogonalRoute(points, obstacles = []) {
  const trimmed = simplifyOrthogonalPath(points);
  if (trimmed.length <= L_VERTICES) return trimmed;
  return obstacles.length ? shortcutSimplify(trimmed, obstacles) : trimmed;
}

function tryMinimalMiddle(start, end, obstacles) {
  const candidates = [];
  if (start.x === end.x || start.y === end.y) candidates.push([start, end]);
  for (const corner of [{ x: start.x, y: end.y }, { x: end.x, y: start.y }]) {
    if (Math.abs(corner.x - start.x) < EPS && Math.abs(corner.y - start.y) < EPS) continue;
    if (Math.abs(corner.x - end.x) < EPS && Math.abs(corner.y - end.y) < EPS) continue;
    candidates.push([start, corner, end]);
  }
  let best = null;
  for (const mid of candidates) {
    if (!pathClear(mid, obstacles)) continue;
    if (!best || mid.length < best.length || (mid.length === best.length && pathLength(mid) < pathLength(best))) best = mid;
  }
  return best;
}

class Heap {
  data = [];
  push(v) { let i = this.data.length; this.data.push(v); while (i) { const p = (i-1)>>1; if (this.data[p].score <= v.score) break; this.data[i] = this.data[p]; i = p; } this.data[i] = v; }
  pop() { const result = this.data[0], v = this.data.pop(); if (this.data.length) { let i = 0; while (i*2+1 < this.data.length) { let c = i*2+1; if (c+1 < this.data.length && this.data[c+1].score < this.data[c].score) c++; if (this.data[c].score >= v.score) break; this.data[i] = this.data[c]; i = c; } this.data[i] = v; } return result; }
}

function nearestIndex(sorted, value) {
  let best = 0, bestDist = Infinity;
  for (let i = 0; i < sorted.length; i++) {
    const d = Math.abs(sorted[i] - value);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return best;
}

/** Merge closest axis breakpoints until the grid is within limit (preserves ends). */
export function coarsenGridAxes(xs, ys, limit) {
  let nx = xs.length, ny = ys.length;
  if (nx * ny <= limit) return { xs, ys, coarsened: false };
  let x = xs.slice(), y = ys.slice();
  while (x.length * y.length > limit && x.length > 2 && y.length > 2) {
    let best = null;
    for (const axis of ['x', 'y']) {
      const arr = axis === 'x' ? x : y;
      for (let i = 0; i < arr.length - 1; i++) {
        const gap = arr[i + 1] - arr[i];
        const score = gap / (axis === 'x' ? y.length : x.length);
        if (!best || score < best.score) best = { axis, index: i, score, gap };
      }
    }
    if (!best || best.gap < EPS) break;
    const arr = best.axis === 'x' ? x : y;
    arr.splice(best.index + 1, 1);
    x = best.axis === 'x' ? arr : x;
    y = best.axis === 'y' ? arr : y;
  }
  return { xs: x, ys: y, coarsened: x.length !== xs.length || y.length !== ys.length };
}

function buildGridAxes(start, end, obstacles, bounds, tracks, limit) {
  const corridor = corridorBox(start, end, CORRIDOR_MARGIN * 2);
  const nearTracks = tracks.filter(p => pointInCorridor(p, corridor));
  const xs = [...new Set([bounds.x, bounds.x+bounds.width, start.x, end.x, ...obstacles.flatMap(r => [r.x, r.x+r.width]), ...nearTracks.flatMap(p=>[p.x-12,p.x+12])])].filter(x => x >= bounds.x && x <= bounds.x+bounds.width).sort((a,b)=>a-b);
  const ys = [...new Set([bounds.y, bounds.y+bounds.height, start.y, end.y, ...obstacles.flatMap(r => [r.y, r.y+r.height]), ...nearTracks.flatMap(p=>[p.y-12,p.y+12])])].filter(y => y >= bounds.y && y <= bounds.y+bounds.height).sort((a,b)=>a-b);
  if (xs.length * ys.length <= limit) return { xs, ys, coarsened: false };
  const coarse = coarsenGridAxes(xs, ys, limit);
  const snapStart = { x: coarse.xs[nearestIndex(coarse.xs, start.x)], y: coarse.ys[nearestIndex(coarse.ys, start.y)] };
  const snapEnd = { x: coarse.xs[nearestIndex(coarse.xs, end.x)], y: coarse.ys[nearestIndex(coarse.ys, end.y)] };
  return { xs: coarse.xs, ys: coarse.ys, coarsened: coarse.coarsened, snapStart, snapEnd };
}

function searchOnGrid(xs, ys, start, end, obstacles, previous) {
  const nx = xs.length;
  const startIndex = ys.indexOf(start.y)*nx + xs.indexOf(start.x), endIndex = ys.indexOf(end.y)*nx + xs.indexOf(end.x);
  if (xs.indexOf(start.x) < 0 || ys.indexOf(start.y) < 0 || xs.indexOf(end.x) < 0 || ys.indexOf(end.y) < 0) return null;
  const point = i => ({x:xs[i%nx], y:ys[Math.floor(i/nx)]});
  const heap = new Heap(), distance = new Map(), parents = new Map(), cache = new Map();
  const initial = startIndex*3; distance.set(initial, 0); heap.push({key:initial, cost:0, score:0});
  while (heap.data.length) {
    const current = heap.pop(); if (distance.get(current.key) !== current.cost) continue;
    const index = Math.floor(current.key/3), axis = current.key%3;
    if (index === endIndex) { const path = []; for (let k = current.key; k !== undefined; k = parents.get(k)) path.push(point(Math.floor(k/3))); return path.reverse(); }
    const a = point(index), ix = index%nx, iy = Math.floor(index/nx);
    for (const [next, direction] of [[ix>0 ? index-1 : -1,1],[ix+1<nx ? index+1 : -1,1],[iy>0 ? index-nx : -1,2],[iy+1<ys.length ? index+nx : -1,2]]) {
      if (next < 0) continue;
      const b = point(next), segmentKey = `${Math.min(index,next)}:${Math.max(index,next)}`;
      if (!cache.has(segmentKey)) cache.set(segmentKey, obstacles.some(r=>hits(a,b,r)));
      if (cache.get(segmentKey)) continue;
      let penalty = axis && axis !== direction ? BEND_PENALTY : 0;
      for (const line of previous) for (let i=1;i<line.length;i++) {
        const c=line[i-1], d=line[i];
        if (direction===1 && c.x===d.x && c.x>Math.min(a.x,b.x) && c.x<Math.max(a.x,b.x) && a.y>Math.min(c.y,d.y) && a.y<Math.max(c.y,d.y) ||
          direction===2 && c.y===d.y && c.y>Math.min(a.y,b.y) && c.y<Math.max(a.y,b.y) && a.x>Math.min(c.x,d.x) && a.x<Math.max(c.x,d.x)) penalty += 40;
        if (direction===1 && c.y===d.y && a.y===c.y && Math.max(a.x,b.x)>Math.min(c.x,d.x) && Math.min(a.x,b.x)<Math.max(c.x,d.x) ||
          direction===2 && c.x===d.x && a.x===c.x && Math.max(a.y,b.y)>Math.min(c.y,d.y) && Math.min(a.y,b.y)<Math.max(c.y,d.y)) penalty += 8;
      }
      const cost = current.cost + Math.abs(a.x-b.x)+Math.abs(a.y-b.y)+penalty, key=next*3+direction;
      if (cost >= (distance.get(key) ?? Infinity)) continue;
      distance.set(key,cost); parents.set(key,current.key);
      heap.push({key,cost,score:cost+Math.abs(b.x-end.x)+Math.abs(b.y-end.y)});
    }
  }
  return null;
}

function search(start, end, obstacles, bounds, previous, limit = DEFAULT_ROUTING_GRID_LIMIT) {
  const prior = priorRoutesNear(start, end, previous);
  const tracks = prior.flat();
  const grid = buildGridAxes(start, end, obstacles, bounds, tracks, limit);
  if (grid.xs.length * grid.ys.length > limit) {
    throw new Error('Routing grid too large; use --layout preserve, raise --routing-grid-limit, or split this diagram into smaller scopes.');
  }
  const startCell = grid.coarsened ? grid.snapStart : start;
  const endCell = grid.coarsened ? grid.snapEnd : end;
  return searchOnGrid(grid.xs, grid.ys, startCell, endCell, obstacles, prior);
}
function port(r, side, distance=0) {
  return { E:{x:r.x+r.width+distance,y:r.y+r.height/2}, W:{x:r.x-distance,y:r.y+r.height/2},
    N:{x:r.x+r.width/2,y:r.y-distance}, S:{x:r.x+r.width/2,y:r.y+r.height+distance} }[side];
}
// When vertical node boxes overlap horizontally, an offset attachment can
// eliminate bends without moving either node. Keep earlier routes distinct.
function directVertical(source, target, obstacles, previous) {
  const left=Math.max(source.x,target.x)+8, right=Math.min(source.x+source.width,target.x+target.width)-8;
  if (left>right) return null;
  const x=Math.max(left,Math.min(right,(source.x+source.width/2+target.x+target.width/2)/2));
  const a={x,y:source.y+source.height}, b={x,y:target.y};
  const between=obstacles.filter(r=>r!==source && r!==target).map(r=>inflate(r,8));
  if (!pathClear([a,b],between)) return null;
  for(const line of previous) for(let i=1;i<line.length;i++) {
    const p=line[i-1], q=line[i];
    if(Math.abs(p.x-x)<EPS && Math.abs(q.x-x)<EPS && Math.min(q.y,p.y)<b.y-EPS && Math.max(q.y,p.y)>a.y+EPS) return null;
  }
  return [a,b];
}
export function route(source, target, obstacles, bounds, {direction='LR', previous=[], sourceSides, targetSides, self=false, routingGridLimit=DEFAULT_ROUTING_GRID_LIMIT}={}) {
  const forward = direction==='LR' ? target.x >= source.x+source.width : target.y >= source.y+source.height;
  const first = self ? ['E','S'] : direction==='LR' ? (forward ? ['E','W'] : ['N','N']) : (forward ? ['S','N'] : ['W','W']);
  const sides = ['E','S','W','N'];
  const starts = sourceSides || [first[0],...sides.filter(s=>s!==first[0])], ends = targetSides || [first[1],...sides.filter(s=>s!==first[1])];
  if (direction==='TB' && forward && !self && (!sourceSides || sourceSides[0]==='S') &&
      (!targetSides || targetSides.includes('N'))) {
    const direct=directVertical(source,target,obstacles,previous);
    if(direct)return direct;
  }
  const padded = obstacles.map(r=>inflate(r,8));
  let best = null;
  let portIndex = 0;
  for (const s of starts) for (const t of ends) {
    if (self && s===t) continue;
    const preferredPort = portIndex === 0;
    portIndex++;
    const a=port(source,s), start=port(source,s,12), end=port(target,t,12), b=port(target,t);
    if (obstacles.some(r=>r!==source && hits(a,start,r)) || obstacles.some(r=>r!==target && hits(end,b,r))) continue;
    const minimal = tryMinimalMiddle(start, end, padded);
    let candidate;
    if (minimal) {
      candidate = simplifyOrthogonalPath([a, ...minimal, b]);
    } else {
      const path = search(start, end, padded, bounds, previous, routingGridLimit);
      if (!path) continue;
      candidate = compressOrthogonalRoute([a, ...path, b], padded);
    }
    if (!best || candidate.length < best.length || (candidate.length === best.length && pathLength(candidate) < pathLength(best))) best = candidate;
    if (candidate.length <= OPTIMAL_VERTICES) return candidate;
    if (minimal && preferredPort && candidate.length <= L_VERTICES) return candidate;
  }
  if (best) return best;
  throw new Error('No obstacle-free orthogonal route found; retain the input layout or increase spacing.');
}

export function placeLabel(label, points, obstacles, previousLabels=[], bounds) {
  const candidates=[];
  for (let i=1;i<points.length;i++) {
    const a=points[i-1],b=points[i],cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
    if (a.y===b.y) {
      const centers=[cx,...obstacles.flatMap(r=>[r.x-label.width/2-8,r.x+r.width+label.width/2+8])].filter(x=>x>=Math.min(a.x,b.x) && x<=Math.max(a.x,b.x));
      for(const x of centers)candidates.push({x:x-label.width/2,y:cy-label.height-6},{x:x-label.width/2,y:cy+6});
    } else {
      const centers=[cy,...obstacles.flatMap(r=>[r.y-label.height/2-8,r.y+r.height+label.height/2+8])].filter(y=>y>=Math.min(a.y,b.y) && y<=Math.max(a.y,b.y));
      for(const y of centers)candidates.push({x:cx+6,y:y-label.height/2},{x:cx-label.width-6,y:y-label.height/2});
    }
  }
  const boxes=candidates.map(p=>({...p,width:label.width,height:label.height}));
  const chosen=boxes.find(b=>(!bounds || encloses(bounds,b)) && ![...obstacles,...previousLabels].some(o=>intersects(b,o)));
  if (!chosen) throw new Error('No free space for a flow label; increase spacing or retain the input layout.');
  return {...label,...chosen};
}

export function isRoutingGridTooLargeError(error) {
  return error instanceof Error && error.message.includes('Routing grid too large');
}

/** Layout or edge-label routing failed; safe to fall back to preserve geometry + colors. */
export function isLayoutRoutingError(error) {
  if (!(error instanceof Error)) return false;
  const msg = error.message;
  return msg.includes('Routing grid too large')
    || msg.includes('No obstacle-free orthogonal route found')
    || msg.includes('No free space for a flow label');
}