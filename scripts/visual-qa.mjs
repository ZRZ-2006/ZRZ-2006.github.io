// Run all stages serially. Only the production screenshot browser uses
// a controlled clock. Every performance run starts a new Chrome process.
import assert from 'node:assert/strict'
import {execFileSync,execSync} from 'node:child_process'
import {mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {fingerprint,frames,read,sourceHash} from './final-gates.mjs'

const out='artifacts/wp7/'
mkdirSync(out,{recursive:true})
for(const file of ['report.json','index.html','inspection.json','frames.json'])rmSync(out+file,{force:true})
const save=(name,data)=>writeFileSync(out+name+'.json',JSON.stringify(data,null,2)+'\n')
const start=new Date().toISOString()
save('run',{start,status:'running'})
const env={...process.env,HIDDEN:'1'}
for(const key of ['BENCH','VIEWS','REPORT','FRAMES','CHROME_CHANNEL'])delete env[key]
const options={env,stdio:'inherit',windowsHide:true}
function run(name,...args){
  console.log('\nWP7 /',name,...args)
  execFileSync(process.execPath,['scripts/'+name+'.mjs',...args],options)
}
const headless='--headless',dist='--dist',sections='--sections'
execSync('npm run verify',options)
const source=sourceHash(),build=fingerprint('dist/')
run('final-frames',dist,headless)
const capture=read(out+'frames.json')
save('inspection',Object.fromEntries(Object.keys(frames).map(id=>[id,{sha256:capture.shots[id].sha256,pass:false,note:''}])))
run('intro-play',dist,headless)
run('hub-perf',dist,headless,sections,'--final')
run('arena-qa',headless)
run('arena-review')
run('intro-qa',headless)
run('hub-qa',headless,sections)
run('hub-review',sections)
run('smoke')
assert.equal(sourceHash(),source,'Runtime inputs changed during QA')
assert.equal(fingerprint('dist/'),build,'Production build changed during QA')
const files=['wp3/report','wp3/measurements','wp4/report','wp4/dist','wp6/report','wp6/dist','wp7/frames']
const records=Object.fromEntries(files.map(name=>[name,read('artifacts/'+name+'.json')]))
save('run',{start,finished:new Date().toISOString(),status:'captured',source,build,records})
run('final-review','--preview')
console.log('Review the six images and their original captures. Record findings against their SHA-256 in '+out+'inspection.json and run npm run review:final.')
