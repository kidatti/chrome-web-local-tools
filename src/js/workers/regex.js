importScripts('../lib/regex.js');

self.onmessage = event => {
  try {
    self.postMessage({ success: true, data: RegexTools.run(event.data) });
  } catch (error) {
    self.postMessage({ success: false, error: error.message });
  }
};
