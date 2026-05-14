import { useMultiFileAuthState } from '@whiskeysockets/baileys';

export async function loadAuth(authDir: string) {
  return useMultiFileAuthState(authDir);
}
