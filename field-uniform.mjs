import { addPortrait } from './soldier-portrait.mjs';
export { fitPortrait, mountPortrait } from './soldier-portrait.mjs';

// Original bind-space tailoring for the existing CC0 mannequin. These surfaces are
// merged into its near LOD, not attached as separately drawn objects per soldier.
export function tailorUniform(T, part, B, parts, C) {
  addPortrait(T, part, B, parts);
  const vec=(x,y,z)=>new T.Vector3(x,y,z), tr=(x,y,z)=>new T.Matrix4().makeTranslation(x,y,z);
  const add=(g,b,c,m)=>{const p=part(g,B('DEF-'+b),c,m);parts.push(p);return p};
  function oval(b,c,x,y,z,rx,ry,rz) {return add(new T.SphereGeometry(1,12,8).scale(rx,ry,rz),b,c,tr(x,y,z))}
  function strip(b,c,p,q,width,depth) {const d=vec(...q).sub(vec(...p));const g=new T.BoxGeometry(width,d.length(),depth);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,1,0),d.normalize()));add(g,b,c,tr(...p.map((n,i)=>(n+q[i])/2)))}
  // Longitudinal rings. Each ring has its own joint, allowing knees and waist
  // to flex continuously without scaling a parent bone or changing foot travel.
  function cloth(rows,colour,{arm=0,fold=.026,n=16}={}) {
    const pos=[],ix=[];for(let j=0;j<rows.length;j++) {const [x,y,z,w,d,,crease=0]=rows[j];
      for(let i=0;i<n;i++){const a=i*Math.PI*2/n,f=1+fold*(Math.sin(3*a+j*.4)+.5*Math.cos(5*a-j*.7));
        const bias=crease*Math.cos(a+.65);
        pos.push(x+(arm?arm*bias:Math.sin(a)*w*f),y+(arm?Math.sin(a)*w*f:bias),z+Math.cos(a)*d*f);
        if(j){const k=(j-1)*n+i,l=(j-1)*n+(i+1)%n;if(arm===1)ix.push(k,k+n,l,l,k+n,l+n);else ix.push(k,l,k+n,l,l+n,k+n)}}}
    // Rows run bottom to top, or shoulder to wrist along +/- X. Cap the openings.
    for(let i=1;i<n-1;i++){const t=(rows.length-1)*n;if(arm===1)ix.push(0,i,i+1,t,t+i+1,t+i);else ix.push(0,i+1,i,t,t+i,t+i+1)}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();
    const p=add(g,rows[0][5],colour);for(let j=0;j<rows.length;j++)for(let i=0;i<n;i++)p.attributes.skinIndex.setX(j*n+i,B('DEF-'+rows[j][5]));
    return p;
  }
  const shirt=C.JACKET,fold=0xa99a82,seam=0x716659,canvas=C.PACK,web=C.WEB,hide=C.BOOT;
  cloth([[0,.925,-.006,.169,.14,'hips'],[0,.947,-.005,.173,.144,'hips'],[0,1.057,-.003,.147,.14,'spine001'],[0,1.11,-.002,.153,.14,'spine001'],[0,1.2,-.006,.163,.147,'spine002'],[0,1.33,-.012,.19,.155,'spine003'],[0,1.416,-.021,.202,.147,'spine003'],[0,1.464,-.029,.175,.115,'spine003'],[0,1.51,-.023,.096,.096,'neck']],shirt);
  // The turned collar rises up the neck. Both edges follow the same joint so
  // the neckline stays closed as a man turns his head over his shoulder.
  cloth([[0,1.474,-.019,.105,.102,'spine003'],[0,1.502,-.012,.089,.095,'neck'],[0,1.54,-.012,.078,.084,'neck']],seam,{fold:.011});
  cloth([[0,1.506,-.012,.094,.10,'neck'],[0,1.54,-.012,.082,.088,'neck']],fold,{fold:.009});
  strip('spine002',seam,[0,1.11,.145],[0,1.42,.132],.012,.007);
  for(const s of [-1,1]) {const sd=s===1?'L':'R',th='thigh'+sd,sh='shin'+sd,foot='foot'+sd,ua='upper_arm'+sd,fa='forearm'+sd;
    // Pleated, bloused trousers over the boot top and a strapped cargo pocket.
    const leg=(y,z,w,d,b,crease=0)=>[s*.095,y,z,w,d,b,crease];
    cloth([leg(.237,-.037,.060,.063,sh),leg(.256,-.037,.076,.078,sh),leg(.279,-.032,.073,.080,sh),leg(.301,-.033,.080,.088,sh,.017),leg(.326,-.035,.071,.082,sh,.019),leg(.349,-.032,.081,.095,sh,.022),leg(.404,-.027,.084,.101,sh),leg(.473,-.013,.077,.088,sh,-.018),leg(.502,-.005,.083,.092,sh,-.020),leg(.526,.001,.080,.088,sh,-.016),leg(.552,.005,.085,.099,th,-.010),leg(.568,.006,.080,.096,th,-.012),leg(.623,-.01,.085,.100,th),leg(.735,-.012,.096,.116,th),leg(.849,-.013,.102,.125,th),leg(.953,-.014,.097,.119,th)],C.TROUSER);
    const pocket=(y,x,w,d)=>[s*x,y,-.008,w,d,th];
    cloth([pocket(.618,.169,.018,.062),pocket(.628,.173,.024,.078),pocket(.746,.174,.025,.079),pocket(.765,.17,.017,.066)],0x897861,{n:10});
    cloth([pocket(.717,.183,.019,.074),pocket(.729,.183,.022,.080),pocket(.757,.18,.019,.081)],0x91836f,{n:10});
    cloth([leg(.698,-.010,.104,.111,th),leg(.71,-.010,.104,.112,th)],0x686b4f);
    // Boot with a projecting welt and toe, flexing above the ankle. Sole remains at bind floor.
    const bootStart=parts.length;
    cloth([leg(.007,.052,.066,.151,foot),leg(.022,.052,.069,.153,foot),leg(.032,.055,.067,.149,foot)],0x352f2a,{fold:0});
    cloth([leg(.030,.052,.067,.15,foot),leg(.049,.052,.068,.149,foot),leg(.068,.033,.065,.133,foot),leg(.09,-.003,.059,.098,foot),leg(.12,-.034,.059,.071,sh),leg(.195,-.037,.066,.073,sh),leg(.249,-.038,.069,.074,sh)],hide,{fold:.012});
    // Transfer the front of the welt and vamp to the toe joint across the ball
    // of the foot. A rigid overshoe spears through the floor in kneeling clips.
    for(const g of parts.slice(bootStart)){const {position,skinIndex,skinWeight}=g.attributes;
      for(let i=0;i<position.count;i++){const t=T.MathUtils.smoothstep(position.getZ(i),.074,.131);if(!t)continue;
        skinIndex.setY(i,B('DEF-toe'+sd));skinWeight.setXY(i,1-t,t)}}
    for(const y of [.192,.229]){cloth([leg(y,-.037,.070,.077,sh),leg(y+.015,-.037,.071,.078,sh)],0x625046,{fold:0});strip(sh,0x807765,[s*.162,y,-.043],[s*.162,y+.019,-.043],.012,.022)}
    for(let k=0;k<4;k++){let y=.088+k*.018,z=.061-k*.009;strip(k?'shin'+sd:foot,0x817565,[s*.094-.025,y,z],[s*.094+.024,y+.009,z-.006],.005,.006)}
    // Thin the clustered folds along the upper arm but leave room for the
    // elbow inside the fabric. The roll at the cuff still stands proud.
    const sleeve=(x,w,d,b,crease=0)=>{
      const taper=.885+.085*T.MathUtils.smoothstep(x,.31,.47);
      return [s*x,1.442,-.066,w*taper,d*taper,b,crease];
    };
    const sleeveGeo=cloth([sleeve(.135,.057,.066,ua),sleeve(.174,.089,.096,ua),sleeve(.206,.094,.098,ua),sleeve(.251,.085,.088,ua),sleeve(.317,.078,.081,ua),sleeve(.362,.074,.075,ua,.016),sleeve(.385,.078,.080,ua,.018),sleeve(.401,.071,.071,ua,.018),sleeve(.435,.078,.073,ua,-.012),sleeve(.449,.071,.073,ua,-.011),sleeve(.47,.070,.068,fa),sleeve(.512,.069,.064,fa)],shirt,{arm:s});
    const {position,skinIndex,skinWeight}=sleeveGeo.attributes;
    for(let i=0;i<position.count;i++){const x=Math.abs(position.getX(i));if(x<.205){const t=.72*(1-T.MathUtils.smoothstep(x,.135,.205));skinIndex.setY(i,B('DEF-shoulder'+sd));skinWeight.setXY(i,1-t,t)}}
    cloth([sleeve(.487,.069,.068,fa),sleeve(.494,.077,.072,fa),sleeve(.518,.074,.074,fa),sleeve(.541,.069,.068,fa),sleeve(.544,.062,.062,fa)],fold,{arm:s});
    // Sloped collar points, pleated pockets and continuous over-shoulder suspenders.
    const lapel=new T.BufferGeometry();lapel.setAttribute('position',new T.Float32BufferAttribute([
      s*.012,1.483,.103, s*.043,1.537,.067, s*.097,1.494,.069, s*.069,1.43,.122],3));
    lapel.setIndex(s>0?[0,3,1,1,3,2]:[0,1,3,1,2,3]);lapel.computeVertexNormals();add(lapel,'spine003',fold);
    for(const [y,z,b] of [[1.319,.135,'spine003'],[.991,.129,'hips']]){
      strip(b,0x877965,[s*.08,y-.048,z],[s*.08,y+.029,z],.092,.021);
      strip(b,fold,[s*.08,y+.012,z+.014],[s*.08,y+.033,z+.014],.096,.012);
      oval(b,seam,s*.08,y+.014,z+.022,.006,.006,.003)}
    const strap=[[s*.107,1.087,.12],[s*.127,1.32,.125],[s*.14,1.441,.093],[s*.128,1.475,-.016],[s*.113,1.435,-.128]];
    for(let i=1;i<strap.length;i++)strip(i===1?'spine002':'spine003',web,strap[i-1],strap[i],.033,.017);
    strip('spine002',0x5b5544,[s*.127,1.291,.139],[s*.127,1.306,.139],.038,.009);
  }
  // Sewn field pack with rounded corners, overlapping lid and bedroll lashings.
  cloth([[0,1.133,-.168,.111,.052,'spine003'],[0,1.155,-.183,.14,.072,'spine003'],[0,1.236,-.19,.149,.078,'spine003'],[0,1.407,-.18,.14,.076,'spine003'],[0,1.458,-.163,.12,.064,'spine003']],canvas);
  cloth([[0,1.304,-.236,.075,.022,'spine003'],[0,1.331,-.234,.131,.033,'spine003'],[0,1.421,-.221,.145,.042,'spine003'],[0,1.455,-.193,.13,.042,'spine003']],0x73745f,{n:14});
  for(const s of [-1,1])strip('spine003',0x494c40,[s*.074,1.187,-.256],[s*.074,1.384,-.261],.019,.009);
  // Low cross-roll sits behind, not above, the shoulders.
  oval('spine003',0x65623f,0,1.158,-.235,.163,.06,.061);
  for(const s of [-1,1])strip('spine003',0x68604c,[s*.092,1.117,-.273],[s*.092,1.201,-.278],.022,.012);
}
