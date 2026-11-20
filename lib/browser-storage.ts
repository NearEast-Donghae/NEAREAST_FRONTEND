type StorageKind = "local" | "session";

/**
 * 사이트 데이터 저장을 막아 둔 브라우저에서는 저장소에 접근만 해도 예외가 난다.
 * 그때는 아무것도 저장돼 있지 않은 것처럼 동작한다.
 */
function storageOf(kind: StorageKind): Storage | null {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readStored(kind: StorageKind, key: string): string | null {
  try {
    return storageOf(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeStored(kind: StorageKind, key: string, value: string): void {
  try {
    storageOf(kind)?.setItem(key, value);
  } catch {
    // 저장 공간이 없거나 막혀 있다. 이번 화면에서는 그대로 쓰고, 다음에 이어 보는 것만 포기한다.
  }
}

export function removeStored(kind: StorageKind, key: string): void {
  try {
    storageOf(kind)?.removeItem(key);
  } catch {
    // 지울 것이 없는 것과 같다.
  }
}
