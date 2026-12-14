import { execFileSync } from 'node:child_process'
import { existsSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { source, material, normalMap, rgb, clamp, ensureFolders } from './art-pack.mjs'

// Each outline is drawn on a 64 x 100 drafting grid. Counters use even-odd fill.
// A compact varsity alphabet keeps the nameplates independent of local fonts.
const outlines={
 D:'M0 0H46L64 18V82L46 100H0Z M19 19V81H39L45 75V25L39 19Z',
 H:'M0 0H19V40H45V0H64V100H45V59H19V100H0Z',
 P:'M0 0H49L64 15V46L49 61H19V100H0Z M19 18V43H39L45 37V24L39 18Z',
 Q:'M0 16L16 0H48L64 16V84L59 89L67 100H44L42 97L39 100H16L0 84Z M19 24V76L25 82H32L25 70H43L45 74V24L39 18H25Z',
 W:'M0 0H16V67L25 31H39L48 67V0H64V100H44L32 62L20 100H0Z',
 8:'M0 14L14 0H50L64 14V39L54 49L64 59V86L50 100H14L0 86V59L10 49L0 39Z M17 20V36L22 41H42L47 36V20L42 15H22Z M17 64V80L22 85H42L47 80V64L42 59H22Z',
 9:'M0 14L14 0H50L64 14V86L50 100H14L0 86V72H17V80L22 85H42L47 80V57H14L0 43Z M17 20V37L22 42H47V20L42 15H22Z',
 A:'M0 100V20L17 0H47L64 20V100H45V65H19V100Z M19 47H45V24L39 18H25L19 24Z',
 B:'M0 0H49L64 15V41L55 50L64 59V85L49 100H0Z M19 18V41H40L45 36V23L40 18Z M19 59V82H40L45 77V64L40 59Z',
 C:'M64 37H45V24L39 18H25L19 24V76L25 82H39L45 76V63H64V84L48 100H16L0 84V16L16 0H48L64 16Z',
 E:'M0 0H64V18H19V41H55V59H19V82H64V100H0Z',
 G:'M64 35H45V24L39 18H25L19 24V76L25 82H39L45 76V61H31V45H64V84L48 100H16L0 84V16L16 0H48L64 16Z',
 I:'M8 0H56V17H42V83H56V100H8V83H22V17H8Z',
 L:'M0 0H19V82H64V100H0Z',
 M:'M0 100V0H19L32 39L45 0H64V100H47V42L36 74H28L17 42V100Z',
 N:'M0 100V0H18L46 58V0H64V100H46L18 42V100Z',
 O:'M0 16L16 0H48L64 16V84L48 100H16L0 84Z M19 24V76L25 82H39L45 76V24L39 18H25Z',
 R:'M0 0H49L64 15V46L49 60L64 100H44L30 62H19V100H0Z M19 18V44H39L45 38V24L39 18Z',
 S:'M64 32H45V23L40 18H24L19 23V35L24 40H49L64 55V85L49 100H15L0 85V68H19V77L24 82H40L45 77V63L40 58H15L0 43V15L15 0H49L64 15Z',
 T:'M0 0H64V19H42V100H22V19H0Z',
 U:'M0 0H19V76L25 82H39L45 76V0H64V84L48 100H16L0 84Z',
 Z:'M0 0H64V17L22 82H64V100H0V83L42 18H0Z',
 0:'M0 14L14 0H50L64 14V86L50 100H14L0 86Z M16 20V80L21 85H43L48 80V20L43 15H21Z',
 1:'M8 12L32 0H45V85H58V100H9V85H27V20L8 28Z',
 3:'M0 14L14 0H50L64 14V41L55 50L64 59V86L50 100H14L0 86V70H17V80L22 85H42L47 80V62L42 57H23V42H42L47 37V20L42 15H22L17 20V30H0Z'
}
export const uniforms=[
  {id:'razer', front:'CELTICS', back:'RAZER', number:'0',base:'F5F1E6',letters:'007A33'},
  {id:'tatum', front:'BOSTON', back:'TATUM', number:'0',base:'007A33',letters:'F5F1E6'},
  {id:'george',front:'BOSTON', back:'GEORGE',number:'13',base:'007A33',letters:'F5F1E6'},
  ...JSON.parse(readFileSync('src/content/roster.json')).filter(p=>!p.star).map(p=>({
    id:p.id,front:'BOSTON',back:p.name.en.split(' ').at(-1).toUpperCase(),number:String(p.number),
    base:'007A33',letters:'F5F1E6'
  }))
]
const size=2048
function lettering(word,cx,y,h,advance,curvature) {
  if([...word].some(c=>!outlines[c]))throw Error('Missing varsity glyph for '+word)
  const scale=h/100
  return [...word].map((c,i)=>{
    const t=i-(word.length-1)/2
    const slope=2*t*curvature/advance
    const tx=cx+t*advance,ty=y+curvature*t*t
    const rot=Math.atan(slope)*180/Math.PI
    return '<path fill-rule="evenodd" d="'+outlines[c]+'" transform="translate('+tx+' '+ty+') rotate('+rot+') scale('+scale+') translate(-32 -50)"/>'
  }).join('')
}
async function makeKit(kit,yarn) {
  const double=kit.number.length>1
  const long=kit.back.length>6
  const shapes=lettering(kit.front,512,606,140,118,10)
    +lettering(kit.back,1536,482,long?108:128,long?88:110,long?4:7)
    +lettering(kit.number,512,1007,double?389:423,287,0)
    +lettering(kit.number,1536,950,double?488:526,359,0)
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048"><rect width="100%" height="100%"/><g fill="white">'+shapes+'</g></svg>'
  const mask=await sharp(Buffer.from(svg)).greyscale().raw().toBuffer()
  const soft=await sharp(mask,{raw:{width:size,height:size,channels:1}}).blur(2.2).greyscale().raw().toBuffer()
  const field=new Float32Array(size*size), channels=Buffer.alloc(size*size*3)
  for (let y=0;y<size;++y) for(let x=0;x<size;++x) {
    const p=y*size+x, weight=mask[p]/255, rise=soft[p]/255
    const weave=yarn[(y%256)*256+x%256]/255
    const border=4*rise*(1-rise)
    const thread=Math.sin((x+y)*1.74)*.5+.5
    const stitch=Math.cos((x-y)*1.4)*.5+.5
    field[p]=.75*rise+.31*weave*(1-weight)+.085*weight*thread+border*(.24*stitch+.25)
    // Blender mixes the two cloth dyes in linear space, then modulates
    // fibre density. The blue channel holds the raised border coverage.
    channels[3*p]=mask[p]
    channels[3*p+1]=clamp(255*((1-weight)*(.71+weave*.39)+weight*(.91+thread*.09)))
    channels[3*p+2]=clamp(border*(1-stitch)*255)
  }
  await rgb(channels,size).png().toFile(material+'/'+kit.id+'-mask.png')
  await normalMap(field,size,.85).webp({lossless:true}).toFile(material+'/'+kit.id+'-normal.webp')
}

ensureFolders()
const yarn=await sharp(source+'/jersey-knit.png').resize(128,128).greyscale().raw().toBuffer()
const patch=new Uint8Array(256*256)
for (let y=0;y<256;++y) for (let x=0;x<256;++x) {
  patch[y*256+x]=yarn[Math.min(y,255-y)*128+Math.min(x,255-x)]
}
for (const kit of uniforms) await makeKit(kit,patch)
writeFileSync(material+'/kits.json',JSON.stringify(uniforms,null,2)+'\n')
const portable=resolve('.local/blender-4.5.17-windows-x64/blender.exe')
const blender=process.env.BLENDER_PATH || (existsSync(portable)?portable:'blender')
execFileSync(blender,['--background','--factory-startup','--disable-autoexec','--python-exit-code','1',
  '--python',resolve('scripts/bake-kit.py')],{stdio:'inherit',windowsHide:true})
for (const kit of uniforms) {
  const base=material+'/'+kit.id+'-albedo'
  await sharp(base+'.png').webp({lossless:true}).toFile(base+'.webp')
}
