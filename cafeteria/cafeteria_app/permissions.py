from rest_framework.permissions import SAFE_METHODS, BasePermission


def es_encargado(user):
    return user.is_authenticated and (
        user.is_superuser or user.groups.filter(name='encargado').exists()
    )


def es_barista(user):
    return user.is_authenticated and user.groups.filter(name='barista').exists()


def es_encargado_o_barista(user):
    return es_encargado(user) or es_barista(user)


def es_cliente(user):
    return user.is_authenticated and user.groups.filter(name='cliente').exists()


class EncargadoOrReadOnly(BasePermission):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return request.user.is_authenticated
        return es_encargado(request.user)


class PedidoAccessPermission(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False

        if view.action in ('list', 'retrieve'):
            return es_cliente(request.user) or es_encargado_o_barista(request.user)
        if view.action == 'create':
            return es_cliente(request.user)
        if view.action == 'avanzar_estado':
            return es_encargado_o_barista(request.user)
        if view.action == 'cancelar':
            return es_cliente(request.user) or es_encargado_o_barista(request.user)
        return False

    def has_object_permission(self, request, view, obj):
        if es_encargado_o_barista(request.user):
            return True

        return (
            es_cliente(request.user)
            and obj.cliente_id == request.user.pk
            and view.action in ('retrieve', 'cancelar')
        )


class DetallePedidoAccessPermission(BasePermission):
    def has_permission(self, request, view):
        return es_cliente(request.user) or es_encargado_o_barista(request.user)
