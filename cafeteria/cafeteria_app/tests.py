from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase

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
