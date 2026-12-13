export type IosInstallCheckInput = {
  userAgent: string;
  maxTouchPoints: number;
  isStandalone: boolean;
  isDismissed: boolean;
};

export function isIosDevice(
  userAgent: string,
  maxTouchPoints: number
): boolean {
  if (/iPhone|iPad|iPod/i.test(userAgent)) {
    return true;
  }
  // iPadOS reports desktop Macintosh UA with touch support.
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) {
    return true;
  }
  return false;
}

export function isSafariBrowser(userAgent: string): boolean {
  if (!/Safari/i.test(userAgent)) {
    return false;
  }
  // Exclude third-party iOS browsers that cannot add directly to Home Screen via Share -> A2HS.
  if (/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(userAgent)) {
    return false;
  }
  return true;
}

export function shouldShowIosInstallHint(input: IosInstallCheckInput): boolean {
  if (input.isStandalone || input.isDismissed) {
    return false;
  }
  return (
    isIosDevice(input.userAgent, input.maxTouchPoints) &&
    isSafariBrowser(input.userAgent)
  );
}
