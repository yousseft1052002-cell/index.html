/* Where the sun is, and what the sky looks like in any country right now. */
const Sky = (() => {
  const D = Math.PI / 180;
  function sun(ms) {
    const d = ms / 864e5 + 2440587.5 - 2451545, g = (357.529 + .98560028 * d) * D, q = 280.459 + .98564736 * d, l = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * D, e = 23.439 * D;
    return { dec: Math.asin(Math.sin(e) * Math.sin(l)), ra: Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / D, gmst: (280.46061837 + 360.98564736629 * d) % 360 };
  }
  function alt(lat, lon, s) { const H = (s.gmst + lon - s.ra) * D, p = lat * D; return Math.asin(Math.sin(p) * Math.sin(s.dec) + Math.cos(p) * Math.cos(s.dec) * Math.cos(H)) / D; }
  function phase(lat, lon, ms = Date.now()) { const a = alt(lat, lon, sun(ms)), b = alt(lat, lon, sun(ms + 6e5)); return a > 9 ? 'day' : a < -7 ? 'night' : b > a ? 'dawn' : 'dusk'; }
  const rising = (lat, lon, ms = Date.now()) => alt(lat, lon, sun(ms + 6e5)) > alt(lat, lon, sun(ms));
  const height = (lat, lon) => alt(lat, lon, sun(Date.now()));
  return { sun, alt, phase, height, rising };
})();
