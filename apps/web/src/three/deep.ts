import * as THREE from 'three';

/**
 * The dark that gathers where things meet (under a roof, between two stones, at the feet of a spirit) and the short shadow
 * the sun draws right behind small things, both read from the distances of the picture just drawn: the scene is never drawn twice.
 *
 * The picture goes first into a target of our own, because the depth of the canvas cannot be read. In the middle of the drawing,
 * after everything solid and before everything see-through, `shade` copies the depth, works on half the points and darkens
 * the picture. So auras, effects, water and signs are never touched by it.
 */
const FULL = /* glsl */ `varying vec2 at; void main() { at = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const SPACE = /* glsl */ `
  uniform highp sampler2D depth; uniform vec4 lens; uniform vec2 near;   // lens: half width and height of the view at one metre, 1/width and 1/height
  float away(vec2 p) { return near.x * near.y / (near.y - (near.y - near.x) * textureLod(depth, p, 0.).r); }
  vec3 place(vec2 p) { float z = away(p); return vec3((p * 2. - 1.) * lens.xy * z, -z); }
`;
const FIND = /* glsl */ `
  precision highp float; varying vec2 at; ${SPACE}
  uniform vec3 sun; uniform float tall, sunny;
  void main() {
    vec3 p = place(at); float z = -p.z;
    if (z > 150.) { gl_FragColor = vec4(1.); return; }
    // The way the surface looks, from the two nearest neighbours: across an edge the other one is taken.
    vec3 r = place(at + vec2(lens.z, 0.)) - p, l = p - place(at - vec2(lens.z, 0.)), u = place(at + vec2(0., lens.w)) - p, d = p - place(at - vec2(0., lens.w));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
    p += n * .002 * z;
    float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), dark = 0.;
    float wide = min(.24, .80 / (z * lens.y * 2.));
    for (int i = 0; i < 12; i++) {
      float k = (float(i) + .35 + .65 * turn) / 12., a = (float(i) * 2.399963 + turn * 6.2831853);
      vec2 q = at + vec2(cos(a) * lens.w / lens.z * tall, sin(a)) * wide * k * k;
      vec3 v = place(q) - p; float far = dot(v, v);
      dark += max(0., dot(v, n) - .012 - .0012 * z) / (far + .012) * sqrt(far + .0001) * (1. - smoothstep(.40, 1.3, far));
    }
    float open = max(0., 1. - dark * .27);
    // Towards the sun, a hand's breadth: grass, buttons, the edge of a step.
    float lit = 1.;
    if (sunny > .01 && z < 40. && dot(n, sun) > .05) {
      float reach = .10 + .012 * z, bias = .006 + .0011 * z;
      for (int i = 0; i < 8; i++) {
        vec3 s = p + n * bias + sun * reach * (float(i) + turn) / 8.;
        vec2 q = s.xy / (-s.z * lens.xy) * .5 + .5;
        float over = -s.z - away(q);
        if (over > bias && over < .16 + .02 * z) { lit = float(i) / 14.; break; }
      }
      lit = mix(1., lit, sunny * (1. - smoothstep(24., 40., z)));
    }
    float code = min(z / 160., .9999) * 255.;
    gl_FragColor = vec4(open, lit, floor(code) / 255., fract(code));
  }
`;
/** The grain of the search is washed away, but never across an edge. */
const WASH = /* glsl */ `
  precision highp float; varying vec2 at; uniform sampler2D found; uniform vec2 along;
  float back(vec4 c) { return (c.z * 255. + c.w) / 255. * 160.; }
  void main() {
    vec4 c = texture2D(found, at); float z = back(c), all = 1.; vec2 sum = c.xy;
    for (int i = -3; i <= 3; i++) {
      if (i == 0) continue;
      vec4 s = texture2D(found, at + along * float(i));
      float w = max(0., 1. - abs(back(s) - z) / (.03 + .012 * z)); sum += s.xy * w; all += w;
    }
    gl_FragColor = vec4(sum / all, c.zw);
  }
