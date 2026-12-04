from django.conf import settings
from django.db import migrations


def create_order_role_groups(apps, schema_editor):
    group_model = apps.get_model('auth', 'Group')
    database = schema_editor.connection.alias
    for name in ('cliente', 'encargado', 'barista'):
        group_model.objects.using(database).get_or_create(name=name)


class Migration(migrations.Migration):

    dependencies = [
        ('cafeteria_app', '0002_pedido_detallepedido'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.RunPython(
            create_order_role_groups,
            reverse_code=migrations.RunPython.noop,
        ),
    ]
