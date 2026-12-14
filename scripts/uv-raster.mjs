// Rasterize unwrapped triangles and pad eight texels across chart borders.
export function projectTriangles({coords,mark,n,tex,relief,paint}) {
  mark.fill(0)
  for(let v=0;v<coords.length;v+=15) {
    const x0=coords[v+3]*n-.5,y0=(1-coords[v+4])*n-.5
    const x1=coords[v+8]*n-.5,y1=(1-coords[v+9])*n-.5
    const x2=coords[v+13]*n-.5,y2=(1-coords[v+14])*n-.5
    const det=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
    if(Math.abs(det)<1e-6)continue
    const xmin=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),xmax=Math.min(n-1,Math.floor(Math.max(x0,x1,x2)))
    const ymin=Math.max(0,Math.ceil(Math.min(y0,y1,y2))),ymax=Math.min(n-1,Math.floor(Math.max(y0,y1,y2)))
    for(let py=ymin;py<=ymax;py++)for(let px=xmin;px<=xmax;px++) {
      const s=((y1-y2)*(px-x2)+(x2-x1)*(py-y2))/det
      const t=((y2-y0)*(px-x2)+(x0-x2)*(py-y2))/det
      const h=1-s-t
      if(s<-.00001||t<-.00001||h<-.00001)continue
      paint(py*n+px,...[0,1,2].map(j=>coords[v+j]*s+coords[v+j+5]*t+coords[v+j+10]*h))
    }
  }
  // Expand chart edges into the gutter before mip generation.
  for(let round=1;round<=8;round++)for(let p=n;p<n*n-n;p++) {
    if(mark[p])continue
    let q=p-n
    if(mark[q]!==round)q=p+1
    if(mark[q]!==round)q=p-1
    if(mark[q]!==round)q=p+n
    if(mark[q]!==round)continue
    mark[p]=round+1
    if(relief)relief[p]=relief[q]
    for(let k=0;k<3;k++)tex[p*3+k]=tex[q*3+k]
  }
}