`;
const LAY = /* glsl */ `
  precision highp float; varying vec2 at; ${SPACE} uniform sampler2D found; uniform vec2 grain; uniform vec3 shade; uniform float power;
  float back(vec4 c) { return (c.z * 255. + c.w) / 255. * 160.; }
  void main() {
    float z = away(at); if (z > 150.) discard;
    vec2 sum = vec2(0.); float all = .0001;
    for (int i = 0; i < 4; i++) {
      vec4 s = texture2D(found, at + (vec2(i % 2, i / 2) - .5) * grain);
      float w = max(.002, 1. - abs(back(s) - z) / (.05 + .02 * z)); sum += s.xy * w; all += w;
    }
    vec2 seen = sum / all;
    float fade = 1. - smoothstep(55., 140., z);
    vec3 k = mix(shade, vec3(1.), pow(seen.x, 1.6)) * mix(.55, 1., seen.y);
    // The picture is already in the tones of the screen.
    gl_FragColor = vec4(pow(mix(vec3(1.), k, fade * power), vec3(1. / 2.2)), 1.);
  }
`;
/** To the screen: a little sharper, with a grain too fine to be seen that keeps the sky free of stripes. */
const SHOW = /* glsl */ `
  precision highp float; varying vec2 at; uniform sampler2D picture; uniform vec2 dot_;
  void main() {
    vec4 all = texture2D(picture, at); vec3 c = all.rgb;
    vec3 n = texture2D(picture, at + vec2(0., dot_.y)).rgb, s = texture2D(picture, at - vec2(0., dot_.y)).rgb, e = texture2D(picture, at + vec2(dot_.x, 0.)).rgb, w = texture2D(picture, at - vec2(dot_.x, 0.)).rgb;
    vec3 low = min(c, min(min(n, s), min(e, w))), high = max(c, max(max(n, s), max(e, w)));
    vec3 room = sqrt(clamp(min(low, 1. - high) / max(high, .001), 0., 1.));
    vec3 k = -room * .10;
    c = clamp((c + (n + s + e + w) * k) / (1. + 4. * k), low, high);
    float chance = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    gl_FragColor = vec4(c + (chance - .5) / 255., all.a);
  }
