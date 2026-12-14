import type * as T from 'three'
import type motions from '../content/motions.json'
export type Motion=typeof motions[number]
export interface Athlete {
  rig:T.Group
  mixer:T.AnimationMixer
  bones:Record<string,T.Bone>
  action:T.AnimationAction
  factor:number
  height:number
  floor:()=>number
  corrections:Map<string,number[]>
}
export function measureActor(actor:Athlete,id:string):void
export function fitPose(actor:Athlete,meta:Motion,frame:number,scale:number):void
export function clearReach(actor:Athlete):void
export function groundTrack(actor:Athlete,meta:Motion):void
export function stepIn(scale:number):number
