// Snippets (not full documents) get a margin reset so the embed fills the iframe edge-to-edge.
// Full documents (<!doctype / <html) are passed through untouched.
export function buildEmbedSrcDoc(embedCode: string): string {
  return /^\s*(<!doctype|<html)/i.test(embedCode)
    ? embedCode
    : `<style>html,body{margin:0;padding:0}</style>${embedCode}`;
}
