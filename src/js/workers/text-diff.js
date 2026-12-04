importScripts('../lib/text-diff.js');

self.onmessage = event => {
  try {
    const { left, right } = event.data;
    const result = TextDiff.diffLines(left, right);
    self.postMessage({ success: true, data: { ...result, text: TextDiff.toText(result.lines) } });
  } catch (error) {
    self.postMessage({ success: false, error: error.message });
  }
};
