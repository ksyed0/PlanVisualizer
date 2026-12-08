'use strict';

/** Antigravity usage adapter stub (ENH-0007 / US-0279): not verified, not implemented. */
module.exports = {
  name: 'antigravity',
  verified: false,
  stub: true,
  detect: () => false,
  read() {
    throw new Error(
      'NotImplemented: the antigravity usage adapter is a stub; record usage manually with `npm run cost:record`',
    );
  },
};
