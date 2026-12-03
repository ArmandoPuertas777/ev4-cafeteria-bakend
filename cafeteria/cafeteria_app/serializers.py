from datetime import time, timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from rest_framework import serializers

from .models import Category, DetallePedido, Pedido, Product


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ['id', 'name', 'description']


class ProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = [
            'id',
            'code',
            'name',
            'description',
            'price',
            'stock',
            'category',
            'is_available',
        ]


class DetallePedidoSerializer(serializers.ModelSerializer):
    producto = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    precio_unitario = serializers.DecimalField(
        max_digits=7,
        decimal_places=2,
        read_only=True,
    )
    subtotal = serializers.DecimalField(
        max_digits=9,
        decimal_places=2,
        read_only=True,
    )

    class Meta:
        model = DetallePedido
        fields = ['id', 'producto', 'cantidad', 'precio_unitario', 'subtotal']
        read_only_fields = ['id', 'precio_unitario', 'subtotal']


class PedidoSerializer(serializers.ModelSerializer):
    cliente = serializers.PrimaryKeyRelatedField(read_only=True)
    estado = serializers.ChoiceField(
        choices=Pedido.Estado.choices,
        read_only=True,
    )
    detalles = DetallePedidoSerializer(many=True)
    total = serializers.DecimalField(
        max_digits=9,
        decimal_places=2,
        read_only=True,
    )

    class Meta:
        model = Pedido
        fields = [
            'id',
            'cliente',
            'fecha_retiro',
            'estado',
            'creado_en',
            'detalles',
            'total',
        ]
        read_only_fields = ['id', 'cliente', 'estado', 'creado_en', 'total']

    def validate(self, attrs):
        fecha_retiro = attrs['fecha_retiro']
        if fecha_retiro < timezone.now() + timedelta(minutes=20):
            raise serializers.ValidationError(
                {
                    'fecha_retiro':
                        'El retiro debe programarse con 20 minutos de anticipación.'
                }
            )

        hora_retiro = timezone.localtime(fecha_retiro).time()
        if not time(8, 0) <= hora_retiro <= time(18, 0):
            raise serializers.ValidationError(
                {'fecha_retiro': 'El horario de retiro es de 08:00 a 18:00 UTC.'}
            )

        detalles = attrs['detalles']
        if not detalles:
            raise serializers.ValidationError(
                {'detalles': 'El pedido debe incluir al menos un producto.'}
            )

        if sum(detalle['cantidad'] for detalle in detalles) > 10:
            raise serializers.ValidationError(
                {
                    'detalles':
                        'El pedido no puede superar 10 unidades en total.'
                }
            )

        productos = [detalle['producto'].pk for detalle in detalles]
        if len(productos) != len(set(productos)):
            raise serializers.ValidationError(
                {'detalles': 'No se puede repetir un producto en el mismo pedido.'}
            )

        return attrs

    def create(self, validated_data):
        detalles_data = validated_data.pop('detalles')
        producto_ids = [detalle['producto'].pk for detalle in detalles_data]

        with transaction.atomic():
            productos = {
                producto.pk: producto
                for producto in Product.objects.select_for_update()
                .filter(pk__in=producto_ids)
                .order_by('pk')
            }
            if len(productos) != len(producto_ids):
                raise serializers.ValidationError(
                    {'detalles': 'Uno o más productos ya no están disponibles.'}
                )

            for detalle in detalles_data:
                producto = productos[detalle['producto'].pk]
                cantidad = detalle['cantidad']
                if not producto.is_available:
                    raise serializers.ValidationError(
                        {'detalles': f'El producto {producto.code} no está disponible.'}
                    )
                if producto.stock < cantidad:
                    raise serializers.ValidationError(
                        {'detalles': f'Stock insuficiente para el producto {producto.code}.'}
                    )

            pedido = Pedido.objects.create(**validated_data)
            for detalle in detalles_data:
                producto = productos[detalle['producto'].pk]
                cantidad = detalle['cantidad']
                actualizado = Product.objects.filter(
                    pk=producto.pk,
                    is_available=True,
                    stock__gte=cantidad,
                ).update(stock=F('stock') - cantidad)
                if actualizado != 1:
                    raise serializers.ValidationError(
                        {'detalles': f'Stock insuficiente para el producto {producto.code}.'}
                    )

                DetallePedido.objects.create(
                    pedido=pedido,
                    producto=producto,
                    cantidad=cantidad,
                    precio_unitario=producto.price,
                )

        return pedido


class CurrentUserSerializer(serializers.ModelSerializer):
    roles = serializers.SlugRelatedField(
        source='groups',
        many=True,
        read_only=True,
        slug_field='name',
    )

    class Meta:
        model = get_user_model()
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'roles']
