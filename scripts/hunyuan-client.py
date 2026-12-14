"""Optional client for Tencent's studio endpoint. Never send personal photos."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import shutil

os.environ['HF_HUB_DISABLE_IMPLICIT_TOKEN']='1'
from gradio_client import Client,handle_file

BASE=Path(__file__).resolve().parents[1]/'.local/wp2'
URL='https://tencent-hunyuan3d-2.hf.space/'
STUDIES={'george','white','pritchard','hauser','queta','lucky'}


def generate(part):
    name=part+('-sculpt' if part=='lucky' else '-head')
    src=BASE/'images'/(name+'.png')
    record=json.loads(src.with_suffix('.json').read_text(encoding='utf8'))
    assert record['id']==name and record['model']=='image_gen (built-in)'
    assert hashlib.sha256(src.read_bytes()).hexdigest()==record['sha256']
    folder=BASE/'studio'/part
    folder.mkdir(parents=True,exist_ok=True)
    if (folder/'shape.glb').exists():
        raise FileExistsError(folder/'shape.glb')
    params=dict(steps=38,guidance_scale=5.,seed=1306,octree_resolution=512,
                check_box_rembg=True,num_chunks=8000,randomize_seed=False)
    print('Submitting studio study',name,params,flush=True)
    # Older Gradio 4 File widgets wrap the returned path in an update dict.
    # Resume a completed download without consuming another GPU job.
    cache=list(folder.glob('*/white_mesh.glb'))
    if len(cache)>1:raise ValueError('Ambiguous completed outputs')
    if cache:
        result=[str(cache[0]),None,None,params['seed']]
    else:
        client=Client(URL,download_files=folder,verbose=False)
        result=client.predict('',handle_file(str(src)),None,None,None,None,**params,api_name='/shape_generation')
    info=dict(source=record['sha256'],url=URL,params=params,outputs=[],stats=result[2],seed=result[3])
    for path in result[:1]:
        if not path:
            continue
        if isinstance(path,dict):path=path['value']
        obj=Path(path).resolve()
        if not obj.is_relative_to(folder.resolve()):raise ValueError('Unexpected export location')
        with obj.open('rb') as file:
            if file.read(4)!=b'glTF':continue
            file.seek(12)
            size=int.from_bytes(file.read(4),'little')
            assert file.read(4)==b'JSON' and size<16000000
            gltf=json.loads(file.read(size))
        textured=bool(gltf.get('images'))
        dest=folder/('textured.glb' if textured else 'shape.glb')
        with dest.open('xb') as out, obj.open('rb') as inp:
            shutil.copyfileobj(inp,out)
        info['outputs'].append(dict(name=dest.name,bytes=dest.stat().st_size,
                                     sha256=hashlib.sha256(dest.read_bytes()).hexdigest()))
    (folder/'request.json').write_text(json.dumps(info,indent=2),encoding='utf8')
    print(info['outputs'],flush=True)
    if not (folder/'shape.glb').exists():raise ValueError('No shape output')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('part',choices=sorted(STUDIES))
    generate(parser.parse_args().part)
