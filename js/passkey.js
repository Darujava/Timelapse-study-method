// パスキーでダッシュボード（daru.click）にログインする
//
// ・パスキーは daru.click で登録したもの。daru.click のサブドメインなので、ここでも使える
// ・確かめるのはダッシュボード側で、通ればこの端末用のトークンを受け取る（端末ごとに最初の1回だけ）
// ・Safari はボタンを押した直後でないとパスキーの画面を出さないことがあるので、
//   確認用の文字列（options）はダイアログを開いたときに先に受け取っておく
const FRESH_MS = 4 * 60_000; // 確認用の文字列の期限（5分）より少し短くする

const toBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const toText = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const isSupported = () => typeof PublicKeyCredential === 'function' && Boolean(navigator.credentials?.get);

function deviceName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  // iPad の Safari は Mac と名乗るので、タッチできるかで見分ける
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  return '';
}

const MESSAGES = {
  no_passkey: 'パスキーがまだ登録されていません。ダッシュボードの設定の「PASSKEY」で登録してください。',
  unknown_passkey: 'このパスキーは、ダッシュボードから削除されています。登録し直してください。',
  not_verified: 'パスキーを確かめられませんでした。もう一度試してください。',
};

async function post(url, path, body, headers = {}) {
  let res;
  try {
    res = await fetch(`${url}/api/study/passkey/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('ダッシュボードにつながりませんでした。');
  }
  const data = await res.json().catch(() => null);
  if (res.ok && data) return data;
  throw new Error(MESSAGES[data?.error] ?? `ダッシュボードから予期しない返事がありました（${res.status}）。`);
}

let prepared = null; // { url, at, promise }

export function prepare(url) {
  if (!isSupported()) return;
  const promise = post(url, 'options', {});
  promise.catch(() => {}); // 失敗は、ボタンを押したときに伝える
  prepared = { url, at: Date.now(), promise };
}

// ログインして、この端末用のトークンを返す。本人がやめたときは null
export async function login(url) {
  if (prepared?.url !== url || Date.now() - prepared.at > FRESH_MS) prepare(url);
  const { promise } = prepared;
  prepared = null; // 確認用の文字列は1回しか使えない
  const options = await promise;
  let credential;
  try {
    credential = await navigator.credentials.get({
      publicKey: {
        challenge: toBytes(options.challenge),
        rpId: options.rpId,
        timeout: options.timeout,
        userVerification: options.userVerification,
      },
    });
  } catch (error) {
    if (error.name === 'NotAllowedError' || error.name === 'AbortError') return null;
    throw new Error('この端末では、パスキーを使えませんでした。');
  }
  const { response } = credential;
  const { token } = await post(url, 'verify', {
    label: deviceName(),
    response: {
      id: credential.id,
      rawId: toText(credential.rawId),
      type: credential.type,
      clientExtensionResults: {},
      response: {
        clientDataJSON: toText(response.clientDataJSON),
        authenticatorData: toText(response.authenticatorData),
        signature: toText(response.signature),
        ...(response.userHandle ? { userHandle: toText(response.userHandle) } : {}),
      },
    },
  });
  return token;
}

// ダッシュボード側でも、この端末のトークンを使えなくする
export const logout = (url, token) => post(url, 'logout', {}, { Authorization: `Bearer ${token}` });
