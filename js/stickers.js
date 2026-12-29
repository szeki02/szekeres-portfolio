// Numbers on the hero cube: every piece carries, once, the number of the project it opens in the
// menu (assets/stickers/no-XX.webp), and turns it to the viewer there. Pieces are numbered by
// assembly order, 7 on top.
// [piece, picture, face, x, y, z, longest side, tilt]: the centre from the middle of the piece, in
// shares of the cube's size; tilt in radians. Places are fitted to the solid part of each face.
export const STICKERS = [
  // About me
  [7, 'no-00', 'x+', 0.2083, -0.1198, 0.0651, 0.1692, 0],
  // Design Studio V
  [6, 'no-01', 'z+', 0.0781, 0.1068, 0.2083, 0.1692, 0],
  // Design Studio IV
  [5, 'no-02', 'x-', -0.25, 0.0651, 0.0781, 0.1692, 0],
  // Cameroon École
  [4, 'no-03', 'z-', -0.0313, 0.0104, -0.2083, 0.1692, 0],
  // Garden Building
  [3, 'no-04', 'z-', -0.1068, -0.0781, -0.2083, 0.1692, 0],
  // Helsinki ADM
  [2, 'no-05', 'x-', -0.2083, -0.0781, 0.1068, 0.1692, 0],
  // GRID 808
  [1, 'no-06', 'z+', -0.013, 0.1042, 0.1667, 0.1692, 0],
  // TORXA
  [0, 'no-07', 'x+', 0.2083, 0.0651, 0.1068, 0.1692, 0],
];
