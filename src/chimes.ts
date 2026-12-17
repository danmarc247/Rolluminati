// A soft, struck metal idiophone above the sampled foley. The profiles are
// independent for the two rooms. Signed intervals give initiative a direction.
// [first MIDI key, relative pitches, spacing, decay, level, brightness]
type Phrase = readonly [number, readonly number[], number, number, number, number]
const calls = {
  lead:[[55,[0,7],.104,.40,.047,.55],[62,[0,4],.087,.34,.044,.77]],
  rival:[[55,[0,-5],.133,.43,.048,.67],[66,[0,-4],.106,.36,.046,.68]],
  tie:[[51,[0,12],.028,.24,.033,.42],[57,[0,12],.034,.23,.033,.56]],
  strike:[[39,[0,12],.047,.72,.065,.6],[50,[0,7],.052,.58,.064,.83]],
  double:[[39,[0,7,12],.115,.86,.084,.88],[50,[0,12,16],.098,.74,.078,.99]],
  draw:[[56,[0,-1,-5],.097,.48,.044,.38],[62,[0,-2,-5],.088,.45,.042,.65]],
  full:[[51,[0,7,12,15],.085,.94,.068,.8],[55,[0,4,7,12],.084,.72,.06,.98]],
  potion:[[60,[0,3,7],.093,.58,.049,.4],[64,[0,5,9],.095,.57,.047,.64]],
  charm:[[63,[0,7,12],.057,.81,.053,.91],[71,[0,5,12],.053,.66,.046,.94]],
  void:[[58,[0,-5,-12],.082,.55,.067,.49],[62,[0,-7,-12],.067,.48,.062,.64]],
  feather:[[48,[0,7,12,19],.105,1.05,.072,.63],[55,[0,7,12,16],.107,.93,.062,.8]],
  prize:[[68,[0,3,7],.083,.69,.057,.88],[69,[0,4,9],.091,.63,.055,.92]],
  bust:[[51,[0,-1,-7],.067,.38,.068,.55],[57,[0,-2,-7],.071,.31,.06,.68]],
  steal:[[48,[0,7,-1],.083,.46,.046,.6],[55,[0,5,-2],.067,.34,.044,.87]],
  bank:[[51,[0,12,7],.064,.54,.046,.53],[57,[0,7,4],.06,.43,.047,.74]],
  round:[[43,[0,7,14],.17,1,.057,.48],[50,[0,7,16],.144,.86,.052,.7]],
  grant:[[50,[0,3,7,12],.069,.49,.055,.8],[60,[0,7,12],.067,.45,.056,.95]],
  pass:[[56,[0,-5,-12],.126,.40,.041,.37],[69,[0,-4],.098,.39,.042,.56]],
  stolen:[[63,[0,-2,-7,0],.078,.55,.062,.77],[69,[0,-5,2],.067,.55,.056,.89]],
  drain:[[56,[0,-12],.063,.45,.05,.31],[59,[0,-7],.054,.42,.045,.53]],
} as const satisfies Record<string,readonly [Phrase,Phrase]>
export type Call=keyof typeof calls

const last=new Map<Call,number>()
let lastLead=-Infinity
export function chime(context:AudioContext,output:GainNode,day:boolean,call:Call,strength:number){
  const now=context.currentTime
  const soft=call==='lead'||call==='rival'||call==='tie'
  if(now-(last.get(call)??-Infinity)<.27||soft&&now-lastLead<.68)return
  last.set(call,now)
  if(soft)lastLead=now
  const [key,intervals,gap,tail,volume,color]=calls[call][Number(day)]
  const level=volume*Math.max(.2,Math.min(strength,1.25))
  const pan=context.createStereoPanner()
  pan.pan.value=call==='lead'?-.14:call==='rival'?.14:0
  const echo=context.createDelay(.3)
  echo.delayTime.value=day?.073:.115
  const room=context.createGain()
  room.gain.value=day?.089:.14
  pan.connect(output)
  pan.connect(echo).connect(room).connect(output)
  let active=0
  // Small variations in the partials emulate the felt hitting a different
  // point of the same bar. The pitch stays fixed as the intensity rises.
  const strike=.94+Math.random()*.1
  const decay=tail*(.93+Math.random()*.14)
  const partials=day?[1,2.008,4.14]:[1,2.01,3.913]
  intervals.forEach((interval,i)=>{
    const start=now+.018+gap*i*strike
    const base=440*2**((key+interval-69)/12)
    partials.forEach((ratio,h)=>{
      const osc=context.createOscillator()
      const envelope=context.createGain()
      osc.frequency.value=base*ratio
      const peak=level*(1-.12*i)*[1,.26*color,.105*color][h]
      const end=start+decay/(1+h*.93)
      envelope.gain.setValueAtTime(0,start)
      envelope.gain.linearRampToValueAtTime(peak,start+.013/(h+1))
      envelope.gain.exponentialRampToValueAtTime(.00002,end)
      osc.connect(envelope).connect(pan)
      active++
      osc.onended=()=>{
        osc.disconnect();envelope.disconnect()
        if(--active===0)window.setTimeout(()=>{pan.disconnect();echo.disconnect();room.disconnect()},170)
      }
      osc.start(start);osc.stop(end+.008)
    })
  })
}
