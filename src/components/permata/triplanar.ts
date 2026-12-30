/** Membaca tekstur dari tiga arah, sehingga permukaan tanpa UV pun tidak melar. */
export const TRIPLANAR = `
  vec4 triplanar(sampler2D image, vec3 p, vec3 n, out vec3 bump) {
    vec3 w = pow(abs(n), vec3(4.0));
    w /= w.x + w.y + w.z;
    vec4 x = texture2D(image, p.zy), y = texture2D(image, p.xz), z = texture2D(image, p.xy);
    bump = vec3(0.0, x.g - 0.5, x.r - 0.5) * w.x + vec3(y.r - 0.5, 0.0, y.g - 0.5) * w.y + vec3(z.r - 0.5, z.g - 0.5, 0.0) * w.z;
    return x * w.x + y * w.y + z * w.z;
  }`;
