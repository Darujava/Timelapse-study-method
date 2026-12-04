// 書き出した動画を保存する。
// Chrome・Edge・Dia など（File System Access API 対応）：保存先とファイル名を選べる。
//   id を付けているので、前回選んだフォルダから始まる。
// Safari・Firefox：通常のダウンロードになる。

const PICKER_ID = 'timelapse-video';

export function canPickSaveLocation() {
  return typeof window.showSaveFilePicker === 'function';
}

// 戻り値：{ saved: true, name } / { saved: false }（キャンセル）
export async function saveVideo(blob, suggestedName) {
  if (canPickSaveLocation()) {
    let handle;
    try {
      handle = await window.showSaveFilePicker({
        id: PICKER_ID,
        suggestedName,
        types: [{ description: 'MP4 動画', accept: { 'video/mp4': ['.mp4'] } }],
      });
    } catch (error) {
      if (error.name === 'AbortError') return { saved: false };
      throw error;
    }
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return { saved: true, name: handle.name };
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = suggestedName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { saved: true, name: suggestedName, downloaded: true };
}
