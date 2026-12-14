import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import ffprobe from '@ffprobe-installer/ffprobe'

// Deterministic local review copy. The frame rate of this file is not a GPU
// benchmark. GPU timing is collected separately via requestAnimationFrame.
export async function recordMotion(page, output) {
  const movie = output+'/motions.mp4'
  const encoder = spawn(ffmpeg.path,[
    '-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','60',
    '-vcodec','mjpeg','-i','pipe:0','-an','-pix_fmt','yuv420p','-vcodec','libx264',
    '-threads','6','-preset','fast','-crf','16','-movflags','+faststart',movie
  ],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done = once(encoder,'exit')
  let total=0
  const shots = [
    ['swagger-walk',0,82,'rear'], ['swagger-walk',83,167,'full'],
    ['high-five-left',0,56,'pair'], ['high-five-right',0,56,'pair'],
    ['star-dap',0,12,'full'], ['star-dap',13,65,'pair',.28], ['star-dap',66,88,'full'],
    ['crowd-cheer',0,174,'full'], ['clapping',0,69,'full'],
    ['turnaround-fist-pump',0,197,'full'], ['tunnel-jog',0,49,'full'],
  ]
  try {
    for (const [name,start,end,lens,speed=1] of shots) {
      await page.evaluate(([name,lens,speed])=>{
        studio.select(name,lens)
        const tag=document.querySelector('#title')
        if (speed!==1) tag.textContent += '   ·   0.28×'
        else tag.textContent = tag.textContent.split('   ·')[0]
      },[name,lens,speed])
      for(let n=0; n<=Math.round((end-start)/speed); n++) {
        await page.evaluate(t=>studio.render(t),Math.min(start+n*speed,end))
        const jpeg=await page.screenshot({type:'jpeg',quality:95,scale:'css'})
        if(!encoder.stdin.write(jpeg)) await once(encoder.stdin,'drain')
        total++
      }
      console.log('Recorded',name,lens,total)
    }
  } finally {
    encoder.stdin.end()
  }
  const [exitCode]=await done
  assert.equal(exitCode,0)
  const track=JSON.parse(execFileSync(ffprobe.path,['-loglevel','error','-show_streams','-of','json',movie],
    {encoding:'utf8',windowsHide:true})).streams[0]
  assert.deepEqual([track.width,track.height,track.r_frame_rate,+track.nb_frames],[1920,1080,'60/1',total])
  console.log('Review video verified',movie,total,'frames')
}
