import * as THREE from 'three'
import { density, span, sunX, sunY, type SunMap } from './daylight'
import {
  focusFalloff,
  haze,
  shadow,
  sunlight,
  shaftSteps,
  shaftStride,
  taps,
  type FieldLens,
} from './fieldLens'
import { orbitRange } from './fieldLight'

// Keep both depth and colour on the GPU. The buffer is the native size of
// the recording, independent of the size of the desktop monitor.
export class LensPass {
  private target = new THREE.WebGLRenderTarget(1, 1, {
    depthTexture: new THREE.DepthTexture(1, 1),
    colorSpace: THREE.SRGBColorSpace,
    samples: 4,
  })
  private stage = new THREE.Scene()
  private screen = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private heights: THREE.DataTexture
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  constructor(sun: SunMap) {
    this.heights = new THREE.DataTexture(sun.heights, span, span, THREE.RedFormat, THREE.FloatType)
    this.heights.needsUpdate = true
    this.quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          film: { value: this.target.texture },
          distances: { value: this.target.depthTexture },
          heights: { value: this.heights },
          start: { value: new THREE.Vector2() },
          center: { value: new THREE.Vector3() },
          angles: { value: new THREE.Vector4() },
          field: { value: new THREE.Vector2() },
          planes: { value: new THREE.Vector2() },
          strength: { value: 0 },
          falloff: { value: 0 },
        },
        vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: fragment,
      }),
    )
    this.stage.add(this.quad)
  }

  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.OrthographicCamera,
    { sun, strength, view }: FieldLens,
  ) {
    const { width, height } = renderer.domElement
    this.target.setSize(width, height)
    const u = this.quad.material.uniforms
    u.field.value.set(camera.right - camera.left, camera.top - camera.bottom)
    u.falloff.value = focusFalloff(camera.right - camera.left)
    u.planes.value.set(camera.near, camera.far)
    u.start.value.set(sun.left, sun.top)
    u.center.value.set(view.x, view.y, view.z)
    u.angles.value.set(view.sx, view.sy, view.rise, view.run)
    u.strength.value = strength
    if (strength) this.heights.needsUpdate = true
    renderer.setRenderTarget(this.target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(this.stage, this.screen)
  }

  dispose() {
    this.target.dispose()
    this.heights.dispose()
    this.quad.geometry.dispose()
    this.quad.material.dispose()
  }
}

// Mirrors the software gather in fieldLens.ts. Depth for an orthographic
// projection is linear. Texture coordinates here start at the lower left.
const fragment = `
uniform sampler2D film,distances,heights;
uniform vec2 start,field,planes;
uniform vec3 center;
uniform vec4 angles;
uniform float strength,falloff;

float visibility(vec3 p) {
  vec2 uv=(p.xy-p.z*vec2(${sunX},${sunY}))*${density}.0-start;
  vec2 margin=min(uv,vec2(${span - 1}.0)-uv);
  float edge=clamp(min(margin.x,margin.y)/20.,0.,1.);
  if(edge<=0.) return 1.;
  ivec2 cell=ivec2(floor(uv));
  vec2 f=fract(uv);
  vec4 z=vec4(texelFetch(heights,cell,0).r,
              texelFetch(heights,cell+ivec2(1,0),0).r,
              texelFetch(heights,cell+ivec2(0,1),0).r,
              texelFetch(heights,cell+ivec2(1,1),0).r);
  vec4 shade=step(vec4(p.z+.095),z);
  return 1.-edge*mix(mix(shade.x,shade.y,f.x),mix(shade.z,shade.w,f.x),f.y);
}

float rangeAt(ivec2 at) {
  return ${orbitRange}.0-mix(planes.x,planes.y,texelFetch(distances,at,0).r);
}

vec4 pixel(ivec2 at){
  return sRGBTransferOETF(texelFetch(film,at,0));
}

float horizon(float d, float scale){
  return clamp(d*scale,-1.,1.)*clamp(1.4-abs(d)*3.,0.,1.);
}

const ivec2 taps[4]=ivec2[4](${taps.map(([x, y]) => 'ivec2(' + x + ',' + y + ')').join(',')});

void main(){
  ivec2 ij=ivec2(gl_FragCoord.xy), size=textureSize(film,0);
  vec4 src=pixel(ij);
  if(src.a==0.) { gl_FragColor=src; return; }
  float range=rangeAt(ij);
  float blur=clamp((abs(range)-.95)*falloff,0.,1.);
  vec3 rgb=src.rgb;
  float weight=1.,contact=0.;
  if(all(greaterThanEqual(ij,ivec2(2))) && all(lessThan(ij,size-ivec2(2)))) {
    for(int n=0;n<4;n++){
      ivec2 d=taps[n];
      float a=rangeAt(ij+d),b=rangeAt(ij-d);
      float scale=float(size.x)/(2.4*field.x*length(vec2(d)));
      contact+=max(0.,horizon(a-range,scale)+horizon(b-range,scale)-.12);
      if(blur<=0.) continue;
      float gain=blur*(n<2 ? 1. : .64*blur);
      if(abs(a)>=.95) {vec4 sampleA=pixel(ij+d);rgb+=sampleA.rgb*gain;weight+=sampleA.a*gain;}
      if(abs(b)>=.95) {vec4 sampleB=pixel(ij-d);rgb+=sampleB.rgb*gain;weight+=sampleB.a*gain;}
    }
  }
  rgb*=(1.-min(.33,contact*.09))/weight;
  if(strength>0.){
    vec2 xy=(gl_FragCoord.xy/vec2(size)-.5)*field;
    vec2 axis=angles.xy;
    vec3 ray=vec3(axis*angles.w,angles.z);
    vec3 p=center+vec3(vec2(axis.y,-axis.x)*xy.x-axis*xy.y*angles.z,xy.y*angles.w)+ray*range;
    float lit=visibility(p);
    float air=0.;
    for(int n=1;n<=${shaftSteps};n++)
      air+=visibility(p+ray*(float(n)*${shaftStride}));
    float scatter=max(0.,air/${shaftSteps}.0-.34)*strength*clamp(.45-range*.17,.35,1.);
    rgb+=rgb*(lit*vec3(${sunlight})-vec3(${shadow}))*strength+scatter*vec3(${haze})/255.;
  }
  gl_FragColor=vec4(rgb,src.a);
}`
