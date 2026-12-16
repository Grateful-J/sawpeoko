// @ts-check
// How the appliance messages write a length: the document's own way ("23 15/16 in", "940 mm"), once main.js has said what that is
// (`speakLengths`). They are written deep in the pure rules, which know nothing of the document; until told, decimal inches.
const IN = 0.0254;

/** @type {(m: number) => string} */
let say = (m) => `${Math.round((m / IN) * 16) / 16} in`;
/** @type {() => boolean} */
let metric = () => false;

/** @param {(m: number) => string} fmt a length with its unit, as the document shows it @param {() => boolean} isMetric asked each time: the units can be changed */
export function speakLengths(fmt, isMetric) {
  say = fmt;
  metric = isMetric;
}

/** A length as the document shows it. @param {number} m */
export const fmtIn = (m) => say(m);

/** A planning size, finer than the document shows: to a thousandth of an inch, or a tenth of a millimetre. @param {number} m */
export const sizeIn = (m) => (metric() ? `${Math.round(m * 1e4) / 10} mm` : `${Math.round((m / IN) * 1000) / 1000} in`);
