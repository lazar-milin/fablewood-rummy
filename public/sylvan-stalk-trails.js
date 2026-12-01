const directions=[[1,0],[-1,0],[0,1],[0,-1]];
const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const inside=(p,r)=>p.x>r.left&&p.x<r.right&&p.y>r.top&&p.y<r.bottom;

export function activeStalkLinks({melds,turns,names}){
 const byId=new Map(melds.map(meld=>[meld.id,meld]));
 const links=[];
 for(const path of melds){
  const pack=path.stalkedFrom&&byId.get(path.stalkedFrom);
  if(!pack||pack.closed||path.closed||path.stalkedUntilTurn<=turns)continue;
  const suit=path.suit==='hare'?'Hare':'Toad';
  const rankLabel={1:'A',10:'H',11:'B',12:'Q',13:'E'}[pack.rank]??pack.rank;
  links.push({number:links.length+1,tone:links.length%6,source:pack.id,target:path.id,rankLabel,
   label:`${names[pack.owner]}’s Pack → ${names[path.owner]}’s ${suit} Path`});
 }
 return links;
}

export function roundedStalkTrail(route,melds=[]){
 const point=({x,y})=>`${x} ${y}`;
 const toward=(from,to,radius)=>{
  const ratio=radius/distance(from,to);
  return {x:from.x+(to.x-from.x)*ratio,y:from.y+(to.y-from.y)*ratio};
 };
 const obstacles=melds.map(r=>({left:r.left-2,right:r.right+2,top:r.top-2,bottom:r.bottom+2}));
 function bendNearMeld(start,corner,end,radius){
  // At this sampling interval the curve travels at most one pixel per step.
  const steps=Math.max(1,Math.ceil(2*radius));
  for(let j=0;j<=steps;j++){
   const t=j/steps,u=1-t;
   const p={x:u*u*start.x+2*u*t*corner.x+t*t*end.x,y:u*u*start.y+2*u*t*corner.y+t*t*end.y};
   if(obstacles.some(rect=>inside(p,rect)))return true;
  }
  return false;
 }
 let path=`M ${point(route[0])}`;
 for(let i=1;i<route.length-1;i++){
  const [previous,corner,next]=route.slice(i-1,i+2);
  let radius=Math.min(42,distance(previous,corner)/(i===1?1:2),
   distance(corner,next)/(i===route.length-2?1:2));
  let start=toward(corner,previous,radius),end=toward(corner,next,radius);
  // Below this radius the bend stays inside the router's 4px clearance.
  while(radius>12&&bendNearMeld(start,corner,end,radius)){
   radius=Math.max(12,radius*.7);
   start=toward(corner,previous,radius);
   end=toward(corner,next,radius);
  }
  path+=` L ${point(start)} Q ${point(corner)} ${point(end)}`;
 }
 return `${path} L ${point(route.at(-1))}`;
}

function crosses(a,b,r){
 if(a.x===b.x)return a.x>r.left&&a.x<r.right&&Math.max(a.y,b.y)>r.top&&Math.min(a.y,b.y)<r.bottom;
 return a.y>r.top&&a.y<r.bottom&&Math.max(a.x,b.x)>r.left&&Math.min(a.x,b.x)<r.right;
}

function ports(rect,gap){
 const x=(rect.left+rect.right)/2,y=(rect.top+rect.bottom)/2;
 return [
  {edge:{x:rect.right,y},point:{x:rect.right+gap,y},axis:0},
  {edge:{x:rect.left,y},point:{x:rect.left-gap,y},axis:0},
  {edge:{x,y:rect.bottom},point:{x,y:rect.bottom+gap},axis:1},
  {edge:{x,y:rect.top},point:{x,y:rect.top-gap},axis:1}
 ];
}

function routeWithClearance({width,height},source,target,melds,gap,corridors){
 const obstacles=melds.map(rect=>({rect,left:rect.left-gap,right:rect.right+gap,top:rect.top-gap,bottom:rect.bottom+gap}));
 const inBounds=({x,y})=>x>=2&&x<=width-2&&y>=2&&y<=height-2;
 const usablePorts=rect=>ports(rect,gap).filter(({edge,point})=>inBounds(point)&&
  !obstacles.some(obstacle=>obstacle.rect!==rect&&crosses(edge,point,obstacle)));
 const starts=usablePorts(source),ends=usablePorts(target);
 if(!starts.length||!ends.length)return null;

 // The edges of inflated boxes form a grid of corridors around the melds.
 const portPoints=[...starts,...ends].map(port=>port.point);
 const boundaries=[...obstacles,...corridors];
 const xs=[...new Set([2,width-2,...portPoints.map(p=>p.x),...boundaries.flatMap(r=>[r.left,r.right])])]
  .filter(x=>x>=2&&x<=width-2).sort((a,b)=>a-b);
 const ys=[...new Set([2,height-2,...portPoints.map(p=>p.y),...boundaries.flatMap(r=>[r.top,r.bottom])])]
  .filter(y=>y>=2&&y<=height-2).sort((a,b)=>a-b);
 const goals=new Map(ends.map(port=>[`${port.point.x},${port.point.y}`,port.edge]));
 const best=new Map(),queue=[];
 const bendPenalty=14;
 function enqueue(ix,iy,axis,cost,previous,edge){
  const point={x:xs[ix],y:ys[iy]},key=`${ix},${iy},${axis}`;
  if(cost>=(best.get(key)??Infinity))return;
  best.set(key,cost);
  const priority=cost+Math.min(...ends.map(end=>distance(point,end.point)));
  let lo=0,hi=queue.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(queue[mid].priority>priority)lo=mid+1;else hi=mid;}
  queue.splice(lo,0,{ix,iy,axis,cost,key,point,previous,edge,priority});
 }
 for(const start of starts)enqueue(xs.indexOf(start.point.x),ys.indexOf(start.point.y),start.axis,0,null,start.edge);

 while(queue.length){
  const current=queue.pop();
  if(current.cost!==best.get(current.key))continue;
  const edge=goals.get(`${current.point.x},${current.point.y}`);
  if(edge){
   const route=[edge];
   for(let node=current;node;node=node.previous){
    route.push(node.point);
    if(node.edge)route.push(node.edge);
   }
   route.reverse();
   return route.filter((p,i)=>i===0||i===route.length-1||
    !((p.x===route[i-1].x&&p.x===route[i+1].x)||(p.y===route[i-1].y&&p.y===route[i+1].y)));
  }
  for(const [dx,dy] of directions){
   const ix=current.ix+dx,iy=current.iy+dy,axis=dx?0:1;
   if(ix<0||ix>=xs.length||iy<0||iy>=ys.length)continue;
   const next={x:xs[ix],y:ys[iy]};
   if(obstacles.some(r=>inside(next,r)||crosses(current.point,next,r)))continue;
   const step=distance(current.point,next);
   const sharedCost=corridors.some(r=>crosses(current.point,next,r))?step*5:0;
   enqueue(ix,iy,axis,current.cost+step+sharedCost+(axis===current.axis?0:bendPenalty),current);
  }
 }
 return null;
}

export function routeStalkTrail(board,source,target,melds,existingRoutes=[]){
 const separation=6;
 const corridors=existingRoutes.flatMap(route=>route.slice(1).map((b,i)=>{
  const a=route[i];
  return {left:Math.min(a.x,b.x)-separation,right:Math.max(a.x,b.x)+separation,
   top:Math.min(a.y,b.y)-separation,bottom:Math.max(a.y,b.y)+separation};
 }));
 return routeWithClearance(board,source,target,melds,12,corridors)??routeWithClearance(board,source,target,melds,4,corridors);
}
