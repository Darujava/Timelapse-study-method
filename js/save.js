// ファイルを保存する。
// Chrome・Edge・Dia など（File System Access API 対応）：保存先とファイル名を選べる。
//   pickerId ごとに、前回選んだフォルダから始まる。
// Safari・Firefox：通常のダウンロードになる。

export function canPickSaveLocation() {
  return typeof window.showSaveFilePicker === 'function';
}

// 戻り値：{ saved: true, name, downloaded? } / { saved: false }（キャンセル）
export async function saveFile(blob, suggestedName, { pickerId, description, accept }) {
  if (canPickSaveLocation()) {
    let handle;
    try {
      handle = await window.showSaveFilePicker({ id: pickerId, suggestedName, types: [{ description, accept }] });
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

export function saveVideo(blob, suggestedName) {
  return saveFile(blob, suggestedName, { pickerId: 'timelapse-video', description: 'MP4 動画', accept: { 'video/mp4': ['.mp4'] } });
}
