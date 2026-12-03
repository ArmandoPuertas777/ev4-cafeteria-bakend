export const ROLE = {
  CLIENT: 'cliente',
  MANAGER: 'encargado',
}

export function getRoleHomePath(user) {
  if (user?.roles?.includes(ROLE.MANAGER)) {
    return '/encargado'
  }
  if (user?.roles?.includes(ROLE.CLIENT)) {
    return '/cliente'
  }
  return user ? '/sin-acceso' : '/login'
}
