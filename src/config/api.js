const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim()

if (!configuredBaseUrl) {
  throw new Error('VITE_API_BASE_URL is required.')
}

let parsedBaseUrl
try {
  parsedBaseUrl = configuredBaseUrl === '/api/'
    ? new URL(configuredBaseUrl, window.location.origin)
    : new URL(configuredBaseUrl)
} catch {
  throw new Error('VITE_API_BASE_URL must be an absolute HTTP(S) URL or /api/.')
}

if (!['http:', 'https:'].includes(parsedBaseUrl.protocol)) {
  throw new Error('VITE_API_BASE_URL must use http or https.')
}

export const API_BASE_URL = `${parsedBaseUrl.toString().replace(/\/+$/, '')}/`
