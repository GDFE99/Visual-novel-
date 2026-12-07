export const KEY = "vineta-clave", MODEL = "vineta-modelo";
export const getPref = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
export const setPref = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
