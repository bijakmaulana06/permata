import * as THREE from "three";

/**
 * Tekstur permukaan yang digambar sekali oleh GPU saat adegan dibuka, tanpa mengunduh gambar.
 * Merah dan hijau = normal, biru = tinggi, alfa = kekasaran. Semua tepinya bersambung.
 */
export interface Surfaces {
  sand: THREE.Texture;
  rock: THREE.Texture;
  /** Serat halus untuk rangka logam dan panel atap. */
  slate: THREE.Texture;
  cloud: THREE.Texture;
  dispose: () => void;
}

const HEIGHTS: Record<Exclude<keyof Surfaces, "dispose">, { height: string; rough: readonly [number, number]; relief: number }> = {
  // Riak pasir searah angin, retak halus, lalu butiran.
  sand: {
    height: `float warp = fbm(p, 4.0) * 0.55 + fbm(p + 0.31, 8.0) * 0.16;
      float wave = 0.5 + 0.5 * sin(TAU * (p.y * 9.0 + p.x * 2.0 + warp * 2.2));
      return pow(wave, 1.6) * 0.42 * smoothstep(0.3, 0.62, fbm(p + 0.7, 3.0)) + fbm(p, 24.0) * 0.4 + noise(p, 190.0) * 0.16;`,
    rough: [1, -0.2],
    relief: 0.022,
  },
  // Bidang patah dari sel Voronoi, dengan urat di antaranya.
  rock: {
    height: `vec2 cell = voronoi(p + 0.05 * vec2(fbm(p, 6.0), fbm(p + 0.4, 6.0)), 7.0);
      return cell.x * 0.45 + smoothstep(0.0, 0.09, cell.y) * 0.22 + (1.0 - abs(fbm(p, 10.0) * 2.0 - 1.0)) * 0.3 + noise(p, 120.0) * 0.07;`,
    rough: [0.62, 0.38],
    relief: 0.05,
  },
  slate: {
    height: "return noise2(p, vec2(6.0, 150.0)) * 0.5 + noise2(p + 0.2, vec2(14.0, 60.0)) * 0.3 + fbm(p, 12.0) * 0.35;",
    rough: [0.55, 0.45],
    relief: 0.012,
  },
  cloud: { height: "return fbm(p + 0.12 * vec2(fbm(p, 4.0), fbm(p + 0.5, 4.0)), 5.0);", rough: [1, 0], relief: 0.05 },
};

const shader = (kind: keyof typeof HEIGHTS) => `
  precision highp float;
  varying vec2 vUv;
  const float TAU = 6.2831853;
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise2(vec2 p, vec2 period) {
    vec2 x = p * period, i = floor(x), f = fract(x);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec2 a = mod(i, period), b = mod(i + 1.0, period);
    return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y);
  }
  float noise(vec2 p, float period) { return noise2(p, vec2(period)); }
  float fbm(vec2 p, float period) {
    float sum = 0.0, size = 0.5;
    for (int i = 0; i < 5; i++) { sum += noise(p + float(i) * 0.137, period) * size; period *= 2.0; size *= 0.5; }
    return sum / 0.96875;
  }
  vec2 voronoi(vec2 p, float period) {
    vec2 x = p * period, i = floor(x), f = fract(x);
    float near = 9.0, second = 9.0, id = 0.0;
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
      vec2 g = vec2(float(a), float(b)), c = mod(i + g, period);
      float d = length(g + vec2(hash(c), hash(c + 17.0)) - f);
      if (d < near) { second = near; near = d; id = hash(c + 5.0); } else second = min(second, d);
    }
    return vec2(id, second - near);
  }
  float heightOf(vec2 p) { ${HEIGHTS[kind].height} }
  void main() { gl_FragColor = vec4(heightOf(vUv), 0.0, 0.0, 1.0); }`;

/** Satu program untuk semua permukaan: kemiringan dihitung dari peta tinggi yang sudah jadi. */
const RELIEF_SHADER = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uHeight; uniform float uStep, uRelief; uniform vec2 uRough;
  void main() {
    float h = texture2D(uHeight, vUv).r;
    vec2 slope = vec2(h - texture2D(uHeight, vUv + vec2(uStep, 0.0)).r, h - texture2D(uHeight, vUv + vec2(0.0, uStep)).r) * uRelief / uStep;
    gl_FragColor = vec4(normalize(vec3(slope, 1.0)).xy * 0.5 + 0.5, h, uRough.x + uRough.y * h);
  }`;

const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
type Kind = keyof typeof HEIGHTS;

/** Programnya disusun di latar belakang, jadi halaman tetap dapat digulir selama menunggu. */
export async function bakeSurfaces(gl: THREE.WebGLRenderer, size: number): Promise<Surfaces> {
  const kinds = Object.keys(HEIGHTS) as Kind[];
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const plane = new THREE.PlaneGeometry(2, 2);
  const paint = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
    new THREE.ShaderMaterial({ blending: THREE.NoBlending, depthTest: false, uniforms, vertexShader: VERTEX, fragmentShader });
  const heights = kinds.map((kind) => paint(shader(kind), {}));
  const relief = paint(RELIEF_SHADER, { uHeight: { value: null }, uStep: { value: 1 / size }, uRelief: { value: 0 }, uRough: { value: new THREE.Vector2() } });

  const all = new THREE.Scene();
  const quads = [...heights, relief].map((material) => {
    const quad = new THREE.Mesh(plane, material);
    quad.frustumCulled = false;
    all.add(quad);
    return quad;
  });
  const settings = { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping };
  const height = new THREE.WebGLRenderTarget(size, size, { ...settings, type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const before = gl.getRenderTarget();
  gl.setRenderTarget(height);
  const compiled = gl.compileAsync(all, camera);
  gl.setRenderTarget(before);
  await compiled;

  const draw = (index: number, target: THREE.WebGLRenderTarget) => {
    quads.forEach((quad, i) => (quad.visible = i === index));
    gl.setRenderTarget(target);
    gl.render(all, camera);
  };
  const targets = kinds.map((kind, i) => {
    const target = new THREE.WebGLRenderTarget(size, size, {
      ...settings,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      anisotropy: Math.min(4, gl.capabilities.getMaxAnisotropy()),
    });
    draw(i, height);
    relief.uniforms.uHeight.value = height.texture;
    relief.uniforms.uRelief.value = HEIGHTS[kind].relief;
    relief.uniforms.uRough.value.fromArray(HEIGHTS[kind].rough);
    draw(kinds.length, target);
    return target;
  });
  gl.setRenderTarget(before);
  height.dispose();
  plane.dispose();
  [...heights, relief].forEach((material) => material.dispose());
  const [sand, rock, slate, cloud] = targets.map((target) => target.texture);
  return { sand, rock, slate, cloud, dispose: () => targets.forEach((target) => target.dispose()) };
}
