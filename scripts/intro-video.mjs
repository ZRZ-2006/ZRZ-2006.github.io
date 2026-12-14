import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {renameSync} from 'node:fs'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import ffprobe from '@ffprobe-installer/ffprobe'

// Offline review copy, downsampled from the same 3840×2160 framebuffer.
// Real-time performance is measured separately by intro-play.mjs.
export async function record(page,folder){
  const duration=await page.evaluate(async()=>(await import('/src/intro/tunnel-timeline.ts')).duration)
  const fps=60,count=Math.round(duration*fps)
  const video=folder+'entrance.tmp.mp4'
  const encoder=spawn(ffmpeg.path,[
    '-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),
    '-vcodec','mjpeg','-i','pipe:0','-an','-pix_fmt','yuv420p','-vcodec','libx264',
    '-threads','6','-preset','fast','-crf','16','-movflags','+faststart',video
  ],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=once(encoder,'exit')
  // Capture the composited page, including the multilingual HTML overlay.
  try{
    for(let i=0;i<count;i++){
      await page.evaluate(t=>{window.draw(t)},i/fps)
      const jpeg=await page.screenshot({type:'jpeg',quality:95,scale:'css'})
      if(!i){
        const {default:sharp}=await import('sharp')
        const {width,height}=await sharp(jpeg).metadata()
        assert.deepEqual([width,height],[1920,1080])
      }
      if(!encoder.stdin.write(jpeg))await once(encoder.stdin,'drain')
      if(i%120===0)console.log(new Date().toISOString(),i,count)
    }
  }finally{
    encoder.stdin.end()
  }
  assert.equal((await done)[0],0)
  const streams=JSON.parse(execFileSync(ffprobe.path,['-loglevel','error','-show_streams','-of','json',video],
    {encoding:'utf8',windowsHide:true})).streams
  assert.equal(streams.length,1)
  const [track]=streams
  assert.deepEqual([track.width,track.height,track.r_frame_rate,+track.nb_frames,+track.duration],[1920,1080,'60/1',count,duration])
  renameSync(video,folder+'entrance.mp4')
  console.log('Verified',count,'frames',duration,'s')
}