`;

type Uniforms = Record<string, THREE.IUniform>;
const pass = (fragmentShader: string, uniforms: Uniforms) =>
  new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });

export class Deep {
  private sheet = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  private eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private page = new THREE.Mesh(this.sheet);
  private room = new THREE.Scene().add(this.page);
  private size = new THREE.Vector2();
  private picture = new THREE.WebGLRenderTarget(4, 4, { samples: 4, resolveDepthBuffer: false, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType), colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' });
  private one = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
  private two = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
  private space = { depth: { value: this.picture.depthTexture }, lens: { value: new THREE.Vector4() }, near: { value: new THREE.Vector2() } };
  private find = pass(FIND, { ...this.space, sun: { value: new THREE.Vector3(0, 1, 0) }, tall: { value: 1 }, sunny: { value: 0 } });
  private wash = pass(WASH, { found: { value: null }, along: { value: new THREE.Vector2() } });
  private lay = pass(LAY, { ...this.space, found: { value: this.one.texture }, grain: { value: new THREE.Vector2() }, shade: { value: new THREE.Color(.16, .13, .24) }, power: { value: 1 } });
  private show = pass(SHOW, { picture: { value: this.picture.texture }, dot_: { value: new THREE.Vector2() } });
  /** Lies in the scene and is drawn first among what is see-through. */
  readonly shade = new THREE.Mesh(this.sheet, this.lay);

  constructor() {
    // Materials then write the same tones they write on the canvas, and no programs are made twice.
    (this.picture as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
    Object.assign(this.lay, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    Object.assign(this.shade, { frustumCulled: false, renderOrder: -1e6, visible: false, raycast: () => {} });
    this.page.frustumCulled = false;
    this.shade.onBeforeRender = (gl, _scene, camera) => this.look(gl, camera as THREE.PerspectiveCamera);
  }

  /** `sun`: where it is in the world; `sunny`: how sharp its shadows are, 0 to 1. */
  light(sun: THREE.Vector3, sunny: number) {
    this.sun.copy(sun).normalize();
    this.find.uniforms.sunny!.value = sunny;
  }
  private sun = new THREE.Vector3(0, 1, 0);
  set power(value: number) { this.lay.uniforms.power!.value = value; }

  draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera || gl.getRenderTarget()) return gl.render(scene, camera);
    gl.getDrawingBufferSize(this.size);
    const { x, y } = this.size, w = Math.max(1, x >> 1), h = Math.max(1, y >> 1);
    this.picture.setSize(x, y);
    this.one.setSize(w, h);
    this.two.setSize(w, h);
    this.lay.uniforms.grain!.value.set(1 / w, 1 / h);
    this.show.uniforms.dot_!.value.set(1 / x, 1 / y);
    this.shade.visible = true;
    // Every step is one picture: what it weighs is counted all together (`island-weight.mjs` reads it).
    const { autoReset } = gl.info;
    gl.info.autoReset = false;
    gl.info.reset();
    gl.setRenderTarget(this.picture);
    gl.render(scene, camera);
    this.shade.visible = false;
    this.paint(gl, this.show, null);
    gl.info.autoReset = autoReset;
  }

  private paint(gl: THREE.WebGLRenderer, material: THREE.ShaderMaterial, into: THREE.WebGLRenderTarget | null) {
    this.page.material = material;
    gl.setRenderTarget(into);
    gl.render(this.room, this.eye);
  }

  private look(gl: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    const target = gl.getRenderTarget();
    if (target !== this.picture) return;
    // three.js copies the depth only when the drawing is over, and it is needed now.
    const made = (gl.properties as { get(o: object): Record<string, WebGLFramebuffer> }).get(this.picture), ctx = gl.getContext() as WebGL2RenderingContext;
    const { x, y } = this.size, state = gl.state as unknown as { bindFramebuffer(target: number, buffer: WebGLFramebuffer | null): void };
    state.bindFramebuffer(ctx.READ_FRAMEBUFFER, made.__webglMultisampledFramebuffer!);
    state.bindFramebuffer(ctx.DRAW_FRAMEBUFFER, made.__webglFramebuffer!);
    ctx.blitFramebuffer(0, 0, x, y, 0, 0, x, y, ctx.DEPTH_BUFFER_BIT, ctx.NEAREST);
    state.bindFramebuffer(ctx.READ_FRAMEBUFFER, null);
    const w = this.one.width, h = this.one.height, half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
    this.space.lens.value.set(half * camera.aspect, half, 1 / w, 1 / h);
    this.space.near.value.set(camera.near, camera.far);
    this.find.uniforms.tall!.value = 1;
    this.find.uniforms.sun!.value.copy(this.sun).transformDirection(camera.matrixWorldInverse);
    const clear = gl.autoClear;
    gl.autoClear = false;
    this.paint(gl, this.find, this.one);
    const { found, along } = this.wash.uniforms;
    found!.value = this.one.texture;
    along!.value.set(1 / w, 0);
    this.paint(gl, this.wash, this.two);
    found!.value = this.two.texture;
    along!.value.set(0, 1 / h);
    this.paint(gl, this.wash, this.one);
    gl.autoClear = clear;
    gl.setRenderTarget(target);
  }

  dispose() {
    for (const thing of [this.picture, this.picture.depthTexture!, this.one, this.two, this.find, this.wash, this.lay, this.show, this.sheet]) thing.dispose();
  }
}

const running = new WeakMap<THREE.WebGLRenderer, Deep>();
export const deepOf = (gl: THREE.WebGLRenderer, deep: Deep | null) => void (deep ? running.set(gl, deep) : running.delete(gl));
/** One picture on the canvas, drawn as this scene is drawn now: for photos. */
export function drawNow(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const deep = running.get(gl);
  if (deep) deep.draw(gl, scene, camera);
  else gl.render(scene, camera);
}
