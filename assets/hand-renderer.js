// Each rigid part follows its link in the public A3.2 URDF hierarchy.
const handDisplay=(()=>{
  const identity=()=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  function linkMatrix(parent,node,angle){
    if(!angle)return parent;
    const [x,y,z]=node.axis,[px,py,pz]=node.pivot,c=Math.cos(angle),s=Math.sin(angle),t=1-c;
    const local=new Float32Array([
      c+x*x*t,y*x*t+z*s,z*x*t-y*s,0, x*y*t-z*s,c+y*y*t,z*y*t+x*s,0,
      x*z*t+y*s,y*z*t-x*s,c+z*z*t,0,0,0,0,1
    ]);
    for(let row=0;row<3;row++)local[12+row]=node.pivot[row]-local[row]*px-local[4+row]*py-local[8+row]*pz;
    const out=new Float32Array(16);
    for(let col=0;col<4;col++)for(let row=0;row<4;row++){
      out[4*col+row]=parent[row]*local[4*col]+parent[row+4]*local[4*col+1]+parent[row+8]*local[4*col+2]+parent[row+12]*local[4*col+3];
    }
    return out;
  }
  function pose(point,close){
    const matrices=[];
    for(const node of handModel.rig){
      matrices.push(node.parent<0?identity():linkMatrix(matrices[node.parent],node,node.point*point+node.close*close));
    }
    return matrices;
  }
  function geometry(){
    const raw=Uint8Array.from(atob(handModel.data),ch=>ch.charCodeAt(0)),header=new DataView(raw.buffer);
    const count=header.getUint32(0,true),indexCount=header.getUint32(4,true);
    const Index=count<65536?Uint16Array:Uint32Array;
    return {count,vertices:new Uint8Array(raw.buffer,8,count*16),indices:new Index(raw.buffer,8+count*16,indexCount)};
  }
  function gpu(gl,mesh,atlas){
    const wide=mesh.indices.BYTES_PER_ELEMENT===4;
    if(wide&&!gl.getExtension('OES_element_index_uint'))throw Error('32-bit indices unavailable');
    const program=gl.createProgram();
    const vertex=[
      'attribute vec3 aPosition,aNormal; attribute vec2 aSurface;',
      'uniform mat4 uLink; uniform mat3 uView; uniform vec2 uScale;',
      'varying mediump vec3 vNormal; varying mediump vec2 vTile; varying mediump float vAO;',
      'void main(){vec3 p=uView*(uLink*vec4(aPosition,1.)).xyz;gl_Position=vec4(p.xy*uScale,-p.z,1.);',
      'vNormal=uView*mat3(uLink)*aNormal;vTile=vec2(mod(aSurface.x,3.),floor(aSurface.x/3.));vAO=pow(aSurface.y/255.,.45);}'
    ].join('\n');
    const fragment=[
      'precision mediump float; varying mediump vec3 vNormal; varying mediump vec2 vTile; varying mediump float vAO;',
      'uniform sampler2D uFinish; void main(){vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;',
      'vec2 uv=(vTile*256.+.5+(n.xy*vec2(.5,-.5)+.5)*255.)/768.;gl_FragColor=vec4(texture2D(uFinish,uv).rgb*vAO,1.);}'
    ].join('\n');
    for(const [type,text] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const sh=gl.createShader(type);gl.shaderSource(sh,text);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);gl.deleteShader(sh);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    for(const [target,contents] of [[gl.ARRAY_BUFFER,mesh.vertices],[gl.ELEMENT_ARRAY_BUFFER,mesh.indices]]){
      gl.bindBuffer(target,gl.createBuffer());gl.bufferData(target,contents,gl.STATIC_DRAW);
    }
    for(const [name,size,type,normalized,offset] of [['aPosition',3,gl.SHORT,true,0],['aNormal',3,gl.SHORT,true,6],['aSurface',2,gl.UNSIGNED_BYTE,false,12]]){
      const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,type,normalized,16,offset);
    }
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
    const view=gl.getUniformLocation(program,'uView'),link=gl.getUniformLocation(program,'uLink'),scale=gl.getUniformLocation(program,'uScale');
    gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
    return (m,w,h,bones)=>{
      const k=1.98*Math.min(w,h);
      gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(view,false,m);gl.uniform2f(scale,k/w,k/h);
      let start=0;
      handModel.rig.forEach((item,i)=>{
        if(!item.count)return;
        gl.uniformMatrix4fv(link,false,bones[i]);
        gl.drawElements(gl.TRIANGLES,item.count,wide?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,start*mesh.indices.BYTES_PER_ELEMENT);
        start+=item.count;
      });
    };
  }
  return {pose,geometry,gpu};
})();


