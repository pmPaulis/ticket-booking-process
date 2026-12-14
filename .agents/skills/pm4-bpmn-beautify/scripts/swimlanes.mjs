import { route, placeLabel } from './routing.mjs';
const BPMN='http://www.omg.org/spec/BPMN/20100524/MODEL';
const MAIN_EPS=0.5;
const kids=n=>Array.from(n.childNodes || []).filter(c=>c.nodeType===1 && c.namespaceURI===BPMN);
const key=n=>n.getAttribute('id');
const attr=(n,k)=>n.getAttribute(k);

export function lanePlan(scope, nodes) {
  const roots=[], lanes=[], memberships=new Map(), byNode=new Map(nodes.map(n=>[key(n),n]));
  const sets=kids(scope).filter(n=>n.localName==='laneSet');
  if (sets.length>1) throw new Error(`Multiple alternative laneSets in ${key(scope)} are ambiguous; use --layout preserve.`);
  function visit(lane,parent,depth) {
    if (!key(lane)) throw new Error('Lane requires an id.');
    const record={id:key(lane),parent,depth,children:[],members:[]}; lanes.push(record);
    for (const r of kids(lane).filter(n=>n.localName==='flowNodeRef')) {
      const value=r.textContent.trim();
      if (!byNode.has(value)) throw new Error(`Lane ${key(lane)} references unknown or cross-scope node ${value}.`);
      if (!memberships.has(value)) memberships.set(value,[]);
      memberships.get(value).push(record);
    }
    for (const set of kids(lane).filter(n=>n.localName==='childLaneSet')) for (const child of kids(set).filter(n=>n.localName==='lane')) record.children.push(visit(child,record,depth+1));
    return record;
  }
  for (const set of sets) for (const lane of kids(set).filter(n=>n.localName==='lane')) roots.push(visit(lane,null,1));
  const owners=new Map();
  const ancestor=(a,b)=>{for(let p=b;p;p=p.parent) if(p===a)return true; return false;};
  for (const [node, refs] of memberships) {
    const deepest=[...refs].sort((a,b)=>b.depth-a.depth)[0];
    if (refs.some(r=>!ancestor(r,deepest))) throw new Error(`Node ${node} belongs to incompatible lanes.`);
    owners.set(node,deepest);
  }
  for (const node of nodes.filter(n=>n.localName==='boundaryEvent')) {
    const host=owners.get(attr(node,'attachedToRef')), assigned=owners.get(key(node));
    if (assigned && assigned!==host) throw new Error(`Boundary event ${key(node)} must share its host's deepest lane.`);
    if(host)owners.set(key(node),host);
  }
  for (const node of nodes.filter(n=>n.localName!=='boundaryEvent')) owners.get(key(node))?.members.push(key(node));
  return {roots,lanes,owners};
}

// ELK decides ranks. Repack only the cross axis into semantic swimlane bands,
// then route again: moving nodes without rerouting their edges is incorrect.
function mainOverlaps(a,b,main,mainSize) {
  return a[main]+a[mainSize]>b[main]+MAIN_EPS && b[main]+b[mainSize]>a[main]+MAIN_EPS;
}

