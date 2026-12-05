// JWTデコード/エンコードタブの機能
document.addEventListener('DOMContentLoaded', function() {
  const $ = id => document.getElementById(id);

  // デコード/エンコードの切り替え
  const tabButtons = document.querySelectorAll('[data-jwt-tab]');
  tabButtons.forEach(button => {
    button.addEventListener('click', () => {
      tabButtons.forEach(other => other.classList.toggle('active', other === button));
      $('jwt-decode-tab').classList.toggle('active', button.dataset.jwtTab === 'decode');
      $('jwt-encode-tab').classList.toggle('active', button.dataset.jwtTab === 'encode');
    });
  });

  const jwtInput = $('jwt-input');
  const decodeButton = $('jwt-decode');
  const headerOutput = $('jwt-header-output');
  const payloadOutput = $('jwt-payload-output');
  const signatureOutput = $('jwt-signature-output');
  const infoOutput = $('jwt-info-output');
  const verifyKey = $('jwt-verify-secret');
  const verifyButton = $('jwt-verify');
  const verifyResult = $('jwt-verify-result');
  const encodeButton = $('jwt-encode');
  const encodedOutput = $('jwt-encoded-output');

  function clearDecoded() {
    headerOutput.value = '';
    payloadOutput.value = '';
    signatureOutput.value = '';
    infoOutput.value = '';
  }

  function decode({ quiet = false } = {}) {
    const token = jwtInput.value.trim();
    if (!token) {
      clearDecoded();
      showToolMessage(decodeButton, quiet ? '' : 'JWTトークンを入力してください');
      return;
    }
    try {
      const { header, payload, signature } = JwtTools.decode(token);
      headerOutput.value = JSON.stringify(header, null, 2);
      payloadOutput.value = JSON.stringify(payload, null, 2);
      signatureOutput.value = signature;
      infoOutput.value = JwtTools.describeClaims(header, payload);
      showToolMessage(decodeButton, '');
    } catch (error) {
      clearDecoded();
      showToolMessage(decodeButton, `エラー: ${error.message}`);
    }
  }

  decodeButton.addEventListener('click', () => decode());
  onInputSettled([jwtInput], () => {
    decode({ quiet: true });
    verifyResult.value = '';
  });

  verifyButton.addEventListener('click', async () => {
    const token = jwtInput.value.trim();
    if (!token) {
      verifyResult.value = 'JWTトークンを入力してください';
      return;
    }
    if (!verifyKey.value.trim()) {
      verifyResult.value = 'シークレットキーまたは公開鍵を入力してください';
      return;
    }
    try {
      const { valid, alg } = await JwtTools.verify(token, verifyKey.value);
      verifyResult.value = valid
        ? `✓ 署名は有効です（${alg}）\n\n署名の検証に成功しました。このJWTは改ざんされていません。`
        : `✗ 署名は無効です（${alg}）\n\n- 鍵が間違っている\n- トークンが改ざんされている\nのいずれかの可能性があります。`;
    } catch (error) {
      verifyResult.value = `エラー: ${error.message}`;
    }
  });
  verifyKey.addEventListener('input', () => {
    verifyResult.value = '';
  });

  encodeButton.addEventListener('click', async () => {
    const payloadText = $('jwt-payload-input').value.trim();
    const alg = $('jwt-algorithm').value;
    const keyText = $('jwt-secret-input').value;
    if (!payloadText) {
      encodedOutput.value = '';
      showToolMessage(encodeButton, 'ペイロードを入力してください');
      return;
    }
    try {
      let payload;
      try {
        payload = JSON.parse(payloadText);
      } catch (error) {
        throw new Error(`ペイロードがJSONとして正しくありません: ${error.message}`);
      }
      const header = { alg, typ: $('jwt-typ-input').value.trim() || 'JWT' };
      const kid = $('jwt-kid-input').value.trim();
      if (kid) header.kid = kid;
      if (alg !== 'none' && !keyText.trim()) {
        throw new Error(alg.startsWith('HS') ? 'シークレットキーを入力してください' : '秘密鍵を入力してください');
      }
      encodedOutput.value = await JwtTools.sign(header, payload, keyText);
      showToolMessage(encodeButton, alg === 'none' ? '署名なしのトークンを生成しました' : `${alg}で署名しました`, 'info');
    } catch (error) {
      encodedOutput.value = '';
      showToolMessage(encodeButton, `エラー: ${error.message}`);
    }
  });

  $('copy-jwt-header').addEventListener('click', event => copyToClipboard(headerOutput.value, event.currentTarget));
  $('copy-jwt-payload').addEventListener('click', event => copyToClipboard(payloadOutput.value, event.currentTarget));
  $('copy-jwt-encoded').addEventListener('click', event => copyToClipboard(encodedOutput.value, event.currentTarget));
});
