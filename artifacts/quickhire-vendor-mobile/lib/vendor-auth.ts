let activeVendorToken: string | null = null;

export function getActiveVendorToken() {
  return activeVendorToken;
}

export function setActiveVendorToken(token: string | null) {
  activeVendorToken = token;
}
