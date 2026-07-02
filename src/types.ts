export interface LoginCheck {
  urlIncludes?: string;
  selector?: string;
}

export interface Config {
  baseURL: string;
  storageState?: string;
  channel?: 'chrome' | 'msedge';
  executablePath?: string;
  loginCheck?: LoginCheck;
}

export interface DetectedBrowser {
  channel: 'chrome' | 'msedge';
  executablePath: string;
  label: string;
}

export interface CapturedOrigin {
  origin: string;
  localStorage: { name: string; value: string }[];
}

export interface CapturedState {
  cookies: unknown[];
  origins: CapturedOrigin[];
}
