export const elements = ['water','fire','grass','ground','electric'] as const
export type Element = typeof elements[number]
export const defaultTray:Element[] = ['water','fire','grass','ground','electric','fire','water','grass']
export const traySize = defaultTray.length
export type Side = 0|1
export type Pair<T> = [T,T]
export type Reward = 'strike'|'heal'|'double'|'wager'
export type Item = 'potion'|'feather'|'charm'|'void'
export const items: Item[] = ['potion', 'feather', 'charm', 'void']
export type Prize = 'damage'|Item
export type Die = { id:number, side:Side, slot:number, element:Element, rolled:number, value:number, expires:number }
export type Gem = {reward:Reward, control:Pair<number>, winner:Side|null, damage:number}
export type Wager = {owner:Side, turn:Side, target:number, rolls:number[], limit:number, prize:Prize, left:number}
export type GameEvent = {id:number, kind:'throw'|'counter'|'hit'|'heal'|'item'|'prize'|'segment'|'wager'|'roll'|'bust'|'round'|'over', side:Side|null, amount?:number, item?:Item}
export type State = {
 phase:'play'|'wager'|'over', winner:Side|null, hp:Pair<number>, inventory:Pair<Item[]>, charm:Pair<number>, trays:Pair<Element[]>, dice:Die[],
 round:number, segment:number, elapsed:number, gems:Gem[], wager:Wager|null, events:GameEvent[]
}
export type Action = {type:'throw',slot:number}|{type:'roll'}|{type:'hold'}|{type:'use',slot:number}
export type Difficulty = 'easy'|'normal'|'hard'
// All times in milliseconds. elapsed = round play time 0..60000. segment is zero-based.
// createGame(trays:Pair<Element[]>,rng?:()=>number,startingItems?:Pair<Item[]>):State
// advance(s:State,ms:number,rng?:()=>number):void
// act(s:State,side:Side,action:Action,rng?:()=>number):boolean
// scores(s:State):Pair<number> ; beats(element:Element,target:Element):boolean
// createCpu(difficulty:Difficulty,rng?:()=>number):(s:State,ms:number)=>void   // acts as side 1
