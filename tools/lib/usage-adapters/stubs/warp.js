'use strict';

/** Warp usage adapter stub (ENH-0007 / US-0279): not verified, not implemented. */
module.exports = {
  name: 'warp',
  verified: false,
  stub: true,
  detect: () => false,
  read() {
    throw new Error(
      'NotImplemented: the warp usage adapter is a stub; record usage manually with `npm run cost:record`',
    );
  },
};
