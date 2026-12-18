// Offline only. Trace the red enamel in each painted crop and keep the
// outer petal outline, including dark centres inside the bloom.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { portraitPoppies, widePoppies } from '../src/poppy-layout'

type Point = [number, number]
function simplify(path: Point[], tolerance: number): Point[] {
  const [x,y] = path[0], [u,v] = path[path.length-1]
  const dx = u-x, dy = v-y
  let split = 0, far = tolerance
  for (let i=1; i<path.length-1; i++) {
    const a=path[i][0]-x, b=path[i][1]-y
    const t=Math.max(0,Math.min(1,(a*dx+b*dy)/(dx*dx+dy*dy || 1)))
    const distance=Math.hypot(a-t*dx,b-t*dy)
    if (distance>far) { split=i; far=distance }
  }
  if (!split) return [path[0],path[path.length-1]]
  return [...simplify(path.slice(0,split+1),tolerance).slice(0,-1), ...simplify(path.slice(split),tolerance)]
}

function trace(rgb: Buffer, stride: number, x: number,y: number,w: number,h: number, wing = false) {
  const pitch=w+2
  const pixels=new Uint8Array(pitch*(h+2))
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const p=3*((y+j)*stride+x+i)
    const r=rgb[p],g=rgb[p+1],b=rgb[p+2]
    if(wing ? r>52 && g>r*.43 && b<g*.85 : r>42 && r>2.35*g && r>2.2*b) pixels[(j+1)*pitch+i+1]=1
  }
  // Close cracks in the print without extending the outline into brass.
  for(const dilate of [true,true,false,false]){
    const old=pixels.slice()
    for(let j=1;j<=h;j++) for(let i=1;i<=w;i++){
      const p=j*pitch+i
      const sum=old[p]+old[p-1]+old[p+1]+old[p-pitch]+old[p+pitch]
      pixels[p]=Number(dilate ? sum>0 : sum===5)
    }
  }
  const edges=new Map<number,number[]>()
  function edge(a:number,b:number) {
    const list=edges.get(a) ?? []
    list.push(b)
    edges.set(a,list)
  }
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const a=j*pitch+i, p=a+pitch+1
    if(!pixels[p])continue
    if(!pixels[p-pitch])edge(a,a+1)
    if(!pixels[p+1])edge(a+1,p)
    if(!pixels[p+pitch])edge(p,a+pitch)
    if(!pixels[p-1])edge(a+pitch,a)
  }
  let outline: Point[]=[], area=0
  for(const [start,steps] of edges) while(steps.length){
    let a=start, size=0
    const path:Point[]=[]
    do {
      path.push([a%pitch,Math.floor(a/pitch)])
      const b=edges.get(a)!.pop()!
      size+=(a%pitch)*Math.floor(b/pitch)-(b%pitch)*Math.floor(a/pitch)
      a=b
    } while(a!==start)
    if(size>area){area=size;outline=path}
  }
  if(area<w*h*.2)throw Error('Insufficient petal coverage at '+[x,y])
  const points=simplify([...outline,outline[0]],1.35).slice(0,-1).flat()
  console.log([x,y],Math.round(50*area/(w*h))+'%',points.length/2)
  return points.map((n,i) => Math.round(n*1000/(i%2?h:w)))
}
// Trace the green and bronze pods by hand. Their outlines share colors with
// nearby leadwork and stems, so the red enamel threshold cannot isolate them.
const pods: Record<string, [number, number, Point[]]> = {
  portrait0seedPod: [264, 240, [[91,120],[104,99],[132,85],[148,82],[153,66],[165,65],[174,54],[187,55],[198,47],[195,64],[209,85],[195,79],[205,108],[198,114],[184,90],[186,119],[178,144],[160,164],[134,174],[113,173],[99,163],[89,147]]],
  portrait1seedPod: [264, 288, [[31,73],[38,58],[71,31],[88,30],[99,40],[113,27],[130,31],[143,44],[138,60],[165,69],[186,90],[201,116],[207,150],[201,190],[183,220],[159,243],[134,251],[87,249],[59,234],[38,206],[25,175],[23,140],[30,113],[40,91]]],
  portrait1droopingBud: [312, 320, [[76,58],[104,51],[136,51],[167,63],[185,81],[169,85],[207,94],[234,117],[254,145],[267,178],[272,230],[263,256],[251,268],[248,291],[232,302],[213,300],[195,293],[179,301],[173,287],[143,271],[115,253],[95,233],[81,208],[72,177],[69,152],[76,143],[99,120],[105,101],[94,86],[78,80]]],
  wide0seedPod: [232, 240, [[10,178],[13,153],[26,130],[44,114],[65,104],[50,83],[71,86],[52,65],[77,74],[74,58],[90,78],[104,57],[110,80],[130,71],[122,91],[143,85],[136,100],[152,101],[140,112],[154,125],[128,122],[117,110],[120,147],[111,180],[97,202],[73,217],[53,222],[36,215],[22,202]]],
  wide1seedPod: [312, 344, [[49,79],[61,64],[81,56],[96,40],[113,27],[131,34],[140,23],[157,22],[176,31],[186,49],[185,63],[219,77],[246,99],[265,133],[275,167],[277,204],[267,243],[247,275],[220,295],[190,305],[149,302],[109,286],[79,261],[58,230],[51,194],[52,161],[58,131],[71,100],[55,96]]],
  wide1droopingBud: [304, 320, [[67,18],[91,14],[114,17],[144,26],[167,45],[192,57],[216,81],[235,110],[250,146],[250,174],[246,184],[240,209],[231,231],[211,241],[196,235],[184,238],[187,226],[165,212],[137,196],[112,176],[92,146],[81,117],[76,95],[90,83],[100,69],[101,55],[91,46],[70,32]]],
}

const shapes:Record<string,number[]>={}
for(const [layout,crops] of [['portrait',portraitPoppies],['wide',widePoppies]] as const){
  for(const day of [0,1]){
    const stem=day?'vitrail':'opening'
    const file='public/art/'+stem+(layout==='portrait'?'-mobile':'')+'.webp'
    const width=layout==='portrait'?(day?863:864):1586
    const rgb=execFileSync('ffmpeg',['-v','error','-i',file,'-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:8000000})
    if (!day && layout==='wide') shapes.wideMoth=trace(rgb,width,184,14,61,65,true)
    if (!day && layout==='portrait') shapes.portraitMoth=trace(rgb,width,177,305,85,77,true)
    for (const [name, x, y, w, h] of crops[day]) {
      const key = layout + day + name
      const pod = pods[key]
      shapes[key] = pod
        ? pod[2].flatMap(([x, y]) => [Math.round(x * 1000 / pod[0]), Math.round(y * 1000 / pod[1])])
        : trace(rgb, width, x, y, w, h)
    }
  }
}
writeFileSync('src/petal-outlines.ts','// Generated by scripts/trace-petals.ts. Coordinates are thousandths of the local crop.\nexport const outlines: Record<string, number[]> = {\n'+Object.entries(shapes).map(([name,points])=>'  '+name+': '+JSON.stringify(points)+',').join('\n')+'\n}\n')
