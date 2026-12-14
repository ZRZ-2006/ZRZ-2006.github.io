import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { material, review, sha256, songs } from './art-pack.mjs'

async function measure(file,side) {
  const {width,height}=await sharp(file).metadata()
  assert.deepEqual([width,height],[side,side],file)
  const result={sha256:sha256(file),width,height}
  if(side===4096 || file.endsWith('normal.webp')) {
    const {data,info}=await sharp(file).removeAlpha().raw().toBuffer({resolveWithObject:true})
    const c=info.channels
    if(file.endsWith('normal.webp')) {
      let maxError=0, xy=0
      for(let p=0;p<data.length;p+=c) {
        const x=data[p]/127.5-1, y=data[p+1]/127.5-1, z=data[p+2]/127.5-1
        if (z<=0) throw Error('Inverted tangent normal')
        maxError=Math.max(maxError,Math.abs(Math.sqrt(x*x+y*y+z*z)-1))
        xy+=x*x+y*y
      }
      result.vectorError=maxError
      result.rmsSlope=Math.sqrt(xy/(side*side))
      assert.ok(maxError<.007 && result.rmsSlope>.01)
    }
    if (side===4096) {
      // Compare like with like: a repeat boundary is a joint between two
      // perpendicular parquet panels, not two samples of unbroken grain.
      let outer=0,inner=0
      for(let axis=0;axis<2;axis++) for(let k=0;k<8;k++) for(let i=0;i<side;i++) {
        const x=k*512, y=(x+side-1)%side
        const a=c*(axis===0 ? i*side+x : x*side+i),b=c*(axis===0 ? i*side+y : y*side+i)
        for(let j=0;j<c;j++){
          const delta=Math.abs(data[a+j]-data[b+j])
          if(k===0) outer+=delta
          else inner+=delta
        }
      }
      result.repeatDelta=outer/(2*side*c)
      result.internalJointDelta=inner/(14*side*c)
      result.ratio=result.repeatDelta/result.internalJointDelta
      assert.ok(result.ratio<1.35 && result.ratio>.6,file+' repeat joint '+result.ratio)
    }
  }
  return result
}
export async function auditArt() {
  const inputs=JSON.parse(readFileSync(review+'/prompts.json')).prompts
  for(const record of inputs) assert.equal(sha256('.local/wp2/images/'+record.id+'.png'),record.sha256)
  const boards=JSON.parse(readFileSync(material+'/parquet.json')).boards
  assert.equal(boards.length,256)
  assert.deepEqual(new Set(boards.map(b=>b.index)),new Set([0,1,2,3]))
  assert.equal(boards.filter(b=>b.vertical).length,128)
  const kits=JSON.parse(readFileSync(material+'/kits.json'))
  assert.deepEqual(kits.map(k=>[k.front,k.back,k.number]),[
    ['CELTICS','RAZER','0'],['BOSTON','TATUM','0'],['BOSTON','GEORGE','13'],
    ['BOSTON','WHITE','9'],['BOSTON','PRITCHARD','11'],['BOSTON','HAUSER','30'],['BOSTON','QUETA','88']])
  const metrics={}
  for (const name of ['maple-albedo.webp','maple-normal.webp','maple-roughness.png',
    'jersey-knit-normal.webp',...kits.flatMap(k=>['albedo','normal'].map(t=>k.id+'-'+t+'.webp'))]) {
    metrics[name]=await measure(material+'/'+name,name.startsWith('maple-')?4096:2048)
  }
  for (const song of songs) metrics[song.id]=await measure('public'+song.cover,1024)
  const portrait=JSON.parse(readFileSync(review+'/portrait.json'))
  assert.equal(sha256('public/img/razer.webp'),portrait.sha256)
  assert.equal(sha256('.local/references/razer.jpg'),portrait.source)
  assert.equal(sha256('.local/wp2/images/portrait.png'),portrait.mask)
  return {metrics,portrait}
}
