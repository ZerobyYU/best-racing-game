// A deterministic dice roller (xorshift32). Feed it a seed and it hands back the
// same stream of numbers every time, which is how a screenshot scene can be
// replayed exactly and how every race gets a fresh shuffle of rival behaviour.

export function makeDice(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function roll() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}