/** ELK cross-axis tighten: one row for sequential nodes; stack only parallel main-overlap groups. */
export function packCrossBand(nodes, direction, space, occupied, crossExtent) {
  if (nodes.length<2) return;
  const horizontal=direction==='LR', main=horizontal?'x':'y', cross=horizontal?'y':'x', mainSize=horizontal?'width':'height';
  const crossGap=space.cross ?? space.node;
  const parent=new Map(nodes.map(n=>[n,n]));
  const find=n=>{while(parent.get(n)!==n){parent.set(n,parent.get(parent.get(n)));n=parent.get(n);}return n;};
  const union=(a,b)=>{parent.set(find(a),find(b));};
  for (let i=0;i<nodes.length;i++) for (let j=i+1;j<nodes.length;j++) {
    if (mainOverlaps(nodes[i],nodes[j],main,mainSize)) union(nodes[i],nodes[j]);
  }
  const clusters=new Map();
  for (const n of nodes) {
    const root=find(n);
    if (!clusters.has(root)) clusters.set(root,[]);
    clusters.get(root).push(n);
  }
  const singles=[], stacks=[];
  for (const group of clusters.values()) (group.length===1?singles:stacks).push(group);
  if (singles.length) {
    const rowMin=Math.min(...singles.map(g=>g[0][cross]+occupied(g[0]).min));
    // Align node centers while keeping every node's occupied extent below rowMin.
    const rowCenter=Math.max(...singles.map(([n])=>rowMin-occupied(n).min+n[horizontal?'height':'width']/2));
    for (const [n] of singles) n[cross]=rowCenter-n[horizontal?'height':'width']/2;
  }
  for (const group of stacks) {
    const ranked=group.map(n=>({n,...crossExtent(n)})).sort((a,b)=>a.min-b.min||a.n.id.localeCompare(b.n.id));
    let floor=ranked[0].min;
    for (const item of ranked) {
      const delta=floor-item.min;
      if (delta>0) item.n[cross]+=delta;
      floor=crossExtent(item.n).max+crossGap;
    }
  }
}

