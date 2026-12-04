importScripts('./encoding/encoding.js', './lib/charset.js');

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('index.html') });
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'convertCharset') {
    try {
      sendResponse({ success: true, data: CharsetTools.convert(request.data) });
    } catch (error) {
      sendResponse({ success: false, error: `文字コード変換エラー: ${error.message}` });
    }
  }
});
