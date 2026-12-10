'use strict';
// =================== Post-traitement (qualité Élevée, en course) ===================
// La scène est rendue dans une image HDR (antialiasée 4×), puis :
//  1. les zones très lumineuses (soleil, néons, lave, phares) sont extraites et floutées → halo (bloom) ;
//  2. une passe finale applique le tone mapping ACES, l'étalonnage du monde (teinte, saturation, contraste),
//     le halo et un léger vignetage, puis convertit en sRGB pour l'écran.
// Tout est fait à la main (three r149 n'a plus les exemples en scripts classiques).

const POST = { on: HQ, w: 0, h: 0, rt: null, b0: null, b1: null, b2: null, quad: null, cam: null, mats: null,
  grade: { tint: new THREE.Color(1, 1, 1), sat: 1.12, con: 1.05, bloom: 0.55, thr: 0.82 } };
// Étalonnage par monde (appliqué au début de chaque course)
const GRADES = {
  sky: { tint: [1.0, 1.0, 1.03], sat: 1.15, con: 1.04, bloom: 0.5 },
  lava: { tint: [1.02, 0.98, 0.96], sat: 1.02, con: 1.04, bloom: 0.5, thr: 0.95 },
  desert: { tint: [1.05, 1.0, 0.93], sat: 1.12, con: 1.06, bloom: 0.5 },
  beach: { tint: [1.0, 1.02, 1.03], sat: 1.18, con: 1.04, bloom: 0.5 },
  snow: { tint: [0.96, 1.0, 1.06], sat: 1.05, con: 1.03, bloom: 0.6 },
  grass: { tint: [1.02, 1.03, 0.98], sat: 1.2, con: 1.05, bloom: 0.45 },
  night: { tint: [1.0, 0.96, 1.06], sat: 1.18, con: 1.03, bloom: 0.95, thr: 0.65 }
};
function postGrade(theme, look) {
  const g = GRADES[theme] || {}, G = POST.grade;
  G.tint.setRGB(...(g.tint || [1, 1, 1])); G.sat = g.sat || 1.12; G.con = g.con || 1.05; G.bloom = g.bloom || 0.55; G.thr = g.thr || 0.82;
  if (look === 'dusk') { G.tint.setRGB(1.08, 0.96, 0.95); G.bloom = 0.8; G.thr = 0.7; }
  if (look === 'rain') { G.sat = 1.1; G.bloom = 1.25; }
}

const _vsQuad = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
function postInit() {
  POST.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  POST.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  POST.quad.frustumCulled = false;
  POST.mats = {
    bright: new THREE.ShaderMaterial({ uniforms: { t: { value: null }, thr: { value: 0.8 } }, vertexShader: _vsQuad, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D t; uniform float thr; varying vec2 vUv;
        void main(){ vec3 c = texture2D(t, vUv).rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); c = clamp(c, 0.0, 24.0); float l = max(c.r, max(c.g, c.b)); float k = smoothstep(thr, thr + 0.6, l);
        gl_FragColor = vec4(c * k, 1.0); }` }),
    blur: new THREE.ShaderMaterial({ uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: _vsQuad, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
        void main(){ vec3 s = texture2D(t, vUv).rgb * 0.227;
          s += (texture2D(t, vUv + dir * 1.38).rgb + texture2D(t, vUv - dir * 1.38).rgb) * 0.316;
          s += (texture2D(t, vUv + dir * 3.23).rgb + texture2D(t, vUv - dir * 3.23).rgb) * 0.07;
          gl_FragColor = vec4(s, 1.0); }` }),
    final: new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, b: { value: null }, b2: { value: null }, exp: { value: 1.15 }, tint: { value: POST.grade.tint }, sat: { value: 1.1 }, con: { value: 1.05 }, bloom: { value: 0.5 } },
      vertexShader: _vsQuad, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D t, b, b2; uniform float exp, sat, con, bloom; uniform vec3 tint; varying vec2 vUv;
        vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
        void main(){
          vec3 base = texture2D(t, vUv).rgb, bl = texture2D(b, vUv).rgb * 0.6 + texture2D(b2, vUv).rgb * 0.8;
          // garde-fou : une valeur invalide (NaN / infini, reflet trop fort en demi-précision) ne doit jamais noircir l'image
          if (any(isnan(base)) || any(isinf(base))) base = vec3(0.5); if (any(isnan(bl)) || any(isinf(bl))) bl = vec3(0.0);
          vec3 c = clamp(base, 0.0, 64.0) + clamp(bl, 0.0, 24.0) * bloom;
          c = aces(c * exp * tint * 0.6);
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, sat);
          c = clamp((c - 0.5) * con + 0.5, 0.0, 1.0);
          vec2 d = vUv - 0.5; c *= 1.0 - dot(d, d) * 0.55;
          gl_FragColor = vec4(toSRGB(c), 1.0); }` })
  };
}
function postResize() {
  const v = renderer.getDrawingBufferSize(new THREE.Vector2()), w = v.x | 0, h = v.y | 0;
  if (w === POST.w && h === POST.h && POST.rt) return;
  POST.w = w; POST.h = h;
  for (const k of ['rt', 'b0', 'b1', 'b2', 'b3']) if (POST[k]) POST[k].dispose();
  const isGL2 = renderer.capabilities.isWebGL2;
  POST.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: isGL2 ? 4 : 0 });
  const opt = { type: THREE.HalfFloatType, depthBuffer: false };
  POST.b0 = new THREE.WebGLRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), opt);
  POST.b1 = new THREE.WebGLRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), opt);
  POST.b2 = new THREE.WebGLRenderTarget(Math.max(1, w >> 3), Math.max(1, h >> 3), opt);
  POST.b3 = new THREE.WebGLRenderTarget(Math.max(1, w >> 3), Math.max(1, h >> 3), opt);
}
function pass(mat, target) { POST.quad.material = mat; renderer.setRenderTarget(target); renderer.render(POST.quad, POST.cam); }
function blur2(src, tmp, iters) {
  const m = POST.mats.blur;
  for (let i = 0; i < iters; i++) {
    m.uniforms.t.value = src.texture; m.uniforms.dir.value.set(1 / src.width, 0); pass(m, tmp);
    m.uniforms.t.value = tmp.texture; m.uniforms.dir.value.set(0, 1 / src.height); pass(m, src);
  }
}
// Remplace renderer.render(scene, camera) pendant la course
function renderFrame(sc, cam) {
  if (!POST.on) { renderer.render(sc, cam); return; }
  if (!POST.mats) postInit();
  postResize();
  const G = POST.grade, M = POST.mats;
  renderer.setRenderTarget(POST.rt); renderer.render(sc, cam);
  M.bright.uniforms.t.value = POST.rt.texture; M.bright.uniforms.thr.value = G.thr; pass(M.bright, POST.b0);
  blur2(POST.b0, POST.b1, 2);
  M.blur.uniforms.t.value = POST.b0.texture; M.blur.uniforms.dir.value.set(0, 0); pass(M.blur, POST.b2); // copie réduite
  blur2(POST.b2, POST.b3, 3);
  const F = M.final.uniforms;
  F.t.value = POST.rt.texture; F.b.value = POST.b0.texture; F.b2.value = POST.b2.texture;
  F.exp.value = renderer.toneMappingExposure; F.sat.value = G.sat; F.con.value = G.con; F.bloom.value = G.bloom;
  pass(M.final, null);
}
POST.on = HQ && CFG.post !== false;
