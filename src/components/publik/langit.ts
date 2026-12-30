/** Warna langit malam. Dipakai latar CSS (`.publik-langit`) dan kabut adegan, sehingga keduanya menyatu. */
const MIDDLE = [32, 48, 63];
const LOW = [55, 66, 76];

export const HAZE = MIDDLE.map((value, i) => (LOW[i] + (value - LOW[i]) * 0.65) / 255) as [number, number, number];
