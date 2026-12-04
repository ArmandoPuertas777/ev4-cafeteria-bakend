from django.db import transaction
from django.db.models import F
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Category, DetallePedido, Pedido, Product
from .permissions import (
    DetallePedidoAccessPermission,
    EncargadoOrReadOnly,
    PedidoAccessPermission,
    es_encargado_o_barista,
)
from .serializers import (
    CategorySerializer,
    CurrentUserSerializer,
    DetallePedidoSerializer,
    PedidoSerializer,
    ProductSerializer,
)


class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all().order_by('id')
    serializer_class = CategorySerializer
    permission_classes = [EncargadoOrReadOnly]


class ProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.select_related('category').all().order_by('id')
    serializer_class = ProductSerializer
    permission_classes = [EncargadoOrReadOnly]


class CurrentUserView(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = CurrentUserSerializer

    def get(self, request):
        return Response(self.get_serializer(request.user).data)


class PedidoViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = PedidoSerializer
    permission_classes = [PedidoAccessPermission]

    def get_queryset(self):
        queryset = (
            Pedido.objects.select_related('cliente')
            .prefetch_related('detalles__producto')
            .order_by('-creado_en')
        )
        if es_encargado_o_barista(self.request.user):
            return queryset
        return queryset.filter(cliente=self.request.user)

    def perform_create(self, serializer):
        serializer.save(cliente=self.request.user)

    @action(detail=True, methods=['post'], url_path='avanzar-estado')
    def avanzar_estado(self, request, pk=None):
        pedido_actual = self.get_object()
        siguiente_estado = {
            Pedido.Estado.PENDIENTE: Pedido.Estado.EN_PREPARACION,
            Pedido.Estado.EN_PREPARACION: Pedido.Estado.LISTO,
            Pedido.Estado.LISTO: Pedido.Estado.ENTREGADO,
        }

        with transaction.atomic():
            pedido = Pedido.objects.select_for_update().get(pk=pedido_actual.pk)
            nuevo_estado = siguiente_estado.get(pedido.estado)
            if nuevo_estado is None:
                return Response(
                    {'detail': 'El pedido no tiene un estado siguiente válido.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            pedido.estado = nuevo_estado
            pedido.save(update_fields=['estado'])

        return Response(self.get_serializer(pedido).data)

    @action(detail=True, methods=['post'])
    def cancelar(self, request, pk=None):
        pedido_actual = self.get_object()

        with transaction.atomic():
            pedido = Pedido.objects.select_for_update().get(pk=pedido_actual.pk)
            if pedido.estado != Pedido.Estado.PENDIENTE:
                return Response(
                    {'detail': 'Solo se pueden cancelar pedidos pendientes.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            for detalle in pedido.detalles.all():
                Product.objects.filter(pk=detalle.producto_id).update(
                    stock=F('stock') + detalle.cantidad
                )

            pedido.estado = Pedido.Estado.CANCELADO
            pedido.save(update_fields=['estado'])

        return Response(self.get_serializer(pedido).data)


class DetallePedidoViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = DetallePedidoSerializer
    permission_classes = [DetallePedidoAccessPermission]

    def get_queryset(self):
        queryset = DetallePedido.objects.select_related(
            'pedido',
            'producto',
        ).order_by('id')
        if es_encargado_o_barista(self.request.user):
            return queryset
        return queryset.filter(pedido__cliente=self.request.user)
