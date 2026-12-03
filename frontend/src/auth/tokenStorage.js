const ACCESS_TOKEN_KEY = 'fiores.access'
const REFRESH_TOKEN_KEY = 'fiores.refresh'

export function getAccessToken() {
  return window.sessionStorage.getItem(ACCESS_TOKEN_KEY)
}

export function getRefreshToken() {
  return window.sessionStorage.getItem(REFRESH_TOKEN_KEY)
}

export function saveTokens(access, refresh) {
  window.sessionStorage.setItem(ACCESS_TOKEN_KEY, access)
  window.sessionStorage.setItem(REFRESH_TOKEN_KEY, refresh)
}

export function clearTokens() {
  window.sessionStorage.removeItem(ACCESS_TOKEN_KEY)
  window.sessionStorage.removeItem(REFRESH_TOKEN_KEY)
}
