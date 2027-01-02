import * as T from 'three';

// Heights, blast deformation and footsteps all stay on the original terrain.
export function dressForeshore(terrain, weather, blast, mobile) {
  const mat=terrain.material;
  const loader=new T.TextureLoader();
  const textures={};
  // Populate a usable surface immediately. Slow or failed image requests
  // should never leave the sand black or tilt the fallback normals.
  const fallback={sand:'#a28e73',tide:'#756657',shingle:'#938773'};
  for (const name of ['sand','tide','shingle']) {
    for (const type of ['','-normal']) {
      const tex=loader.load(new URL('../assets/normandy/'+name+type+'.webp',import.meta.url).href);
      const sample=document.createElement('canvas');
      sample.height=sample.width=1;
      const paint=sample.getContext('2d');
      paint.fillStyle=type?'#8080ff':fallback[name];
      paint.fillRect(0,0,1,1);
      tex.image=sample;
      tex.needsUpdate=true;
      tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.anisotropy=mobile?1:4;
      if(!type) tex.colorSpace=T.SRGBColorSpace;
      textures[name+(type?'Normal':'Color')]={value:tex};
    }
  }
  // Layer onto the standard lighting chunks, retaining the shoreline's wet
  // film, vertex-painted crater damage, cloud shadows and original normals.
  const shoreline=mat.onBeforeCompile;
  mat.onBeforeCompile=function(shader,renderer) {
    shoreline.call(this,shader,renderer);
    Object.assign(shader.uniforms,textures,{weather:{value:weather},blast});
    shader.fragmentShader=`
      uniform sampler2D sandColor,tideColor,shingleColor;
      uniform sampler2D sandNormal,tideNormal,shingleNormal,weather;
      uniform vec4 blast;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=shorePoint.xz*vec2(1.,-1.);
      vec3 ridges=texture2D(weather,p*.008).rgb;
      vec2 uvSand=p*.102+ridges.gb*.016;
      vec2 uvWet=mat2(.95,.312,-.312,.95)*p*.27;
      vec2 uvStone=p*.192+vec2(.018,.04)*ridges.r;
      float berm=smoothstep(115.,178.,p.y);
      float drainage=texture2D(weather,p*vec2(.05,.018)+.1*ridges.r).r;
      float strip=sin(p.y*2.73+3.6*drainage+p.x*.39+2.3*ridges.r);
      float wetArea=smoothstep(-17.,-1.,-p.y+14.*(ridges.r-.5));
      float pools=smoothstep(.59,.8,drainage+.15*ridges.r+.04*strip)*wetArea;
      float damp=wetArea*smoothstep(-5.,36.,-p.y+9.*drainage);
      float stones=smoothstep(.48,.68,ridges.r+.18*drainage+.26*berm-.14*damp);
      vec3 sandBase=texture2D(sandColor,uvSand).rgb*1.95;
      vec3 silt=texture2D(tideColor,uvWet).rgb*2.45;
      vec3 gravel=texture2D(shingleColor,uvStone).rgb*1.61;
      vec3 bed=mix(mix(sandBase,silt,damp*.87),gravel,stones*.87);
      bed*=.75+.47*ridges.r+.19*drainage+.058*strip*damp;
      diffuseColor.rgb*=bed*vec3(1.,1.08,1.23)*(1.-.33*pools);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.92,.46,damp)*(1.-pools*.8);
    `).replace('#include <normal_fragment_maps>',`
      vec2 a=texture2D(sandNormal,uvSand).rg;
      vec2 b=texture2D(tideNormal,uvWet).rg;
      vec2 c=texture2D(shingleNormal,uvStone).rg;
      vec2 slope=(mix(mix(a,b,damp),c,stones)-.5)*vec2(1.28,-1.28);
      slope.y+=strip*.047*damp;
      slope*=1.-pools*.94;
      normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y));
    `).replace('#include <opaque_fragment>',`
      float facing=pow(1.-clamp(eyeDir.y,.0,1.),2.);
      float specularTide=pow(max(.0,dot(reflect(-eyeDir,wetNormal),normalize(vec3(-.28,.178,-1.)))),90.);
      outgoingLight=mix(outgoingLight,vec3(.39,.48,.54),pools*(.034+.33*facing));
      outgoingLight+=vec3(.94,.69,.39)*specularTide*(.09*damp+.36*pools);
      outgoingLight+=vec3(.96,.34,.087)*blast.z*(.18+pools)*exp(-.19*length((beach-blast.xy)*vec2(1.,.48)));
      #include <opaque_fragment>
    `);
  };
  mat.needsUpdate=true;
}

// Shell fragments, stranded weed and stones collect in narrow broken ribbons
// at the previous high tides. Reuse the same meshes across quality switches.
export function wrackLine(scene,ground) {
  let seed=113;
  const rng=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const obj=new T.Object3D(), tint=new T.Color(), count=3300;
  const bits=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshStandardMaterial({roughness:.82,flatShading:true}),count);
  bits.name='Wrack line';
  for(let i=0;i<count;i++) {
    const patch=i%180, cx=Math.sin(patch*11.41)*Math.pow((patch+1)/180,1.7)*114;
    const x=cx+(rng()-.5)*4.7;
    const z=32-(patch%5)*6.92+1.2*Math.sin(x*.47)+3.4*Math.sin(x*.12)+2.3*(rng()-.5);
    const weed=patch%6===2&&rng()<.76, shell=!weed&&rng()<.29;
    const s=weed?.055:shell?.032:.024+Math.pow(rng(),3)*.112;
    obj.position.set(x,ground(x,z)+s*.12,z);
    obj.scale.set(s*(weed?3.9:1.4),s*(weed?.24:.52),s*(weed?.57:.93));
    obj.rotation.set(rng()*.31,weed?rng()*.8:rng()*6.28,.19*rng());
    obj.updateMatrix(); bits.setMatrixAt(i,obj.matrix);
    tint.setHSL(weed?.211:.089+rng()*.055,weed?.26:.09+rng()*.15,
      weed?.105+rng()*.084:shell?.55+rng()*.21:.16+rng()*.29);
    bits.setColorAt(i,tint);
  }
  scene.add(bits);
  return mode=>{bits.count=mode==='low'?1000:mode==='balanced'?2200:count};
}
