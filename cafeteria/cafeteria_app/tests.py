from decimal import Decimal

from django.contrib.auth.models import Group, User
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Category, Product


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
        self.group = Group.objects.create(name='Baristas')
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
        self.assertEqual(me_response.data['roles'], ['Baristas'])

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
