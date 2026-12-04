from datetime import timedelta
from decimal import Decimal
from io import StringIO

from django.contrib.auth.models import Group, User
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Category, DetallePedido, Pedido, Product


class ProductModelTests(TestCase):
    def setUp(self):
        self.category = Category.objects.create(name='Café')

    def test_product_accepts_code_and_price_boundaries(self):
        valid_products = (
            ('CAF-000', Decimal('100.00')),
            ('CAF-999', Decimal('20000.00')),
        )
        for code, price in valid_products:
            with self.subTest(code=code, price=price):
                product = Product(
                    code=code,
                    name='Café de prueba',
                    price=price,
                    stock=0,
                    category=self.category,
                )
                product.full_clean()
                product.save()

        self.assertEqual(Product.objects.count(), 2)

    def test_product_rejects_invalid_code_price_and_stock(self):
        invalid_values = (
            {'code': 'CAF-00A', 'price': Decimal('100.00'), 'stock': 0},
            {'code': 'CAF-001', 'price': Decimal('99.99'), 'stock': 0},
            {'code': 'CAF-002', 'price': Decimal('20000.01'), 'stock': 0},
            {'code': 'CAF-003', 'price': Decimal('100.00'), 'stock': -1},
        )

        for values in invalid_values:
            with self.subTest(values=values):
                product = Product(
                    name='Café de prueba',
                    category=self.category,
                    **values,
                )
                with self.assertRaises(ValidationError):
                    product.full_clean()

    def test_database_rejects_out_of_range_price_and_stock(self):
        product = Product.objects.create(
            code='CAF-004',
            name='Café de prueba',
            price=Decimal('100.00'),
            stock=0,
            category=self.category,
        )
        invalid_updates = (
            {'price': Decimal('99.99')},
            {'price': Decimal('20000.01')},
            {'stock': -1},
        )

        for update in invalid_updates:
            with self.subTest(update=update):
                with self.assertRaises(IntegrityError):
                    with transaction.atomic():
                        Product.objects.filter(pk=product.pk).update(**update)


class ApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='barista',
            password='test-password',
            email='barista@example.com',
        )
        self.group, _ = Group.objects.get_or_create(name='barista')
        self.user.groups.add(self.group)

    def test_jwt_login_refresh_and_current_user_roles(self):
        login_response = self.client.post(
            '/api/auth/login/',
            {'username': 'barista', 'password': 'test-password'},
            format='json',
        )

        self.assertEqual(login_response.status_code, status.HTTP_200_OK)
        self.assertIn('access', login_response.data)
        self.assertIn('refresh', login_response.data)

        refresh_response = self.client.post(
            '/api/auth/refresh/',
            {'refresh': login_response.data['refresh']},
            format='json',
        )
        self.assertEqual(refresh_response.status_code, status.HTTP_200_OK)
        self.assertIn('access', refresh_response.data)

        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {refresh_response.data['access']}"
        )
        me_response = self.client.get('/api/me/')

        self.assertEqual(me_response.status_code, status.HTTP_200_OK)
        self.assertEqual(me_response.data['username'], 'barista')
        self.assertEqual(me_response.data['roles'], ['barista'])

    def test_api_resources_require_authentication(self):
        self.assertEqual(
            self.client.get('/api/me/').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            self.client.get('/api/categories/').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_category_product_routes_paginate_and_validate(self):
        encargado_group, _ = Group.objects.get_or_create(name='encargado')
        self.user.groups.add(encargado_group)
        self.client.force_authenticate(user=self.user)
        category = Category.objects.create(name='Café')
        Category.objects.bulk_create(
            [Category(name=f'Categoría {index}') for index in range(10)]
        )

        categories_response = self.client.get('/api/categories/')
        self.assertEqual(categories_response.status_code, status.HTTP_200_OK)
        self.assertEqual(categories_response.data['count'], 11)
        self.assertEqual(len(categories_response.data['results']), 10)

        product_payload = {
            'code': 'CAF-000',
            'name': 'Espresso',
            'description': 'Café espresso',
            'price': '100.00',
            'stock': 0,
            'category': category.pk,
            'is_available': True,
        }
        product_response = self.client.post(
            '/api/products/',
            product_payload,
            format='json',
        )
        self.assertEqual(product_response.status_code, status.HTTP_201_CREATED)

        invalid_payloads = (
            ({**product_payload, 'code': 'CAF-00A'}, 'code'),
            ({**product_payload, 'code': 'CAF-001', 'price': '99.99'}, 'price'),
            ({**product_payload, 'code': 'CAF-002', 'stock': -1}, 'stock'),
        )
        for payload, field in invalid_payloads:
            with self.subTest(field=field):
                response = self.client.post(
                    '/api/products/',
                    payload,
                    format='json',
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn(field, response.data)


class PedidoApiTests(APITestCase):
    def setUp(self):
        self.cliente_group, _ = Group.objects.get_or_create(name='cliente')
        self.encargado_group, _ = Group.objects.get_or_create(name='encargado')
        self.barista_group, _ = Group.objects.get_or_create(name='barista')
        self.cliente = User.objects.create_user(
            username='cliente1',
            password='test-password',
        )
        self.cliente.groups.add(self.cliente_group)
        self.otro_cliente = User.objects.create_user(
            username='cliente2',
            password='test-password',
        )
        self.otro_cliente.groups.add(self.cliente_group)
        self.encargado = User.objects.create_user(
            username='encargado1',
            password='test-password',
        )
        self.encargado.groups.add(self.encargado_group)
        self.barista = User.objects.create_user(
            username='barista1',
            password='test-password',
        )
        self.barista.groups.add(self.barista_group)
        self.category = Category.objects.create(name='Café')
        self.product = Product.objects.create(
            code='CAF-010',
            name='Espresso',
            price=Decimal('500.00'),
            stock=20,
            category=self.category,
        )
        self.otro_producto = Product.objects.create(
            code='CAF-011',
            name='Americano',
            price=Decimal('600.00'),
            stock=20,
            category=self.category,
        )

    def fecha_retiro_valida(self):
        manana = timezone.localtime(timezone.now()) + timedelta(days=1)
        return manana.replace(
            hour=9,
            minute=0,
            second=0,
            microsecond=0,
        ).isoformat()

    def crear_pedido(self, cliente=None, detalles=None, fecha_retiro=None):
        self.client.force_authenticate(user=cliente or self.cliente)
        return self.client.post(
            '/api/pedidos/',
            {
                'fecha_retiro': fecha_retiro or self.fecha_retiro_valida(),
                'detalles': detalles
                or [{'producto': self.product.pk, 'cantidad': 2}],
            },
            format='json',
        )

    def test_cliente_crea_ve_y_cancela_su_pedido_con_reposicion_de_stock(self):
        response = self.crear_pedido()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        pedido_id = response.data['id']
        self.assertEqual(response.data['estado'], Pedido.Estado.PENDIENTE)
        self.assertEqual(response.data['cliente'], self.cliente.pk)
        self.assertEqual(response.data['total'], '1000.00')
        self.assertEqual(self.product.stock - 2, Product.objects.get(pk=self.product.pk).stock)

        detalle_response = self.client.get('/api/detalles-pedido/')
        self.assertEqual(detalle_response.status_code, status.HTTP_200_OK)
        self.assertEqual(detalle_response.data['count'], 1)

        self.client.force_authenticate(user=self.otro_cliente)
        self.assertEqual(self.client.get('/api/pedidos/').data['count'], 0)
        self.assertEqual(
            self.client.get(f'/api/pedidos/{pedido_id}/').status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.post(
                f'/api/pedidos/{pedido_id}/cancelar/'
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(self.client.get('/api/detalles-pedido/').data['count'], 0)

        self.client.force_authenticate(user=self.cliente)
        cancelar_response = self.client.post(f'/api/pedidos/{pedido_id}/cancelar/')
        self.assertEqual(cancelar_response.status_code, status.HTTP_200_OK)
        self.assertEqual(cancelar_response.data['estado'], Pedido.Estado.CANCELADO)
        self.assertEqual(Product.objects.get(pk=self.product.pk).stock, 20)
        self.assertEqual(DetallePedido.objects.filter(pedido_id=pedido_id).count(), 1)

    def test_encargado_avanza_estados_y_no_puede_cancelar_pedido_avanzado(self):
        pedido_response = self.crear_pedido()
        pedido_id = pedido_response.data['id']
        self.client.force_authenticate(user=self.cliente)
        forbidden = self.client.post(
            f'/api/pedidos/{pedido_id}/avanzar-estado/'
        )
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.encargado)

        for expected_state in (
            Pedido.Estado.EN_PREPARACION,
            Pedido.Estado.LISTO,
            Pedido.Estado.ENTREGADO,
        ):
            response = self.client.post(
                f'/api/pedidos/{pedido_id}/avanzar-estado/'
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(response.data['estado'], expected_state)

        invalid_transition = self.client.post(
            f'/api/pedidos/{pedido_id}/avanzar-estado/'
        )
        self.assertEqual(
            invalid_transition.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        cancel_response = self.client.post(
            f'/api/pedidos/{pedido_id}/cancelar/'
        )
        self.assertEqual(cancel_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_barista_ve_y_gestiona_todos_los_pedidos_sin_poder_crearlos(self):
        primer_pedido = self.crear_pedido()
        otro_pedido = self.crear_pedido(
            cliente=self.otro_cliente,
            detalles=[{'producto': self.otro_producto.pk, 'cantidad': 1}],
        )
        self.assertEqual(primer_pedido.status_code, status.HTTP_201_CREATED)
        self.assertEqual(otro_pedido.status_code, status.HTTP_201_CREATED)

        self.client.force_authenticate(user=self.barista)
        self.assertEqual(
            self.client.get('/api/pedidos/').data['count'],
            2,
        )
        self.assertEqual(
            self.client.get('/api/detalles-pedido/').data['count'],
            2,
        )
        self.assertEqual(
            self.client.get(
                f"/api/pedidos/{primer_pedido.data['id']}/"
            ).status_code,
            status.HTTP_200_OK,
        )
        create_response = self.client.post(
            '/api/pedidos/',
            {
                'fecha_retiro': self.fecha_retiro_valida(),
                'detalles': [{'producto': self.product.pk, 'cantidad': 1}],
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, status.HTTP_403_FORBIDDEN)

        avanzar = self.client.post(
            f"/api/pedidos/{primer_pedido.data['id']}/avanzar-estado/"
        )
        self.assertEqual(avanzar.status_code, status.HTTP_200_OK)
        self.assertEqual(avanzar.data['estado'], Pedido.Estado.EN_PREPARACION)

        cancelar = self.client.post(
            f"/api/pedidos/{otro_pedido.data['id']}/cancelar/"
        )
        self.assertEqual(cancelar.status_code, status.HTTP_200_OK)
        self.assertEqual(cancelar.data['estado'], Pedido.Estado.CANCELADO)
        self.assertEqual(Product.objects.get(pk=self.otro_producto.pk).stock, 20)

    def test_cliente_puede_leer_catalogo_pero_no_modificarlo(self):
        self.client.force_authenticate(user=self.cliente)

        self.assertEqual(
            self.client.get('/api/products/').status_code,
            status.HTTP_200_OK,
        )
        response = self.client.patch(
            f'/api/products/{self.product.pk}/',
            {'stock': 100},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(Product.objects.get(pk=self.product.pk).stock, 20)

    def test_barista_solo_puede_leer_el_catalogo(self):
        self.client.force_authenticate(user=self.barista)
        category = Category.objects.create(name='Té')
        category_payload = {'name': 'Nueva categoría', 'description': ''}
        product_payload = {
            'code': 'CAF-012',
            'name': 'Té',
            'price': '500.00',
            'stock': 1,
            'category': category.pk,
            'is_available': True,
        }

        self.assertEqual(
            self.client.get('/api/categories/').status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get('/api/products/').status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.post(
                '/api/categories/',
                category_payload,
                format='json',
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.patch(
                f'/api/categories/{category.pk}/',
                {'name': 'Editada'},
                format='json',
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.delete(f'/api/categories/{category.pk}/').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(
                '/api/products/',
                product_payload,
                format='json',
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.patch(
                f'/api/products/{self.product.pk}/',
                {'stock': 100},
                format='json',
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.delete(f'/api/products/{self.product.pk}/').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(Product.objects.get(pk=self.product.pk).stock, 20)

    def test_pedido_rechaza_horario_anticipacion_cantidad_y_stock_invalidos(self):
        fecha_base = timezone.localtime(timezone.now()) + timedelta(days=1)
        horarios_invalidos = (
            fecha_base.replace(hour=7, minute=59).isoformat(),
            fecha_base.replace(hour=18, minute=1).isoformat(),
            (timezone.now() + timedelta(minutes=10)).isoformat(),
        )
        for fecha_retiro in horarios_invalidos:
            with self.subTest(fecha_retiro=fecha_retiro):
                response = self.crear_pedido(fecha_retiro=fecha_retiro)
                self.assertEqual(
                    response.status_code,
                    status.HTTP_400_BAD_REQUEST,
                )
                self.assertIn('fecha_retiro', response.data)

        cantidades_invalidas = (
            [
                {'producto': self.product.pk, 'cantidad': 6},
                {'producto': self.otro_producto.pk, 'cantidad': 5},
            ],
            [{'producto': self.product.pk, 'cantidad': 21}],
        )
        for detalles in cantidades_invalidas:
            with self.subTest(detalles=detalles):
                response = self.crear_pedido(detalles=detalles)
                self.assertEqual(
                    response.status_code,
                    status.HTTP_400_BAD_REQUEST,
                )
                self.assertIn('detalles', response.data)

        Product.objects.filter(pk=self.product.pk).update(is_available=False)
        producto_no_disponible = self.crear_pedido()
        self.assertEqual(
            producto_no_disponible.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        Product.objects.filter(pk=self.product.pk).update(is_available=True)

        Product.objects.filter(pk=self.product.pk).update(stock=1)
        stock_insuficiente = self.crear_pedido()
        self.assertEqual(
            stock_insuficiente.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertIn('detalles', stock_insuficiente.data)
        self.assertEqual(Pedido.objects.count(), 0)
        self.assertEqual(Product.objects.get(pk=self.product.pk).stock, 1)
        self.assertEqual(Product.objects.get(pk=self.otro_producto.pk).stock, 20)


class CargarDatosPruebaCommandTests(TestCase):
    passwords = {
        'encargado_prueba': '123123',
        'cliente1_prueba': 'asdasd',
        'cliente2_prueba': 'ñau123',
        'barista_prueba': '321321',
    }

    def test_command_is_repeatable_and_creates_expected_seed_data(self):
        output = StringIO()
        call_command('cargar_datos_prueba', stdout=output)

        self.assertEqual(Category.objects.count(), 4)
        self.assertEqual(Product.objects.count(), 20)
        self.assertEqual(User.objects.count(), 4)

        manager = User.objects.get(username='encargado_prueba')
        self.assertTrue(manager.groups.filter(name='encargado').exists())
        self.assertTrue(
            manager.check_password(
                self.passwords['encargado_prueba']
            )
        )
        for username in ('cliente1_prueba', 'cliente2_prueba'):
            user = User.objects.get(username=username)
            self.assertTrue(user.check_password(self.passwords[username]))
        barista = User.objects.get(username='barista_prueba')
        self.assertTrue(barista.groups.filter(name='barista').exists())
        self.assertTrue(barista.check_password(self.passwords['barista_prueba']))

        out_of_stock = Product.objects.get(code='CAF-004')
        self.assertEqual(out_of_stock.stock, 0)
        self.assertFalse(out_of_stock.is_available)
        self.assertEqual(Product.objects.get(code='CAF-015').stock, 0)

        out_of_stock.stock = 3
        out_of_stock.save(update_fields=['stock'])

        manager.set_password('otra-clave')
        manager.save(update_fields=['password'])
        call_command('cargar_datos_prueba', stdout=output)

        self.assertEqual(Category.objects.count(), 4)
        self.assertEqual(Product.objects.count(), 20)
        self.assertEqual(User.objects.count(), 4)
        self.assertEqual(Product.objects.get(code='CAF-004').stock, 3)
        manager.refresh_from_db()
        self.assertTrue(manager.check_password(self.passwords['encargado_prueba']))