// Browsers without WebGL can still rotate the same assembly on all three axes.
function makeHandCanvas(ctx,mesh,atlas) {
  const {count,vertices:bytes,indices:faces}=mesh;
  const packed=new Int16Array(bytes.buffer,bytes.byteOffset,count*8);
  const positions=new Float32Array(count*3),normals=new Float32Array(count*3);
  const ambient=new Float32Array(count),tile=new Uint32Array(count);
  const screen=new Float32Array(count*3),lit=new Float32Array(count*3);
  const palette=document.createElement('canvas');
  palette.width=atlas.naturalWidth;palette.height=atlas.naturalHeight;
  const paletteCtx=palette.getContext('2d');
  paletteCtx.drawImage(atlas,0,0);
  const colors=paletteCtx.getImageData(0,0,palette.width,palette.height).data;
  const tileSize=palette.width/3;
  for(let i=0;i<count;i++) {
    const m=bytes[i*16+12];
    tile[i]=((m%3)*tileSize+Math.floor(m/3)*tileSize*palette.width)*4;
    ambient[i]=(bytes[i*16+13]/255)**.45;
    for(let j=0;j<3;j++) {
      positions[3*i+j]=packed[8*i+j]/32767;normals[3*i+j]=packed[8*i+3+j]/32767;
    }
  }
  const restPosition=positions.slice(),restNormal=normals.slice();
  let frame,depth,previousBones;
  return (m,w,h,bones)=>{
    if(bones!==previousBones){
      for(let i=0;i<count;i++){
        const b=bones[bytes[i*16+14]],j=i*3;
        const x=restPosition[j],y=restPosition[j+1],z=restPosition[j+2];
        const nx=restNormal[j],ny=restNormal[j+1],nz=restNormal[j+2];
        for(let r=0;r<3;r++){
          positions[j+r]=b[r]*x+b[4+r]*y+b[8+r]*z+b[12+r];
          normals[j+r]=b[r]*nx+b[4+r]*ny+b[8+r]*nz;
        }
      }
      previousBones=bones;
    }
    if(!frame||frame.width!==w||frame.height!==h) {
      frame=ctx.createImageData(w,h);depth=new Float32Array(w*h);
    }
    const rgba=frame.data,factor=.99*Math.min(w,h);
    rgba.fill(0);depth.fill(-Infinity);
    for(let i=0;i<positions.length;i+=3) {
      const x=positions[i],y=positions[i+1],z=positions[i+2];
      screen[i]=w/2+factor*(m[0]*x+m[3]*y+m[6]*z);
      screen[i+1]=h/2-factor*(m[1]*x+m[4]*y+m[7]*z);
      screen[i+2]=m[2]*x+m[5]*y+m[8]*z;
      const a=normals[i],b=normals[i+1],c=normals[i+2];
      lit[i]=m[0]*a+m[3]*b+m[6]*c;
      lit[i+1]=m[1]*a+m[4]*b+m[7]*c;
      lit[i+2]=m[2]*a+m[5]*b+m[8]*c;
    }
    for(let i=0;i<faces.length;i+=3) {
      const ia=faces[i],ib=faces[i+1],ic=faces[i+2],a=ia*3,b=ib*3,c=ic*3;
      const ax=screen[a],ay=screen[a+1],bx=screen[b],by=screen[b+1],cx=screen[c],cy=screen[c+1];
      const ex=bx-ax,ey=by-ay,fx=cx-ax,fy=cy-ay,det=ex*fy-ey*fx;
      if(Math.abs(det)<1e-6) continue;
      const minX=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),maxX=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5));
      const minY=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),maxY=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));
      const db=fy/det,dc=-ey/det,az=screen[a+2],bz=screen[b+2],cz=screen[c+2];
      const sign=det<0?1:-1,base=tile[ia];
      for(let py=minY;py<=maxY;py++) {
        const dx=minX+.5-ax,dy=py+.5-ay;
        let wb=(dx*fy-dy*fx)/det,wc=(ex*dy-ey*dx)/det;
        for(let px=minX;px<=maxX;px++,wb+=db,wc+=dc) {
          const wa=1-wb-wc;
          if(wa<0||wb<0||wc<0) continue;
          const idx=py*w+px,z=wa*az+wb*bz+wc*cz;
          if(z<=depth[idx]) continue;
          depth[idx]=z;
          const nx=wa*lit[a]+wb*lit[b]+wc*lit[c],ny=wa*lit[a+1]+wb*lit[b+1]+wc*lit[c+1];
          const nz=wa*lit[a+2]+wb*lit[b+2]+wc*lit[c+2];
          const scale=sign/Math.sqrt(nx*nx+ny*ny+nz*nz||1);
          const u=Math.max(0,Math.min(255,Math.round((nx*scale+1)*127.5)));
          const v=Math.max(0,Math.min(255,Math.round((1-ny*scale)*127.5)));
          const tex=base+4*(u+v*palette.width),out=4*idx,ao=wa*ambient[ia]+wb*ambient[ib]+wc*ambient[ic];
          rgba[out]=colors[tex]*ao;rgba[out+1]=colors[tex+1]*ao;rgba[out+2]=colors[tex+2]*ao;rgba[out+3]=255;
        }
      }
    }
    ctx.putImageData(frame,0,0);
  };
}
