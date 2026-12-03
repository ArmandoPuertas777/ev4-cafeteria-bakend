from decimal import Decimal

from decouple import config
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from cafeteria_app.models import Category, Product


CATEGORIES = (
    ('Café', 'Cafés preparados al momento.'),
    ('Tés e infusiones', 'Tés e infusiones calientes.'),
    ('Pastelería', 'Pastelería y repostería.'),
    ('Bebidas frías', 'Bebidas servidas frías.'),
)

PRODUCTS = (
    ('CAF-001', 'Espresso', 'Café espresso.', '2500.00', 20, True, 'Café'),
    ('CAF-002', 'Americano', 'Café americano.', '2200.00', 15, True, 'Café'),
    ('CAF-003', 'Cappuccino', 'Espresso con leche espumada.', '3200.00', 12, True, 'Café'),
    ('CAF-004', 'Latte', 'Espresso con leche.', '3000.00', 0, False, 'Café'),
    ('CAF-005', 'Mocha', 'Espresso, leche y chocolate.', '3500.00', 8, True, 'Café'),
    ('CAF-006', 'Té negro', 'Té negro en hoja.', '1800.00', 10, True, 'Tés e infusiones'),
    ('CAF-007', 'Té verde', 'Té verde en hoja.', '1800.00', 9, True, 'Tés e infusiones'),
    ('CAF-008', 'Chai latte', 'Té chai con leche.', '2800.00', 7, True, 'Tés e infusiones'),
    ('CAF-009', 'Manzanilla', 'Infusión de manzanilla.', '1600.00', 0, False, 'Tés e infusiones'),
    ('CAF-010', 'Menta', 'Infusión de menta.', '1600.00', 6, True, 'Tés e infusiones'),
    ('CAF-011', 'Croissant', 'Croissant de mantequilla.', '2200.00', 14, True, 'Pastelería'),
    ('CAF-012', 'Muffin de chocolate', 'Muffin con chips de chocolate.', '2000.00', 9, True, 'Pastelería'),
    ('CAF-013', 'Brownie', 'Brownie de chocolate.', '2300.00', 0, False, 'Pastelería'),
    ('CAF-014', 'Cheesecake', 'Porción de cheesecake.', '3800.00', 5, True, 'Pastelería'),
    ('CAF-015', 'Galleta de avena', 'Galleta casera de avena.', '1200.00', 0, True, 'Pastelería'),
    ('CAF-016', 'Limonada', 'Limonada natural.', '2500.00', 11, True, 'Bebidas frías'),
    ('CAF-017', 'Iced latte', 'Café latte servido frío.', '3300.00', 13, True, 'Bebidas frías'),
    ('CAF-018', 'Té helado', 'Té negro servido frío.', '2200.00', 0, False, 'Bebidas frías'),
    ('CAF-019', 'Frappé', 'Bebida fría de café.', '3500.00', 4, True, 'Bebidas frías'),
    ('CAF-020', 'Agua mineral', 'Agua mineral embotellada.', '1000.00', 30, True, 'Bebidas frías'),
)

SEED_USERS = (
    ('encargado_prueba', 'encargado@fiores.test', 'encargado', 'CAFETERIA_SEED_ENCARGADO_PASSWORD'),
    ('cliente1_prueba', 'cliente1@fiores.test', 'cliente', 'CAFETERIA_SEED_CLIENTE1_PASSWORD'),
    ('cliente2_prueba', 'cliente2@fiores.test', 'cliente', 'CAFETERIA_SEED_CLIENTE2_PASSWORD'),
)


class Command(BaseCommand):
    help = 'Carga categorías, productos y usuarios de prueba sin sobrescribir datos existentes.'

    def handle(self, *args, **options):
        user_model = get_user_model()
        existing_users = set(
            user_model.objects.filter(
                username__in=[user[0] for user in SEED_USERS]
            ).values_list('username', flat=True)
        )
        passwords = {
            env_name: config(env_name, default='')
            for _, _, _, env_name in SEED_USERS
        }
        missing_passwords = [
            env_name
            for username, _, _, env_name in SEED_USERS
            if username not in existing_users and not passwords[env_name]
        ]
        if missing_passwords:
            raise CommandError(
                'Define estas variables de entorno para crear los usuarios: '
                + ', '.join(missing_passwords)
            )

        with transaction.atomic():
            categories = {}
            for name, description in CATEGORIES:
                category, _ = Category.objects.get_or_create(
                    name=name,
                    defaults={'description': description},
                )
                categories[name] = category

            for code, name, description, price, stock, available, category_name in PRODUCTS:
                Product.objects.get_or_create(
                    code=code,
                    defaults={
                        'name': name,
                        'description': description,
                        'price': Decimal(price),
                        'stock': stock,
                        'is_available': available,
                        'category': categories[category_name],
                    },
                )

            for username, email, role, env_name in SEED_USERS:
                user, created = user_model.objects.get_or_create(
                    username=username,
                    defaults={'email': email, 'is_staff': False},
                )
                if created:
                    user.set_password(passwords[env_name])
                    user.save(update_fields=['password'])

                group, _ = Group.objects.get_or_create(name=role)
                user.groups.add(group)

        self.stdout.write(
            self.style.SUCCESS(
                'Datos de prueba listos: 4 categorías, 20 productos, '
                '1 encargado y 2 clientes.'
            )
        )