export function arrangeLanes(graph, plan, direction, space, { routingGridLimit } = {}) {
  const horizontal=direction==='LR', main=horizontal?'x':'y', cross=horizontal?'y':'x', mainSize=horizontal?'width':'height', crossSize=horizontal?'height':'width';
  const pad=space.pad, laneMin=space.laneMin, mainTail=space.mainTail;
  function occupied(n) {
    const boxes=[{x:0,y:0,width:n.width,height:n.height},...(n.labels||[]),...(n.ports||[]).flatMap(p=>[p,...(p.labelText?[{x:p.x+44,y:p.y+40,width:116,height:Math.ceil(p.labelText.length/16)*16}]:[])])];
    return {min:Math.min(...boxes.map(b=>b[cross])), max:Math.max(...boxes.map(b=>b[cross]+b[crossSize]))};
  }
  function crossExtent(n) {
    const o=occupied(n);
    return {min:n[cross]+o.min, max:n[cross]+o.max, span:o.max-o.min};
  }
  // In vertical layouts, keep successive nodes on the same column when the
  // move does not collide with another node or its label in the same band.
  function alignVerticalChains(nodes, floor) {
    if (horizontal) return;
    const byId=new Map(nodes.map(n=>[n.id,n])), outgoing=new Map(), incoming=new Map();
    for (const edge of graph.edges) {
      outgoing.set(edge.sources[0],(outgoing.get(edge.sources[0])||0)+1);
      incoming.set(edge.targets[0],(incoming.get(edge.targets[0])||0)+1);
    }
    const forward=graph.edges.map(e=>({source:byId.get(e.sources[0]),target:byId.get(e.targets[0])}))
      .filter(({source,target})=>source && target && target.y>=source.y+source.height &&
        outgoing.get(source.id)===1 && incoming.get(target.id)===1)
      .sort((a,b)=>a.source.y-b.source.y || a.source.id.localeCompare(b.source.id));
    for (const {source,target} of forward) {
      const fits=node=>{
        const moved=crossExtent(node);
        return moved.min>=floor && !nodes.some(other=>other!==node &&
          mainOverlaps(node,other,main,mainSize) &&
          moved.min<crossExtent(other).max+space.cross && moved.max+space.cross>crossExtent(other).min);
      };
      const oldTarget=target.x;
      target.x=source.x+source.width/2-target.width/2;
      if(fits(target))continue;
      target.x=oldTarget;
      // At the start of a branch, move the predecessor instead when this can
      // align the chain without disturbing an already-aligned upstream chain.
      const previous=graph.edges.filter(e=>e.targets[0]===source.id);
      if(previous.length!==1 || outgoing.get(previous[0].sources[0])<=1)continue;
      const oldSource=source.x;
      source.x=target.x+target.width/2-source.width/2;
      if(!fits(source))source.x=oldSource;
    }
  }
  function rerouteEdges(headers, bounds) {
    const boxes=new Map();
    for (const n of graph.children) {
      boxes.set(n.id,{id:n.id,x:n.x,y:n.y,width:n.width,height:n.height});
      for (const p of n.ports || []) boxes.set(p.id,{id:p.id,x:n.x+p.x,y:n.y+p.y,width:p.width,height:p.height,host:n.id});
    }
    const edgeLabels=graph.children.flatMap(n=>(n.labels||[]).map(l=>({...l,x:n.x+l.x,y:n.y+l.y})));
    edgeLabels.push(...graph.children.flatMap(n=>(n.ports||[]).filter(p=>p.labelText).map(p=>({x:n.x+p.x+44,y:n.y+p.y+40,width:116,height:Math.ceil(p.labelText.length/16)*16}))));
    const previous=[], placed=[], outgoing=new Map();
    for(const e of graph.edges)outgoing.set(e.sources[0],(outgoing.get(e.sources[0])||0)+1);
    for (const e of graph.edges) {
      const source=boxes.get(e.sources[0]), target=boxes.get(e.targets[0]);
      const obstacles=[...boxes.values(),...edgeLabels,...headers];
      // Split vertical branches to the side of the gateway when their target
      // is in another column, keeping distinct paths and a straight main flow.
      let sourceSides=source?.host?['S']:undefined;
      if(!sourceSides && direction==='TB' && outgoing.get(e.sources[0])>1 && source && target) {
        const center=target.x+target.width/2;
        if(center>source.x+source.width)sourceSides=['E','S','W','N'];
        else if(center<source.x)sourceSides=['W','S','E','N'];
      }
      const points=route(source,target,obstacles,bounds,{direction,previous,self:source===target,sourceSides,routingGridLimit});
      e.sections=[{startPoint:points[0],bendPoints:points.slice(1,-1),endPoint:points.at(-1)}];
      e.labels=(e.labels||[]).map(l=>{const placedLabel=placeLabel(l,points,obstacles,placed,bounds);placed.push(placedLabel);return placedLabel;});
      previous.push(points);
    }
  }
  if (!plan.roots.length) {
    packCrossBand(graph.children,direction,space,occupied,crossExtent);
    alignVerticalChains(graph.children,pad);
    const selfLoopRoom=graph.edges.some(e=>e.sources[0]===e.targets[0] && e.labels?.length) ? pad+28 : 0;
    const mainExtent=Math.max(240,...graph.children.map(n=>n[main]+n[mainSize]+pad+mainTail));
    const crossMin=graph.children.length?Math.min(...graph.children.map(n=>crossExtent(n).min)):0;
    const crossMax=graph.children.length?Math.max(...graph.children.map(n=>crossExtent(n).max)):pad;
    graph[mainSize]=mainExtent+pad;
    graph[crossSize]=crossMax-crossMin+2*pad+selfLoopRoom;
    rerouteEdges([], {x:pad,y:pad,width:Math.max(graph.width,graph[horizontal?'width':'height'])-pad*2,height:Math.max(graph.height,graph[horizontal?'height':'width'])-pad*2});
    return graph;
  }
  const maxDepth=Math.max(...plan.lanes.map(l=>l.depth)), header=32;
  const index=new Map(graph.children.map(n=>[n.id,n]));
  // Reserve header columns/rows outside all nodes and labels.
  for(const n of graph.children)n[main]+=maxDepth*header+pad;
  let cursor=pad;
  function band(ids) {
    const nodes=ids.map(k=>index.get(k)).filter(Boolean);
    const min=nodes.length?Math.min(...nodes.map(n=>n[cross]+occupied(n).min)):0;
    const max=nodes.length?Math.max(...nodes.map(n=>n[cross]+occupied(n).max)):0;
    const start=cursor;
    const floor=cursor+pad;
    for(const n of nodes)n[cross]+=floor-min;
    packCrossBand(nodes, direction, space, occupied, crossExtent);
    alignVerticalChains(nodes,floor);
    for (const n of nodes) {
      const extMin=n[cross]+occupied(n).min;
      if (extMin<floor) n[cross]+=floor-extMin;
    }
    const packedMin=nodes.length?Math.min(...nodes.map(n=>n[cross]+occupied(n).min)):floor;
    const packedMax=nodes.length?Math.max(...nodes.map(n=>n[cross]+occupied(n).max)):floor;
    cursor+=Math.max(laneMin,packedMax-packedMin+2*pad);
    return start;
  }
  function visit(lane) {
    const start=cursor;
    if(lane.members.length || !lane.children.length)band(lane.members);
    lane.children.forEach(visit);
    lane.start=start;lane.extent=cursor-start;
  }
  plan.roots.forEach(visit);
  const unassigned=graph.children.filter(n=>!plan.owners.has(n.id)).map(n=>n.id);
  if(unassigned.length)band(unassigned);
  const mainExtent=Math.max(240,...graph.children.map(n=>n[main]+n[mainSize]+pad+mainTail));
  const selfLoopRoom=graph.edges.some(e=>e.sources[0]===e.targets[0] && e.labels?.length) ? pad+28 : 0;
  graph[mainSize]=mainExtent+pad;graph[crossSize]=cursor+pad+selfLoopRoom;
  graph.lanes=plan.lanes.map(l=>({id:l.id,[main]:pad+(l.depth-1)*header,[cross]:l.start,[mainSize]:mainExtent-pad-(l.depth-1)*header,[crossSize]:l.extent}));
  const headers=graph.lanes.map(l=>({...l,[mainSize]:header}));
  const laneBounds=horizontal
    ? {x:pad+maxDepth*header+8,y:8,width:graph.width-pad-maxDepth*header-16,height:graph.height-16}
    : {x:8,y:pad+maxDepth*header+8,width:graph.width-16,height:graph.height-pad-maxDepth*header-16};
  rerouteEdges(headers,laneBounds);
  return graph;
}

