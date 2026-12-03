import api from './client.js'

export async function fetchAllPages(endpoint) {
  const items = []
  let page = 1

  while (true) {
    const { data } = await api.get(endpoint, {
      params: page === 1 ? undefined : { page },
    })

    if (Array.isArray(data)) {
      return [...items, ...data]
    }

    if (!Array.isArray(data.results)) {
      throw new Error('La API devolvió una lista con un formato no válido.')
    }

    items.push(...data.results)
    if (!data.next) {
      return items
    }

    const nextPage = Number(
      new URL(data.next, window.location.origin).searchParams.get('page'),
    )
    if (!Number.isInteger(nextPage) || nextPage <= page) {
      throw new Error('La API devolvió una página siguiente no válida.')
    }
    page = nextPage
  }
}

function flattenError(value) {
  if (Array.isArray(value)) {
    return value.map(flattenError).filter(Boolean).join(' ')
  }
  if (value && typeof value === 'object') {
    return Object.values(value).map(flattenError).filter(Boolean).join(' ')
  }
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : ''
}

export function getApiError(error) {
  const data = error.response?.data
  if (!data) {
    return {
      fields: {},
      message: 'No se pudo conectar con el servidor. Inténtalo nuevamente.',
    }
  }

  if (typeof data === 'string') {
    return { fields: {}, message: data }
  }

  const fields = {}
  let message = ''
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    for (const [field, value] of Object.entries(data)) {
      const text = flattenError(value)
      if (!text) {
        continue
      }
      if (field === 'detail' || field === 'non_field_errors') {
        message = [message, text].filter(Boolean).join(' ')
      } else {
        fields[field] = text
      }
    }
  } else {
    message = flattenError(data)
  }

  return {
    fields,
    message: message || (
      Object.keys(fields).length
        ? ''
        : 'No fue posible completar la solicitud.'
    ),
  }
}

export function describeApiError(error) {
  const { fields, message } = getApiError(error)
  const fieldMessages = Object.entries(fields).map(([field, text]) => (
    `${field}: ${text}`
  ))
  return [message, ...fieldMessages].filter(Boolean).join(' ')
}
