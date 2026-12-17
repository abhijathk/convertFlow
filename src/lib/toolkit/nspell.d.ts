declare module 'nspell' {
  const nspell: (dictionary: { aff: Uint8Array | string; dic: Uint8Array | string }) => { correct(word: string): boolean; suggest(word: string): string[]; add(word: string): void };
  export default nspell;
}
