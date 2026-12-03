const currencyFormatter = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
})

const utcDateTimeFormatter = new Intl.DateTimeFormat('es-CL', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
})

export function formatPrice(value) {
  return currencyFormatter.format(Number(value))
}

export function formatUtcDateTime(value) {
  return `${utcDateTimeFormatter.format(new Date(value))} UTC`
}

export function getNextPickupUtcValue(now = new Date()) {
  const minimumTime = now.getTime() + 20 * 60 * 1000
  const pickup = new Date(Math.ceil(minimumTime / 60_000) * 60_000)
  const hour = pickup.getUTCHours()
  const minute = pickup.getUTCMinutes()

  if (hour < 8) {
    pickup.setUTCHours(8, 0, 0, 0)
  } else if (hour > 18 || (hour === 18 && minute > 0)) {
    pickup.setUTCDate(pickup.getUTCDate() + 1)
    pickup.setUTCHours(8, 0, 0, 0)
  }

  return pickup.toISOString().slice(0, 16)
}

export function validatePickupUtcValue(value, now = new Date()) {
  if (!value) {
    return 'Selecciona la fecha y hora de retiro.'
  }

  const pickup = new Date(`${value}:00Z`)
  if (Number.isNaN(pickup.getTime())) {
    return 'La fecha y hora de retiro no son válidas.'
  }
  if (pickup.getTime() < now.getTime() + 20 * 60 * 1000) {
    return 'Programa el retiro con al menos 20 minutos de anticipación.'
  }

  const hour = pickup.getUTCHours()
  const minute = pickup.getUTCMinutes()
  if (hour < 8 || hour > 18 || (hour === 18 && minute > 0)) {
    return 'El horario de retiro es de 08:00 a 18:00 UTC.'
  }

  return ''
}