export function collaborationPlan(doc, processes) {
  const collaborations=kids(doc.documentElement).filter(n=>n.localName==='collaboration');
  if(collaborations.length>1)throw new Error('Full layout supports one collaboration per document.');
  const collaboration=collaborations[0];
  if(!collaboration){if(processes.length!==1)throw new Error('Multiple processes require a collaboration with explicit participants.');return {root:processes[0],participants:[],messages:[],owner:new Map()};}
  if(!key(collaboration))throw new Error('Collaboration requires an id.');
  const participants=kids(collaboration).filter(n=>n.localName==='participant');
  if(!participants.length)throw new Error('Collaboration requires participants.');
  const byProcess=new Map(processes.map(p=>[key(p),p])),owner=new Map();
  for(const participant of participants){
    if(!key(participant))throw new Error('Participant requires an id.');
    const processRef=attr(participant,'processRef');
    if(processRef){
      if(!byProcess.has(processRef))throw new Error(`Unresolved participant processRef: ${processRef}`);
      if(owner.has(processRef))throw new Error(`Process ${processRef} belongs to multiple participants; use --layout preserve.`);
      owner.set(processRef,participant);
    }
  }
  if(processes.some(p=>!owner.has(key(p))))throw new Error('Every process must belong to a participant; refusing to drop unreferenced processes.');
  const model=new Map(Array.from(doc.getElementsByTagNameNS(BPMN,'*')).filter(n=>key(n)).map(n=>[key(n),n]));
  function pool(node){if(node?.localName==='participant')return participants.includes(node)?node:null;for(let p=node;p?.nodeType===1;p=p.parentNode)if(p.localName==='process')return owner.get(key(p));return null;}
  const messages=kids(collaboration).filter(n=>n.localName==='messageFlow');
  for(const m of messages){
    if(!key(m))throw new Error('Message flow requires an id.');
    const a=model.get(attr(m,'sourceRef')),b=model.get(attr(m,'targetRef'));
    const interaction=n=>n && (n.localName==='participant'||/Task$|^task$|Event$|Activity$|Process$|^transaction$/.test(n.localName));
    if(!interaction(a)||!interaction(b)||!pool(a)||!pool(b)||pool(a)===pool(b))throw new Error(`Invalid message flow ${key(m)}: endpoints must belong to different participants.`);
  }
  return {root:collaboration,participants,messages,owner,pool,model};
}
